// One definition of the thin installer assets. The release publishes one thin installer per
// platform/arch and the site and internal metrics count only these files as downloads:
//   Windows: Penny-<version>-installer-win32-x64.exe
//   Linux:   Penny-<version>-installer-linux-x64.tar.gz
//   macOS:   Penny-<version>-installer-darwin-arm64.tar.gz / darwin-x64.tar.gz
// macOS/Linux installers are tar.gz so the executable bit and permissions survive download.
// Components, update-manifest, checksums, SBOM, source archives and launcher internals are not
// installers and are never counted as installer downloads.
export const THIN_INSTALLER_NAME =
  /^Penny-(?:\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)-installer-(?:win32-x64\.exe|(?:linux-(?:x64|arm64)|darwin-(?:arm64|x64))\.tar\.gz)$/;

export function isThinInstallerAsset(name) {
  return typeof name === "string" && THIN_INSTALLER_NAME.test(name);
}

/** Canonical published file name for one platform/arch thin installer. */
export function thinInstallerFileName(version, platform, arch) {
  if (!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version)) {
    throw new Error(`invalid version: ${version}`);
  }
  const target = `${platform}-${arch}`;
  const allowed = new Set(["win32-x64", "linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64"]);
  if (!allowed.has(target)) throw new Error(`unsupported thin installer target: ${target}`);
  if (platform === "win32") return `Penny-${version}-installer-${target}.exe`;
  return `Penny-${version}-installer-${target}.tar.gz`;
}
