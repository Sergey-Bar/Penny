// One definition of the thin installer assets. The release publishes stable, version-free names
// so `releases/latest/download/<name>` always works without JavaScript, redirects or a snapshot:
//   Windows: Penny-Installer-win32-x64.exe
//   Linux:   Penny-Installer-linux-x64.deb (bootstrap package) and Penny-Installer-linux-x64.tar.gz
// The release tag, the signed manifest and the About screen carry the version. macOS and arm64 are
// not supported desktop targets and are not published.
// Components, update-manifest, checksums, SBOM, source archives and launcher internals are not
// installers and are never counted as installer downloads.
export const OFFICIAL_INSTALLERS = {
  win: "Penny-Installer-win32-x64.exe",
  deb: "Penny-Installer-linux-x64.deb",
  tar: "Penny-Installer-linux-x64.tar.gz",
};

export const OFFICIAL_INSTALLER_TARGETS = ["win32-x64", "linux-x64"];

// Historical releases used `Penny-<version>-installer-<platform>-<arch>.<ext>`; keep counting those
// files so the total does not lose earlier downloads.
const HISTORICAL_INSTALLER_NAME =
  /^Penny-\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?-installer-(?:win32-x64\.exe|(?:linux-(?:x64|arm64)|darwin-(?:arm64|x64))\.tar\.gz)$/;

export const THIN_INSTALLER_NAME =
  /^(?:Penny-Installer-(?:win32-x64\.exe|linux-x64\.deb|linux-x64\.tar\.gz)|Penny-\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?-installer-(?:win32-x64\.exe|(?:linux-(?:x64|arm64)|darwin-(?:arm64|x64))\.tar\.gz))$/;

export function isThinInstallerAsset(name) {
  return typeof name === "string" && THIN_INSTALLER_NAME.test(name);
}

export function isHistoricalThinInstallerAsset(name) {
  return typeof name === "string" && HISTORICAL_INSTALLER_NAME.test(name);
}

/** Platform and file type for a counted installer asset, or null when it is not an installer. */
export function installerAssetKind(name) {
  if (!isThinInstallerAsset(name)) return null;
  if (name.endsWith(".exe")) return { platform: "win32-x64", kind: "exe" };
  if (name.endsWith(".deb")) return { platform: "linux-x64", kind: "deb" };
  if (name.endsWith(".tar.gz")) {
    if (name.includes("darwin-arm64")) return { platform: "darwin-arm64", kind: "tar.gz" };
    if (name.includes("darwin-x64")) return { platform: "darwin-x64", kind: "tar.gz" };
    if (name.includes("linux-arm64")) return { platform: "linux-arm64", kind: "tar.gz" };
    return { platform: "linux-x64", kind: "tar.gz" };
  }
  return null;
}

/** Every stable installer file name published on the latest release. */
export function officialInstallerNames() {
  return Object.values(OFFICIAL_INSTALLERS);
}

/** Stable download URL that always resolves to the latest release asset. */
export function officialInstallerUrl(repo, name) {
  if (!Object.values(OFFICIAL_INSTALLERS).includes(name)) {
    throw new Error(`not an official installer: ${name}`);
  }
  return `https://github.com/${repo}/releases/latest/download/${name}`;
}

/** Canonical published file name for one platform/arch thin installer. */
export function thinInstallerFileName(version, platform, arch) {
  if (!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version)) {
    throw new Error(`invalid version: ${version}`);
  }
  const target = `${platform}-${arch}`;
  if (target === "win32-x64") return OFFICIAL_INSTALLERS.win;
  if (target === "linux-x64") return OFFICIAL_INSTALLERS.tar;
  throw new Error(`unsupported thin installer target: ${target}`);
}
