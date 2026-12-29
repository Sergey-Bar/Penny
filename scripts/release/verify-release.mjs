#!/usr/bin/env node
// Verifies downloaded release assets before publishing. Used by the release workflow's
// verify-draft job and by the published release audit.
//   node scripts/release/verify-release.mjs --dir verify --tag v4.1.0
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import zlib from "node:zlib";
import { OFFICIAL_INSTALLERS, officialInstallerNames } from "./assets.mjs";
import { signatureValid, verifySignedManifest } from "./manifest.mjs";

const MAX_INSTALLER_BYTES = 64 * 1024 * 1024;

const args = process.argv.slice(2);
const value = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const dir = value("--dir") ?? "verify";
const tag = value("--tag");
const version = value("--version") ?? (tag ? tag.replace(/^v/, "") : null);
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("usage: verify-release.mjs --dir <dir> (--tag vX.Y.Z | --version X.Y.Z)");
  process.exit(2);
}
const fail = (message) => {
  throw new Error(message);
};
const sha256File = (file) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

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
      if (result.stdout.trim() !== "amd64") fail(`${name}: architecture is ${result.stdout.trim()}`);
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
  }
  const text = Buffer.from(data).toString("latin1");
  const match = /Architecture:\s*([A-Za-z0-9-]+)/.exec(text);
  if (match && match[1] !== "amd64") fail(`${name}: architecture is ${match[1]}`);
}

function checkTarGz(bytes, name) {
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b)
    fail(`${name}: not a gzip archive`);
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

/** Post-publish smoke: exact latest API, stable latest/download URLs, signatures and format checks. */
async function runPublishedSmoke({ repo, tag, fetchImpl = fetch, token = process.env.GH_TOKEN }) {
  const headers = {
    accept: "application/vnd.github+json",
    "user-agent": "Penny-release-verify",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  const expectedVersion = String(tag).replace(/^v/, "");
  const releaseRes = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!releaseRes.ok) fail(`latest release API answered HTTP ${releaseRes.status}`);
  const release = await releaseRes.json();
  if (release.tag_name !== tag) fail(`latest release is ${release.tag_name}, expected ${tag}`);
  if (release.draft) fail("latest release is still a draft");
  const names = new Set((release.assets ?? []).map((asset) => asset.name));
  const expected = new Set([
    "update-manifest.json",
    "update-manifest.json.sig",
    "SHA256SUMS.txt",
    "SHA256SUMS.txt.sig",
    `Penny-v${expectedVersion}.sbom.cdx.json`,
    ...officialInstallerNames(),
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
  }
  const latestBase = `https://github.com/${repo}/releases/latest/download`;
  const manifestText = (
    await fetchBytes(fetchImpl, `${latestBase}/update-manifest.json`, { accept: "application/json" })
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
  const sums = new Map();
  for (const line of sumsText.split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/.exec(line.trim());
    if (match) sums.set(match[2], match[1]);
  }
  for (const asset of release.assets ?? []) {
    const component = manifest.components.find((entry) => entry.file === asset.name);
    if (component && asset.size !== component.size)
      fail(`latest asset size mismatch for ${asset.name}`);
  }
  for (const name of officialInstallerNames()) {
    const bytes = await fetchBytes(fetchImpl, `${latestBase}/${name}`, {
      accept: "application/octet-stream",
    });
    if (bytes.length > MAX_INSTALLER_BYTES) fail(`${name}: exceeds the installer size budget`);
    if (!sums.has(name)) fail(`latest SHA256SUMS.txt is missing ${name}`);
    const hash = crypto.createHash("sha256").update(bytes).digest("hex");
    if (hash !== sums.get(name)) fail(`latest ${name} does not match SHA256SUMS.txt`);
    if (name === OFFICIAL_INSTALLERS.win) checkPe(bytes, name);
    else if (name === OFFICIAL_INSTALLERS.deb) checkDeb(name, bytes, name);
    else checkTarGz(bytes, name);
  }
  console.log(`published smoke verified: ${tag}`);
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
} else
try {
  const assets = fs.readdirSync(dir).sort();
  for (const name of officialInstallerNames()) {
    if (!assets.includes(name)) fail(`missing stable installer: ${name}`);
  }
  for (const name of assets) {
    if (/^Penny-Setup-/.test(name) || /\.dmg$/i.test(name))
      fail(`legacy installer asset present: ${name}`);
    if (/Penny-[\d.]+-installer-/.test(name)) fail(`versioned installer asset present: ${name}`);
  }
  for (const name of officialInstallerNames()) {
    const file = path.join(dir, name);
    const bytes = fs.readFileSync(file);
    if (bytes.length > MAX_INSTALLER_BYTES)
      fail(`${name}: exceeds the ${MAX_INSTALLER_BYTES} byte thin installer budget`);
    if (name === OFFICIAL_INSTALLERS.win) checkPe(bytes, name);
    else if (name === OFFICIAL_INSTALLERS.deb) checkDeb(file, bytes, name);
    else checkTarGz(bytes, name);
  }
  const sbom = `Penny-v${version}.sbom.cdx.json`;
  if (!assets.includes(sbom)) fail(`missing SBOM asset: ${sbom}`);
  const manifestText = fs.readFileSync(path.join(dir, "update-manifest.json"), "utf8");
  const manifest = verifySignedManifest(
    manifestText,
    fs.readFileSync(path.join(dir, "update-manifest.json.sig"), "utf8"),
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
    const file = path.join(dir, component.file);
    if (!fs.existsSync(file)) fail(`missing component archive: ${component.file}`);
    if (fs.statSync(file).size !== component.size) fail(`size mismatch: ${component.file}`);
    if (sha256File(file) !== component.sha256) fail(`sha256 mismatch: ${component.file}`);
  }
  const sumsText = fs.readFileSync(path.join(dir, "SHA256SUMS.txt"), "utf8");
  if (!signatureValid(sumsText, fs.readFileSync(path.join(dir, "SHA256SUMS.txt.sig"), "utf8"))) {
    fail("SHA256SUMS.txt signature is invalid for the embedded release public key");
  }
  const listed = new Set();
  for (const line of sumsText.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/.exec(line.trim());
    if (!match) fail(`malformed checksum line: ${line}`);
    const [, expected, name] = match;
    listed.add(name);
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) fail(`checksum lists a missing asset: ${name}`);
    if (sha256File(file) !== expected) fail(`checksum mismatch for ${name}`);
  }
  for (const name of officialInstallerNames()) {
    if (!listed.has(name)) fail(`SHA256SUMS.txt is missing the stable installer ${name}`);
  }
  console.log(
    `release verified: v${version}, ${assets.length} assets, ${manifest.components.length} components, dbSchema ${manifest.dbSchema.max}`,
  );
} catch (error) {
  console.error(`verify-release: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
