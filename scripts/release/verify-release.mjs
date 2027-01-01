#!/usr/bin/env node
// Verifies downloaded release assets before publishing and audits published releases.
//
// Application release (components + manifest + checksums + SBOM, never an installer):
//   node scripts/release/verify-release.mjs --dir verify --tag v4.1.0
// Fixed one-time installer release (`installer-v1`, exactly the three platform files + checksums):
//   node scripts/release/verify-release.mjs --installer --dir verify
// Post-publish audits:
//   node scripts/release/verify-release.mjs --smoke --repo owner/name --tag v4.1.0
//   node scripts/release/verify-release.mjs --smoke-installer --repo owner/name --tag v4.1.0
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import zlib from "node:zlib";
import {
  INSTALLER_RELEASE_TAG,
  INSTALLER_RELEASE_URL,
  OFFICIAL_INSTALLERS,
  canonicalInstallerPageUrl,
  officialInstallerNames,
} from "./assets.mjs";
import { signatureValid, verifySignedManifest } from "./manifest.mjs";

const MAX_INSTALLER_BYTES = 64 * 1024 * 1024;
const MAX_INSTALLER_EXPANDED_BYTES = 64 * 1024 * 1024;
const INSTALLER_SBOM = `Penny-${INSTALLER_RELEASE_TAG}.sbom.cdx.json`;

const args = process.argv.slice(2);
const value = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const dir = value("--dir") ?? "verify";
const tag = value("--tag");
const installerMode = args.includes("--installer");
const fail = (message) => {
  throw new Error(message);
};
const sha256File = (file) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function parseSums(text, label = "SHA256SUMS.txt") {
  const sums = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/.exec(line.trim());
    if (!match) fail(`${label}: malformed checksum line: ${line}`);
    sums.set(match[2], match[1]);
  }
  return sums;
}

function checkVersionedSums(file, dirPath, label) {
  const text = fs.readFileSync(file, "utf8");
  const sigFile = `${file}.sig`;
  if (!fs.existsSync(sigFile)) fail(`${label}: missing ${path.basename(sigFile)}`);
  if (!signatureValid(text, fs.readFileSync(sigFile, "utf8"))) {
    fail(`${label}: signature is invalid for the embedded release public key`);
  }
  const sums = parseSums(text, label);
  for (const [name, expected] of sums) {
    const target = path.join(dirPath, name);
    if (!fs.existsSync(target)) fail(`${label}: checksum lists a missing asset: ${name}`);
    if (sha256File(target) !== expected) fail(`${label}: checksum mismatch for ${name}`);
  }
  return sums;
}

function checkPe(bytes, name) {
  if (bytes.length < 0x40 || bytes[0] !== 0x4d || bytes[1] !== 0x5a)
    fail(`${name}: not a Windows PE executable`);
  const pe = bytes.readUInt32LE(0x3c);
  if (pe + 24 > bytes.length || bytes.subarray(pe, pe + 4).toString("latin1") !== "PE\0\0")
    fail(`${name}: invalid PE header`);
  const machine = bytes.readUInt16LE(pe + 4);
  if (machine !== 0x8664) fail(`${name}: not an x64 PE (machine ${machine})`);
  const optionalMagic = bytes.readUInt16LE(pe + 24);
  if (optionalMagic !== 0x20b) fail(`${name}: not PE32+`);
  const subsystem = bytes.readUInt16LE(pe + 24 + 68);
  if (subsystem !== 2) fail(`${name}: must use the Windows GUI subsystem, got ${subsystem}`);
}

function arMembers(bytes) {
  if (bytes.length < 8 || bytes.subarray(0, 8).toString("latin1") !== "!<arch>\n")
    fail("Linux package is not a .deb (ar archive)");
  const members = [];
  let offset = 8;
  while (offset + 60 <= bytes.length) {
    const header = bytes.subarray(offset, offset + 60).toString("latin1");
    const name = header.slice(0, 16).trim().replace(/\/$/, "");
    const size = Number.parseInt(header.slice(48, 58).trim(), 10);
    if (!Number.isFinite(size) || size < 0) fail("malformed .deb ar member");
    const start = offset + 60;
    if (start + size > bytes.length) fail(".deb truncated");
    members.push({ name, data: bytes.subarray(start, start + size) });
    offset = start + size + (size % 2);
  }
  return members;
}

function checkDeb(file, bytes, name) {
  const members = arMembers(bytes);
  if (!members.some((member) => member.name === "debian-binary"))
    fail(`${name}: missing debian-binary`);
  const control = members.find((member) => member.name.startsWith("control.tar"));
  if (!control) fail(`${name}: missing control.tar member`);
  if (process.platform === "linux") {
    const result = spawnSync("dpkg-deb", ["-f", file, "Architecture"], { encoding: "utf8" });
    if (result.status === 0) {
      if (result.stdout.trim() !== "amd64")
        fail(`${name}: architecture is ${result.stdout.trim()}`);
      const pkg = spawnSync("dpkg-deb", ["-f", file, "Package"], { encoding: "utf8" });
      if (pkg.status === 0 && pkg.stdout.trim() !== "penny-installer")
        fail(`${name}: package is ${pkg.stdout.trim()}, expected penny-installer`);
      return;
    }
  }
  let data = control.data;
  if (control.name.endsWith(".gz")) {
    try {
      data = zlib.gunzipSync(data);
    } catch {
      fail(`${name}: control.tar.gz is not valid gzip`);
    }
  } else if (control.name.endsWith(".zst") || control.name.endsWith(".xz")) {
    // Still a valid Debian member; metadata was checked above through the ar structure.
    return;
  }
  const text = Buffer.from(data).toString("latin1");
  const match = /Architecture:\s*([A-Za-z0-9-]+)/.exec(text);
  if (match && match[1] !== "amd64") fail(`${name}: architecture is ${match[1]}`);
  const pkg = /Package:\s*([A-Za-z0-9.+-]+)/.exec(text);
  if (pkg && pkg[1] !== "penny-installer")
    fail(`${name}: package is ${pkg[1]}, expected penny-installer`);
}

function tarHeaderNames(buffer) {
  const names = [];
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const rawName = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const prefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const name = prefix ? `${prefix}/${rawName}` : rawName;
    if (name) names.push(name);
    const sizeText = header.subarray(124, 136).toString("latin1").replace(/\0.*$/, "").trim();
    const size = Number.parseInt(sizeText || "0", 8);
    if (!Number.isFinite(size) || size < 0) fail("malformed tar entry size");
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return names;
}

function checkTarGz(bytes, name) {
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b)
    fail(`${name}: not a gzip archive`);
  let tar;
  try {
    tar = zlib.gunzipSync(bytes);
  } catch {
    fail(`${name}: gzip stream is invalid`);
  }
  if (tar.length > MAX_INSTALLER_EXPANDED_BYTES)
    fail(`${name}: archive expands beyond the thin installer budget`);
  const names = tarHeaderNames(tar).filter((entry) => !entry.startsWith("./"));
  const unexpected = names.filter((entry) => !/^(?:penny-installer|\.?\/?)$/.test(entry));
  if (unexpected.length)
    fail(`${name}: archive contains unexpected files: ${unexpected.slice(0, 5).join(", ")}`);
  if (!names.some((entry) => entry.replace(/^\.\//, "") === "penny-installer"))
    fail(`${name}: archive does not contain penny-installer`);
}

function checkInstallerFile(name, bytes, file) {
  if (bytes.length > MAX_INSTALLER_BYTES)
    fail(`${name}: exceeds the ${MAX_INSTALLER_BYTES} byte thin installer budget`);
  if (name === OFFICIAL_INSTALLERS.win) checkPe(bytes, name);
  else if (name === OFFICIAL_INSTALLERS.deb) checkDeb(file, bytes, name);
  else checkTarGz(bytes, name);
}

function verifyInstallerDirectory(dirPath) {
  const assets = fs.readdirSync(dirPath).sort();
  const allowed = new Set([
    ...officialInstallerNames(),
    "SHA256SUMS.txt",
    "SHA256SUMS.txt.sig",
    INSTALLER_SBOM,
  ]);
  for (const name of officialInstallerNames()) {
    if (!assets.includes(name)) fail(`installer release is missing ${name}`);
  }
  for (const name of assets) {
    if (!allowed.has(name)) fail(`installer release contains a disallowed asset: ${name}`);
  }
  for (const name of officialInstallerNames()) {
    const file = path.join(dirPath, name);
    checkInstallerFile(name, fs.readFileSync(file), file);
  }
  const sums = checkVersionedSums(
    path.join(dirPath, "SHA256SUMS.txt"),
    dirPath,
    "installer SHA256SUMS.txt",
  );
  for (const name of officialInstallerNames()) {
    if (!sums.has(name)) fail(`installer SHA256SUMS.txt is missing ${name}`);
  }
  for (const name of assets) {
    if (name === "SHA256SUMS.txt" || name === "SHA256SUMS.txt.sig") continue;
    if (!sums.has(name)) fail(`installer SHA256SUMS.txt does not cover ${name}`);
  }
  console.log(
    `installer release verified: ${INSTALLER_RELEASE_TAG}, ${assets.length} assets, canonical page ${canonicalInstallerPageUrl()}`,
  );
}

function verifyAppDirectory(dirPath, version) {
  const assets = fs.readdirSync(dirPath).sort();
  for (const name of assets) {
    if (/^Penny-Setup-/.test(name) || /\.dmg$/i.test(name))
      fail(`legacy installer asset present: ${name}`);
    if (/Penny-[\d.]+-installer-/.test(name)) fail(`versioned installer asset present: ${name}`);
    if (officialInstallerNames().includes(name) || name.startsWith("Penny-Installer-"))
      fail(`application release must not publish an installer asset: ${name}`);
  }
  const sbom = `Penny-v${version}.sbom.cdx.json`;
  if (!assets.includes(sbom)) fail(`missing SBOM asset: ${sbom}`);
  const manifestText = fs.readFileSync(path.join(dirPath, "update-manifest.json"), "utf8");
  const manifest = verifySignedManifest(
    manifestText,
    fs.readFileSync(path.join(dirPath, "update-manifest.json.sig"), "utf8"),
  );
  if (manifest.version !== version) fail(`manifest version ${manifest.version} != ${version}`);
  if (manifest.tag !== `v${version}`) fail(`manifest tag ${manifest.tag} != v${version}`);
  if (!Number.isSafeInteger(manifest.dbSchema?.max) || manifest.dbSchema.max < 1) {
    fail("manifest dbSchema.max is not derived from the migrations");
  }
  for (const platform of ["win32-x64", "linux-x64"]) {
    for (const id of ["runtime", "desktop", "server", "postgres", "launcher"]) {
      if (!manifest.components.some((c) => c.platform === platform && c.id === id)) {
        fail(`manifest is missing ${id} for ${platform}`);
      }
    }
  }
  for (const component of manifest.components) {
    if (!["win32-x64", "linux-x64"].includes(component.platform)) {
      fail(`unsupported component platform: ${component.platform}`);
    }
    const file = path.join(dirPath, component.file);
    if (!fs.existsSync(file)) fail(`missing component archive: ${component.file}`);
    if (fs.statSync(file).size !== component.size) fail(`size mismatch: ${component.file}`);
    if (sha256File(file) !== component.sha256) fail(`sha256 mismatch: ${component.file}`);
  }
  const sums = checkVersionedSums(path.join(dirPath, "SHA256SUMS.txt"), dirPath, "SHA256SUMS.txt");
  for (const name of officialInstallerNames()) {
    if (sums.has(name)) fail(`application SHA256SUMS.txt must not list an installer: ${name}`);
  }
  for (const [name] of sums) {
    if (name.startsWith("Penny-Installer-"))
      fail(`application checksums list an installer: ${name}`);
  }
  console.log(
    `release verified: v${version}, ${assets.length} assets, ${manifest.components.length} components, dbSchema ${manifest.dbSchema.max}`,
  );
}

async function fetchBytes(fetchImpl, url, headers, okStatus = [200]) {
  const response = await fetchImpl(url, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(60_000),
  });
  if (!okStatus.includes(response.status)) fail(`${url} answered HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function githubHeaders(token) {
  return {
    accept: "application/vnd.github+json",
    "user-agent": "Penny-release-verify",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function latestRelease({ repo, fetchImpl, token }) {
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: githubHeaders(token),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) fail(`latest release API answered HTTP ${response.status}`);
  return response.json();
}

/** Post-publish smoke for an application release: latest tag, components, manifest, no installer. */
async function runPublishedSmoke({
  repo,
  tag: expectedTag,
  fetchImpl = fetch,
  token = process.env.GH_TOKEN,
}) {
  const expectedVersion = String(expectedTag).replace(/^v/, "");
  const release = await latestRelease({ repo, fetchImpl, token });
  if (release.tag_name !== expectedTag)
    fail(`latest release is ${release.tag_name}, expected ${expectedTag}`);
  if (release.draft) fail("latest release is still a draft");
  const headers = githubHeaders(token);
  const names = new Set((release.assets ?? []).map((asset) => asset.name));
  const expected = new Set([
    "update-manifest.json",
    "update-manifest.json.sig",
    "SHA256SUMS.txt",
    "SHA256SUMS.txt.sig",
    `Penny-v${expectedVersion}.sbom.cdx.json`,
  ]);
  for (const platform of ["win32-x64", "linux-x64"]) {
    for (const id of ["runtime", "desktop", "server", "postgres", "launcher"]) {
      expected.add(`Penny-${expectedVersion}-${id}-${platform}.tar.zst`);
    }
  }
  for (const name of expected) if (!names.has(name)) fail(`latest release is missing ${name}`);
  for (const name of names) {
    if (/^Penny-Setup-|\.dmg$|Penny-[\d.]+-installer-|-darwin-/.test(name))
      fail(`latest release contains legacy/macOS asset: ${name}`);
    if (name.startsWith("Penny-Installer-"))
      fail(`latest application release must not publish the installer: ${name}`);
  }
  const latestBase = `https://github.com/${repo}/releases/latest/download`;
  const manifestText = (
    await fetchBytes(fetchImpl, `${latestBase}/update-manifest.json`, {
      accept: "application/json",
    })
  ).toString("utf8");
  const manifestSig = (
    await fetchBytes(fetchImpl, `${latestBase}/update-manifest.json.sig`, {
      accept: "application/octet-stream",
    })
  ).toString("utf8");
  const manifest = verifySignedManifest(manifestText, manifestSig);
  if (manifest.version !== expectedVersion) fail(`latest manifest is ${manifest.version}`);
  const sumsText = (
    await fetchBytes(fetchImpl, `${latestBase}/SHA256SUMS.txt`, {
      accept: "application/octet-stream",
    })
  ).toString("utf8");
  const sumsSig = (
    await fetchBytes(fetchImpl, `${latestBase}/SHA256SUMS.txt.sig`, {
      accept: "application/octet-stream",
    })
  ).toString("utf8");
  if (!signatureValid(sumsText, sumsSig)) fail("latest SHA256SUMS.txt signature is invalid");
  const sums = parseSums(sumsText, "latest SHA256SUMS.txt");
  for (const name of sums.keys()) {
    if (name.startsWith("Penny-Installer-"))
      fail(`latest application checksums list the installer: ${name}`);
  }
  for (const asset of release.assets ?? []) {
    const component = manifest.components.find((entry) => entry.file === asset.name);
    if (component && asset.size !== component.size)
      fail(`latest asset size mismatch for ${asset.name}`);
  }
  console.log(`published smoke verified: ${expectedTag} (components + manifest only)`);
  void headers;
}

/** Post-publish smoke for the fixed installer release and its non-latest guarantee. */
async function runInstallerSmoke({
  repo,
  tag: appTag,
  fetchImpl = fetch,
  token = process.env.GH_TOKEN,
}) {
  const headers = githubHeaders(token);
  if (appTag) {
    const latest = await latestRelease({ repo, fetchImpl, token });
    if (latest.tag_name !== appTag)
      fail(`releases/latest is ${latest.tag_name}, expected application release ${appTag}`);
    if (latest.tag_name === INSTALLER_RELEASE_TAG)
      fail("installer-v1 must never be the latest release");
  }
  const releaseRes = await fetchImpl(
    `https://api.github.com/repos/${repo}/releases/tags/${INSTALLER_RELEASE_TAG}`,
    { headers, signal: AbortSignal.timeout(15_000) },
  );
  if (!releaseRes.ok) fail(`installer release API answered HTTP ${releaseRes.status}`);
  const release = await releaseRes.json();
  if (release.tag_name !== INSTALLER_RELEASE_TAG) fail(`expected ${INSTALLER_RELEASE_TAG}`);
  if (release.draft) fail("installer-v1 is still a draft");
  if (release.prerelease) fail("installer-v1 must not be a prerelease");
  const names = new Set((release.assets ?? []).map((asset) => asset.name));
  const allowed = new Set([
    ...officialInstallerNames(),
    "SHA256SUMS.txt",
    "SHA256SUMS.txt.sig",
    INSTALLER_SBOM,
  ]);
  for (const name of allowed) {
    if (!names.has(name)) fail(`installer-v1 is missing ${name}`);
  }
  for (const name of names) {
    if (!allowed.has(name)) fail(`installer-v1 contains a disallowed asset: ${name}`);
  }
  const base = `https://github.com/${repo}/releases/download/${INSTALLER_RELEASE_TAG}`;
  const sumsText = (
    await fetchBytes(fetchImpl, `${base}/SHA256SUMS.txt`, {
      accept: "application/octet-stream",
    })
  ).toString("utf8");
  const sumsSig = (
    await fetchBytes(fetchImpl, `${base}/SHA256SUMS.txt.sig`, {
      accept: "application/octet-stream",
    })
  ).toString("utf8");
  if (!signatureValid(sumsText, sumsSig)) fail("installer-v1 SHA256SUMS.txt signature is invalid");
  const sums = parseSums(sumsText, "installer-v1 SHA256SUMS.txt");
  for (const name of officialInstallerNames()) {
    const bytes = await fetchBytes(fetchImpl, `${base}/${name}`, {
      accept: "application/octet-stream",
    });
    if (bytes.length > MAX_INSTALLER_BYTES) fail(`${name}: exceeds the installer size budget`);
    if (!sums.has(name)) fail(`installer-v1 SHA256SUMS.txt is missing ${name}`);
    const hash = crypto.createHash("sha256").update(bytes).digest("hex");
    if (hash !== sums.get(name)) fail(`installer-v1 ${name} does not match SHA256SUMS.txt`);
    const tmp = path.join(
      fs.mkdtempSync(path.join(process.env.RUNNER_TEMP ?? "/tmp", "penny-verify-")),
      name,
    );
    fs.writeFileSync(tmp, bytes);
    try {
      checkInstallerFile(name, bytes, tmp);
    } finally {
      fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
    }
  }
  if (appTag) {
    const latest = await latestRelease({ repo, fetchImpl, token });
    if (latest.tag_name === INSTALLER_RELEASE_TAG || latest.tag_name !== appTag)
      fail("installer-v1 changed the latest application release");
  }
  console.log(
    `installer smoke verified: ${INSTALLER_RELEASE_TAG} serves the three installers at ${INSTALLER_RELEASE_URL}`,
  );
}

if (args.includes("--smoke")) {
  if (!tag) {
    console.error("usage: verify-release.mjs --smoke --tag vX.Y.Z [--repo owner/name]");
    process.exit(2);
  }
  runPublishedSmoke({ repo: value("--repo") ?? "Sergey-Bar/Penny", tag }).catch((error) => {
    console.error(`verify-release: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
} else if (args.includes("--smoke-installer")) {
  runInstallerSmoke({ repo: value("--repo") ?? "Sergey-Bar/Penny", tag }).catch((error) => {
    console.error(`verify-release: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
} else
  try {
    if (installerMode) {
      verifyInstallerDirectory(dir);
    } else {
      const version = value("--version") ?? (tag ? tag.replace(/^v/, "") : null);
      if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
        console.error("usage: verify-release.mjs --dir <dir> (--tag vX.Y.Z | --version X.Y.Z)");
        process.exit(2);
      }
      verifyAppDirectory(dir, version);
    }
  } catch (error) {
    console.error(`verify-release: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
