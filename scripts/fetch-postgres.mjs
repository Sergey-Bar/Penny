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

function assetsFor(hostPlatform, hostArch) {
  if (hostPlatform === "win32" && hostArch === "x64") {
    return [{ asset: `postgresql-${VERSION}-x86_64-pc-windows-msvc.zip`, dest: target }];
  }
  if (hostPlatform === "darwin") {
    // A single macOS runner builds both DMGs. Ship both payloads and let embedded-postgres.cjs
    // pick by process.arch; a flat host-arch copy would silently break the other DMG.
    return [
      {
        asset: `postgresql-${VERSION}-aarch64-apple-darwin.tar.gz`,
        dest: path.join(target, "darwin-arm64"),
      },
      {
        asset: `postgresql-${VERSION}-x86_64-apple-darwin.tar.gz`,
        dest: path.join(target, "darwin-x64"),
      },
    ];
  }
  if (hostPlatform === "linux" && (hostArch === "x64" || hostArch === "arm64")) {
    const triple = hostArch === "x64" ? "x86_64-unknown-linux-gnu" : "aarch64-unknown-linux-gnu";
    return [
      {
        asset: `postgresql-${VERSION}-${triple}.tar.gz`,
        dest: path.join(target, `linux-${hostArch}`),
      },
    ];
  }
  throw new Error(
    `No pinned PostgreSQL binary for ${hostPlatform}-${hostArch}. Add one in fetch-postgres.mjs.`,
  );
}

const assets = assetsFor(platform, arch);
const binName = platform === "win32" ? "pg_ctl.exe" : "pg_ctl";

if (platform === "darwin") {
  // Remove a legacy flat copy so the runtime cannot fall back to the wrong architecture.
  for (const entry of ["bin", "lib", "share", "LICENSE", "COPYRIGHT"]) {
    fs.rmSync(path.join(target, entry), { recursive: true, force: true });
  }
}

fs.mkdirSync(cache, { recursive: true });

async function download(url, file) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(file, bytes);
  return bytes;
}

const base = `https://github.com/theseus-rs/postgresql-binaries/releases/download/${VERSION}`;

for (const { asset, dest } of assets) {
  if (fs.existsSync(path.join(dest, "bin", binName))) {
    console.log(`fetch-postgres: already present at ${dest}`);
    continue;
  }
  const archive = path.join(cache, asset);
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

  const extract = path.join(cache, `extract-${VERSION}-${asset.replace(/[^a-z0-9]+/gi, "-")}`);
  fs.rmSync(extract, { recursive: true, force: true });
  fs.mkdirSync(extract, { recursive: true });
  const tar = spawnSync("tar", ["-xf", archive, "-C", extract], { encoding: "utf8" });
  if (tar.status !== 0)
    throw new Error(`fetch-postgres: extract failed: ${tar.stderr || tar.stdout}`);
  const [packageRoot] = fs.readdirSync(extract);
  const source = path.join(extract, packageRoot);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of ["bin", "lib", "share", "LICENSE", "COPYRIGHT"]) {
    const from = path.join(source, entry);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(dest, entry), { recursive: true });
  }
  console.log(`fetch-postgres: ${VERSION} ${asset} ready at ${dest}`);
}
