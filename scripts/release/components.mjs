// Component packaging for the thin installer (ADR 0010): stage the four components, archive each
// with the platform extension and write the signed update manifest.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  archiveForPlatform,
  buildManifest,
  expectedComponentFile,
  readProjectDbSchemaMax,
  signManifest,
  verifyManifestAssets,
  verifySignedManifest,
} from "./manifest.mjs";

export const COMPONENT_FILES = {
  desktop: [
    "desktop/main.cjs",
    "desktop/update.cjs",
    "desktop/navigation.cjs",
    "desktop/embedded-postgres.cjs",
    "desktop/i18n.cjs",
    "desktop/port-store.cjs",
    "desktop/launcher-control.cjs",
    "desktop/runtime-env.cjs",
    "desktop/icon.png",
  ],
};

export function platformKey(platform = process.platform, arch = process.arch) {
  if (!["win32", "linux"].includes(platform)) {
    throw new Error(`unsupported platform: ${platform}`);
  }
  if (arch !== "x64") throw new Error(`unsupported arch: ${arch}`);
  return `${platform}-${arch}`;
}

export function readElectronVersion(root) {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(root, "node_modules", "electron", "package.json"), "utf8"),
    ).version;
  } catch {
    return "0.0.0";
  }
}

export function readPostgresVersion(root) {
  try {
    const text = fs.readFileSync(path.join(root, "scripts", "fetch-postgres.mjs"), "utf8");
    return /const VERSION = "([^"]+)"/.exec(text)?.[1] ?? "17.0.0";
  } catch {
    return "17.0.0";
  }
}

export function readLauncherVersion(root) {
  try {
    const text = fs.readFileSync(path.join(root, "launcher", "Cargo.toml"), "utf8");
    return /^version\s*=\s*"([^"]+)"/m.exec(text)?.[1] ?? "1.0.0";
  } catch {
    return "1.0.0";
  }
}

/** Archives the signed launcher binary as the `launcher` component for one platform/arch. */
export function archiveLauncher({ sourceBinary, outDir, version, platform = process.platform }) {
  const key = platformKey(platform, "x64");
  fs.mkdirSync(outDir, { recursive: true });
  const staging = fs.mkdtempSync(path.join(outDir, "launcher-stage-"));
  try {
    const name = platform === "win32" ? "penny-launcher.exe" : "penny-launcher";
    fs.copyFileSync(sourceBinary, path.join(staging, name));
    const file = expectedComponentFile({ version, id: "launcher", platform: key });
    return archiveComponent({
      sourceDir: staging,
      archiveFile: path.join(outDir, file),
      platform,
    });
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

function copyDir(from, to) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  // Preserve symlinks: macOS Electron.app frameworks and Linux libraries depend on them.
  fs.cpSync(from, to, {
    recursive: true,
    dereference: false,
    verbatimSymlinks: true,
    preserveTimestamps: true,
  });
}

/**
 * Stages the four components for one platform/arch under `outDir`.
 * `standaloneDir` is the assembled Next.js standalone server directory.
 */
export function stageComponents({
  root,
  outDir,
  platform = process.platform,
  arch = process.arch,
  version,
  standaloneDir = path.join(root, ".next", "standalone"),
}) {
  const key = platformKey(platform, arch);
  const base = path.join(outDir, key);
  fs.rmSync(base, { recursive: true, force: true });
  const dirs = {
    runtime: path.join(base, "runtime"),
    desktop: path.join(base, "desktop"),
    server: path.join(base, "server"),
    postgres: path.join(base, "postgres"),
  };

  const electronDist = path.join(root, "node_modules", "electron", "dist");
  if (!fs.existsSync(electronDist)) {
    throw new Error(`Electron runtime is missing at ${electronDist}; run npm ci first`);
  }
  copyDir(electronDist, dirs.runtime);

  fs.mkdirSync(dirs.desktop, { recursive: true });
  for (const rel of COMPONENT_FILES.desktop) {
    const source = path.join(root, rel);
    if (!fs.existsSync(source)) throw new Error(`desktop component file is missing: ${rel}`);
    fs.copyFileSync(source, path.join(dirs.desktop, path.basename(rel)));
  }
  fs.writeFileSync(
    path.join(dirs.desktop, "package.json"),
    `${JSON.stringify(
      {
        name: "penny-desktop-shell",
        productName: "Penny",
        version,
        private: true,
        main: "main.cjs",
      },
      null,
      2,
    )}\n`,
  );

  if (!fs.existsSync(path.join(standaloneDir, "server.js"))) {
    throw new Error(`standalone server is missing at ${standaloneDir}`);
  }
  copyDir(standaloneDir, dirs.server);

  const postgresRoot = path.join(root, "desktop", "postgres");
  const platformPostgres = path.join(postgresRoot, key);
  const postgresSource = fs.existsSync(platformPostgres) ? platformPostgres : postgresRoot;
  if (!fs.existsSync(path.join(postgresSource, "bin"))) {
    throw new Error(`PostgreSQL component is missing for ${key}; run scripts/fetch-postgres.mjs`);
  }
  copyDir(postgresSource, dirs.postgres);

  return { key, base, dirs };
}

export function archiveComponent({ sourceDir, archiveFile, platform }) {
  fs.mkdirSync(path.dirname(archiveFile), { recursive: true });
  fs.rmSync(archiveFile, { force: true });
  const ext = archiveForPlatform(platform);
  if (ext !== "tar.zst") throw new Error(`unsupported archive format: ${ext}`);
  try {
    execFileSync("tar", ["--zstd", "-cf", archiveFile, "-C", sourceDir, "."], {
      stdio: "pipe",
    });
  } catch (first) {
    const tempTar = `${archiveFile}.tmp.tar`;
    try {
      execFileSync("tar", ["-cf", tempTar, "-C", sourceDir, "."], { stdio: "pipe" });
      execFileSync("zstd", ["-q", "-f", tempTar, "-o", archiveFile], { stdio: "pipe" });
    } catch (second) {
      throw new Error(
        `tar.zst failed for ${archiveFile}: ${second instanceof Error ? second.message : String(first)}`,
      );
    } finally {
      fs.rmSync(tempTar, { force: true });
    }
  }
  return archiveFile;
}

export function packageComponents({
  root,
  outDir = path.join(root, "dist-desktop"),
  platform = process.platform,
  arch = process.arch,
  version,
  standaloneDir,
  publishedAt,
  minLauncher = "1.0.0",
  dbSchemaMax = readProjectDbSchemaMax(root),
  launcherBinary,
  sign = true,
}) {
  const key = platformKey(platform, arch);
  const releaseDir = path.join(outDir, "release");
  fs.mkdirSync(releaseDir, { recursive: true });
  const staged = stageComponents({
    root,
    outDir: path.join(outDir, "components"),
    platform,
    arch,
    version,
    standaloneDir,
  });
  const launcherSource =
    launcherBinary ||
    process.env.PENNY_LAUNCHER_BINARY ||
    path.join(
      root,
      "launcher",
      "target",
      "release",
      platform === "win32" ? "penny-launcher.exe" : "penny-launcher",
    );
  if (!fs.existsSync(launcherSource)) {
    throw new Error(
      `launcher component binary is missing at ${launcherSource}; build it with cargo build --release --manifest-path launcher/Cargo.toml --bin penny-launcher`,
    );
  }
  const versions = {
    runtime: readElectronVersion(root),
    desktop: version,
    server: version,
    postgres: readPostgresVersion(root),
    launcher: readLauncherVersion(root),
  };
  fs.writeFileSync(
    path.join(releaseDir, "component-versions.json"),
    `${JSON.stringify(versions, null, 2)}\n`,
  );
  const archives = [];
  for (const id of ["runtime", "desktop", "server", "postgres"]) {
    const file = expectedComponentFile({ version, id, platform: key });
    archives.push(
      archiveComponent({
        sourceDir: staged.dirs[id],
        archiveFile: path.join(releaseDir, file),
        platform,
      }),
    );
  }
  archives.push(archiveLauncher({ root, sourceBinary: launcherSource, outDir, version, platform }));
  const manifest = buildManifest({
    dir: releaseDir,
    version,
    publishedAt,
    minLauncher,
    dbSchema: { max: dbSchemaMax },
    componentVersions: versions,
  });
  const manifestPath = path.join(releaseDir, "update-manifest.json");
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  fs.writeFileSync(manifestPath, text);
  if (sign) {
    if (!process.env.PENNY_UPDATE_SIGNING_KEY) {
      throw new Error("PENNY_UPDATE_SIGNING_KEY is required to sign the update manifest");
    }
    const sig = signManifest(text);
    fs.writeFileSync(`${manifestPath}.sig`, `${sig}\n`);
    verifySignedManifest(text, sig);
  } else {
    fs.rmSync(`${manifestPath}.sig`, { force: true });
  }
  verifyManifestAssets(manifest, releaseDir);
  return { manifest, manifestPath, releaseDir, archives, stages: staged };
}
