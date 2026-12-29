// Signed update manifest for the thin installer and launcher (ADR 0010).
// The manifest carries component file names, sizes and SHA-256 values only; the launcher builds the
// GitHub download URL itself from `tag` + the validated file name. It is signed with the same
// Ed25519 release key as SHA256SUMS.txt (PENNY_UPDATE_SIGNING_KEY).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const RELEASE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAxlqDh/xduGeEfPRwYB/L+jp/Kn8Y+yFz5FK6XoBcesU=
-----END PUBLIC KEY-----`;

export const MANIFEST_SCHEMA = 1;
export const COMPONENT_IDS = ["runtime", "desktop", "server", "postgres", "launcher"];
export const PLATFORM_ARCHES = ["win32-x64", "linux-x64"];
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const FILE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,180}\.tar\.zst$/;
const COMPONENT_ARCHIVE = { win32: "tar.zst", linux: "tar.zst" };

/** Counts the PostgreSQL migrations present in the repository so the manifest matches the code. */
export function readProjectDbSchemaMax(root = process.cwd()) {
  const dir = path.join(root, "packages", "db", "migrations-postgres");
  let max = 0;
  for (const name of fs.readdirSync(dir)) {
    const match = /^(\d+).*\.sql$/.exec(name);
    if (match) max = Math.max(max, Number(match[1]));
  }
  if (!Number.isSafeInteger(max) || max <= 0) {
    throw new Error(`no PostgreSQL migrations found in ${dir}`);
  }
  return max;
}

/** Stable asset URL on GitHub; never stored in the manifest. */
export function releaseDownloadUrl(tag, file) {
  assertPlainVersion(String(tag).replace(/^v/, ""));
  assertSafeFileName(file);
  return `https://github.com/Sergey-Bar/Penny/releases/download/${encodeURIComponent(`v${String(tag).replace(/^v/, "")}`)}/${encodeURIComponent(file)}`;
}

export function assertPlainVersion(version) {
  if (!VERSION_PATTERN.test(version)) throw new Error(`not a plain x.y.z version: ${version}`);
  return version;
}

/** A component file is a bare archive name: no URL, no slash, no parent segment, no drive letter. */
export function assertSafeFileName(file) {
  if (typeof file !== "string" || !FILE_PATTERN.test(file)) {
    throw new Error(`unsafe component file name: ${String(file)}`);
  }
  if (file.includes("..") || file.includes("/") || file.includes("\\") || file.includes(":")) {
    throw new Error(`unsafe component file name: ${file}`);
  }
  return file;
}

/** Extension a platform uses for a component archive. */
export function archiveForPlatform(platform) {
  const ext = COMPONENT_ARCHIVE[platform];
  if (!ext) throw new Error(`unsupported platform: ${platform}`);
  return ext;
}

export function expectedComponentFile({ version, id, platform }) {
  assertPlainVersion(version);
  if (!COMPONENT_IDS.includes(id)) throw new Error(`unknown component: ${id}`);
  const [os] = String(platform).split("-");
  return `Penny-${version}-${id}-${platform}.${archiveForPlatform(os)}`;
}

function assertNoHostStrings(value, trail = "manifest") {
  if (typeof value === "string") {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
      throw new Error(`${trail} carries a URL; manifests contain file names only`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoHostStrings(item, `${trail}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) assertNoHostStrings(item, `${trail}.${key}`);
  }
}

const COMPONENT_KEYS = new Set(["id", "platform", "version", "file", "sha256", "size"]);
const MANIFEST_KEYS = new Set([
  "schema",
  "version",
  "tag",
  "publishedAt",
  "minLauncher",
  "components",
  "dbSchema",
]);

/**
 * Validates structure and invariants after signature verification. Throws on anything unexpected,
 * including extra keys, URLs, duplicate components and platform/extension mismatches.
 */
export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("manifest must be an object");
  }
  for (const key of Object.keys(manifest)) {
    if (!MANIFEST_KEYS.has(key)) throw new Error(`unknown manifest field: ${key}`);
  }
  assertNoHostStrings(manifest);
  if (manifest.schema !== MANIFEST_SCHEMA) throw new Error("unsupported manifest schema");
  const version = assertPlainVersion(String(manifest.version));
  if (manifest.tag !== `v${version}`) throw new Error("manifest tag must equal v<version>");
  if (!SEMVER_PATTERN.test(String(manifest.minLauncher))) {
    throw new Error("minLauncher must be x.y.z");
  }
  if (Number.isNaN(Date.parse(String(manifest.publishedAt)))) {
    throw new Error("publishedAt must be an ISO timestamp");
  }
  if (
    !manifest.dbSchema ||
    typeof manifest.dbSchema !== "object" ||
    !Number.isSafeInteger(manifest.dbSchema.max) ||
    manifest.dbSchema.max <= 0
  ) {
    throw new Error("dbSchema.max must be a positive integer derived from the migrations");
  }
  if (!Array.isArray(manifest.components) || manifest.components.length === 0) {
    throw new Error("manifest has no components");
  }
  const seen = new Set();
  for (const component of manifest.components) {
    if (!component || typeof component !== "object" || Array.isArray(component)) {
      throw new Error("component must be an object");
    }
    for (const key of Object.keys(component)) {
      if (!COMPONENT_KEYS.has(key)) throw new Error(`unknown component field: ${key}`);
    }
    if (!COMPONENT_IDS.includes(component.id)) {
      throw new Error(`unknown component id: ${component.id}`);
    }
    if (!PLATFORM_ARCHES.includes(component.platform)) {
      throw new Error(`unknown platform: ${component.platform}`);
    }
    assertSafeFileName(component.file);
    const expected = expectedComponentFile({
      version,
      id: component.id,
      platform: component.platform,
    });
    if (component.file !== expected) {
      throw new Error(`component file ${component.file} does not match ${expected}`);
    }
    if (!SHA256_PATTERN.test(String(component.sha256))) {
      throw new Error(`component ${component.id} sha256 must be 64 lowercase hex characters`);
    }
    if (!Number.isSafeInteger(component.size) || component.size <= 0) {
      throw new Error(`component ${component.id} size must be a positive integer`);
    }
    if (typeof component.version !== "string" || component.version.length === 0) {
      throw new Error(`component ${component.id} version is required`);
    }
    const key = `${component.id}:${component.platform}`;
    if (seen.has(key)) throw new Error(`duplicate component ${key}`);
    seen.add(key);
  }
  // Every advertised platform must carry the complete component set; a partial set could leave a
  // version without its runtime, shell, server, database or launcher.
  const platforms = [...new Set(manifest.components.map((component) => component.platform))];
  for (const platform of platforms) {
    for (const id of COMPONENT_IDS) {
      if (!seen.has(`${id}:${platform}`)) {
        throw new Error(`incomplete component set: missing ${id} for ${platform}`);
      }
    }
  }
  return manifest;
}

export function sha256File(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/**
 * Builds a manifest from a directory of component archives.
 * @param {object} input
 * @param {string} input.dir
 * @param {string} input.version
 * @param {string} [input.publishedAt]
 * @param {string} [input.minLauncher]
 * @param {{ max: number }} [input.dbSchema]
 * @param {Record<string, string>} [input.componentVersions]
 */
export function buildManifest({
  dir,
  version,
  publishedAt = new Date().toISOString(),
  minLauncher = "1.0.0",
  dbSchema = { max: readProjectDbSchemaMax() },
  componentVersions = {},
}) {
  assertPlainVersion(version);
  const versionsFile = path.join(dir, "component-versions.json");
  const versions =
    Object.keys(componentVersions).length > 0 || !fs.existsSync(versionsFile)
      ? componentVersions
      : JSON.parse(fs.readFileSync(versionsFile, "utf8"));
  const files = fs
    .readdirSync(dir)
    .filter((name) => /^Penny-.*\.tar\.zst$/.test(name))
    .sort();
  const components = [];
  const prefix = `Penny-${version}-`;
  for (const file of files) {
    if (!file.startsWith(prefix)) continue;
    const match =
      /^(runtime|desktop|server|postgres|launcher)-([a-z0-9]+-[a-z0-9]+)\.(zip|tar\.zst)$/.exec(
        file.slice(prefix.length),
      );
    if (!match) continue;
    const [, id, platform, ext] = match;
    const os = platform.split("-")[0];
    if (archiveForPlatform(os) !== ext) {
      throw new Error(`${file}: wrong archive type for ${os}`);
    }
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (!stat.isFile()) throw new Error(`${file}: not a regular file`);
    components.push({
      id,
      platform,
      version: String(
        versions[id] ??
          (id === "desktop" || id === "server" ? version : id === "launcher" ? "1.0.0" : ""),
      ),
      file,
      sha256: sha256File(full),
      size: stat.size,
    });
  }
  components.sort((a, b) =>
    `${a.platform}:${COMPONENT_IDS.indexOf(a.id)}`.localeCompare(
      `${b.platform}:${COMPONENT_IDS.indexOf(b.id)}`,
    ),
  );
  if (components.length === 0) throw new Error("no component archives found");
  return validateManifest({
    schema: MANIFEST_SCHEMA,
    version,
    tag: `v${version}`,
    publishedAt: publishedAt ?? new Date().toISOString(),
    minLauncher,
    components,
    dbSchema: dbSchema ?? { max: readProjectDbSchemaMax() },
  });
}

/**
 * @param {string} manifestText
 * @param {import("node:crypto").KeyLike | string} [privateKey]
 */
export function signManifest(manifestText, privateKey = process.env.PENNY_UPDATE_SIGNING_KEY) {
  if (!privateKey) throw new Error("PENNY_UPDATE_SIGNING_KEY is not set");
  return crypto.sign(null, Buffer.from(manifestText), privateKey).toString("base64");
}

/**
 * @param {string} payload
 * @param {string} signatureB64
 * @param {import("node:crypto").KeyLike | string} [publicKey]
 */
export function signatureValid(payload, signatureB64, publicKey = RELEASE_PUBLIC_KEY) {
  try {
    return crypto.verify(
      null,
      Buffer.from(payload),
      publicKey,
      Buffer.from(String(signatureB64).trim(), "base64"),
    );
  } catch {
    return false;
  }
}

/** Verifies signature first, then the manifest schema; returns the validated manifest.
 * @param {string} manifestText
 * @param {string} signatureB64
 * @param {import("node:crypto").KeyLike | string} [publicKey]
 */
export function verifySignedManifest(manifestText, signatureB64, publicKey = RELEASE_PUBLIC_KEY) {
  if (!signatureValid(manifestText, signatureB64, publicKey)) {
    throw new Error("update manifest signature is missing or invalid");
  }
  let parsed;
  try {
    parsed = JSON.parse(manifestText);
  } catch {
    throw new Error("update manifest is not valid JSON");
  }
  return validateManifest(parsed);
}

/** Verifies every published file against size and SHA-256 before extraction or upload. */
export function verifyManifestAssets(manifest, dir) {
  validateManifest(manifest);
  for (const component of manifest.components) {
    const full = path.join(dir, component.file);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      throw new Error(`missing component file: ${component.file}`);
    }
    const stat = fs.statSync(full);
    if (stat.size !== component.size) {
      throw new Error(`size mismatch for ${component.file}`);
    }
    if (sha256File(full) !== component.sha256) {
      throw new Error(`checksum mismatch for ${component.file}`);
    }
  }
  return true;
}

/**
 * Extracts a relative archive entry name into a destination directory, refusing absolute paths,
 * drive letters, `..` segments and symlinks that resolve outside the destination.
 */
export function resolveSafeExtractPath(destination, entryPath, isSymlink = false, linkTarget = "") {
  if (
    typeof entryPath !== "string" ||
    entryPath.length === 0 ||
    entryPath.includes("\0") ||
    path.isAbsolute(entryPath) ||
    /^[a-zA-Z]:/.test(entryPath)
  ) {
    throw new Error(`unsafe archive path: ${String(entryPath)}`);
  }
  const normalized = path.posix.normalize(entryPath.replace(/\\/g, "/"));
  if (
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized.includes("/../") ||
    normalized === "." ||
    normalized.startsWith("/")
  ) {
    throw new Error(`unsafe archive path: ${entryPath}`);
  }
  const root = path.resolve(destination);
  const target = path.resolve(root, normalized);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error(`archive path escapes destination: ${entryPath}`);
  }
  if (isSymlink) {
    const resolved = path.resolve(path.dirname(target), linkTarget);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      throw new Error(`symlink escapes destination: ${entryPath} -> ${linkTarget}`);
    }
  }
  return target;
}

function argValue(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--build") {
    const dir = argValue(args, "--dir") ?? "out";
    const version = argValue(args, "--version");
    if (!version) throw new Error("--version is required");
    const dbMaxArg = argValue(args, "--db-schema-max");
    if (dbMaxArg !== null) {
      const parsed = Number(dbMaxArg);
      if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new Error("--db-schema-max must be a positive integer derived from the migrations");
      }
    }
    const dbMax = dbMaxArg === null ? readProjectDbSchemaMax() : Number(dbMaxArg);
    const manifest = buildManifest({
      dir,
      version,
      minLauncher: argValue(args, "--min-launcher") ?? "1.0.0",
      dbSchema: { max: dbMax },
      ...(argValue(args, "--component-versions")
        ? {
            componentVersions: JSON.parse(
              fs.readFileSync(argValue(args, "--component-versions"), "utf8"),
            ),
          }
        : {}),
    });
    const text = `${JSON.stringify(manifest, null, 2)}\n`;
    const out = argValue(args, "--out") ?? path.join(dir, "update-manifest.json");
    fs.writeFileSync(out, text);
    const sig = signManifest(text);
    fs.writeFileSync(`${out}.sig`, `${sig}\n`);
    verifySignedManifest(text, sig);
    verifyManifestAssets(manifest, dir);
    console.log(`manifest written: ${out} (${manifest.components.length} components)`);
    return;
  }
  if (args[0] === "--verify") {
    const manifestPath = argValue(args, "--manifest") ?? "out/update-manifest.json";
    const sigPath = argValue(args, "--sig") ?? `${manifestPath}.sig`;
    const dir = argValue(args, "--dir") ?? path.dirname(manifestPath);
    const text = fs.readFileSync(manifestPath, "utf8");
    const manifest = verifySignedManifest(text, fs.readFileSync(sigPath, "utf8"));
    if (fs.existsSync(dir)) verifyManifestAssets(manifest, dir);
    console.log(`manifest signature ok: v${manifest.version}`);
    return;
  }
  console.log("usage: manifest.mjs --build --dir out --version x.y.z | --verify --manifest ...");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`manifest: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
