// One definition of the thin installer assets and their single canonical download location.
//
// The installer is published once, outside the normal application release stream, as the fixed,
// non-latest GitHub release `installer-v1`. It installs and upgrades every current and future Penny
// release from the signed latest manifest; normal application releases never publish an installer.
//
// The release page is the only linked download location:
//   https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1
// It contains exactly these platform files plus their checksums/provenance:
//   Windows: Penny-Installer-win32-x64.exe
//   Linux:   Penny-Installer-linux-x64.deb (bootstrap package) and Penny-Installer-linux-x64.tar.gz
// The application version lives in the release tag, the signed manifest and the About screen.
// macOS and arm64 are not supported desktop targets and are not published.
// Components, update-manifest, checksums, SBOM, source archives and launcher internals are not
// installers and are never counted as installer downloads.
export const REPO = "Sergey-Bar/Penny";
export const INSTALLER_RELEASE_TAG = "installer-v1";
export const INSTALLER_RELEASE_URL = `https://github.com/${REPO}/releases/tag/${INSTALLER_RELEASE_TAG}`;

export const OFFICIAL_INSTALLERS = {
  win: "Penny-Installer-win32-x64.exe",
  deb: "Penny-Installer-linux-x64.deb",
  tar: "Penny-Installer-linux-x64.tar.gz",
};

export const OFFICIAL_INSTALLER_TARGETS = ["win32-x64", "linux-x64"];

// Historical releases used `Penny-<version>-installer-<platform>-<arch>.<ext>`; keep recognizing them
// for internal archive metrics only. They never contribute to the public installer-v1 total.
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

/** True only for the three fixed installer file names published in `installer-v1`. */
export function isOfficialInstallerAsset(name) {
  return Object.values(OFFICIAL_INSTALLERS).includes(name);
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

/** Every stable installer file name published in `installer-v1`. */
export function officialInstallerNames() {
  return Object.values(OFFICIAL_INSTALLERS);
}

/** The one canonical download page linked from README and every website locale. */
export function canonicalInstallerPageUrl() {
  return INSTALLER_RELEASE_URL;
}

/**
 * Canonical page URL for a repository. Only the official repository is allowed; forks link to their
 * own fixed release page.
 */
export function canonicalInstallerUrl(repo = REPO) {
  if (repo !== REPO) throw new Error(`unexpected repository: ${repo}`);
  return INSTALLER_RELEASE_URL;
}

/** Direct asset URL inside the fixed installer release (used only by release tooling and smoke). */
export function officialInstallerUrl(repo, name) {
  if (repo !== REPO) throw new Error(`unexpected repository: ${repo}`);
  if (!isOfficialInstallerAsset(name)) {
    throw new Error(`not an official installer: ${name}`);
  }
  return `https://github.com/${repo}/releases/download/${INSTALLER_RELEASE_TAG}/${name}`;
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
