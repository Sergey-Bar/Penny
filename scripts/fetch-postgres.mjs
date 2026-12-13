// Fetches the pinned PostgreSQL binaries used by the desktop app. Binaries are not committed;
// this script verifies the published checksum and extracts only the runtime folders.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const VERSION = "17.12.0";
const root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, "desktop", "postgres");
const cache = path.join(root, "node_modules", ".cache", "penny-postgres");

const platform = process.platform;
const arch = process.arch;
const asset =
  platform === "win32" && arch === "x64"
    ? `postgresql-${VERSION}-x86_64-pc-windows-msvc.zip`
    : platform === "darwin" && arch === "arm64"
      ? `postgresql-${VERSION}-aarch64-apple-darwin.tar.gz`
      : platform === "darwin" && arch === "x64"
        ? `postgresql-${VERSION}-x86_64-apple-darwin.tar.gz`
        : null;
if (!asset) {
  throw new Error(
    `No pinned PostgreSQL binary for ${platform}-${arch}. Add one in fetch-postgres.mjs.`,
  );
}
if (fs.existsSync(path.join(target, "bin", platform === "win32" ? "pg_ctl.exe" : "pg_ctl"))) {
  console.log(`fetch-postgres: already present at ${target}`);
  process.exit(0);
}

const base = `https://github.com/theseus-rs/postgresql-binaries/releases/download/${VERSION}`;
fs.mkdirSync(cache, { recursive: true });
const archive = path.join(cache, asset);

async function download(url, file) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(file, bytes);
  return bytes;
}

if (!fs.existsSync(archive)) {
  console.log(`fetch-postgres: downloading ${asset}`);
  await download(`${base}/${asset}`, archive);
}
const checksumText = (await download(`${base}/${asset}.sha256`, `${archive}.sha256`)).toString(
  "utf8",
);
const expected = checksumText.trim().split(/\s+/)[0].toLowerCase();
const actual = crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
if (expected !== actual) throw new Error(`fetch-postgres: checksum mismatch for ${asset}`);

const extract = path.join(cache, `extract-${VERSION}-${platform}-${arch}`);
fs.rmSync(extract, { recursive: true, force: true });
fs.mkdirSync(extract, { recursive: true });
const tar = spawnSync("tar", ["-xf", archive, "-C", extract], { encoding: "utf8" });
if (tar.status !== 0)
  throw new Error(`fetch-postgres: extract failed: ${tar.stderr || tar.stdout}`);
const [packageRoot] = fs.readdirSync(extract);
const source = path.join(extract, packageRoot);
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
for (const entry of ["bin", "lib", "share", "LICENSE", "COPYRIGHT"]) {
  const from = path.join(source, entry);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(target, entry), { recursive: true });
}
console.log(`fetch-postgres: ${VERSION} ready at ${target}`);
