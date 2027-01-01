// Release helpers for the Electron shell, with Node built-ins only.
// The launcher (launcher/) owns update checks, downloads, atomic swaps and rollbacks. The shell
// keeps pure version/checksum/signature helpers only; Settings reads update status from the
// launcher's loopback control endpoint, never from the GitHub API.
const crypto = require("node:crypto");

// SHA256SUMS.txt and update-manifest.json are signed in CI with a private key kept only in GitHub
// secrets (Ed25519). A release published without that key is never installed.
const UPDATE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAxlqDh/xduGeEfPRwYB/L+jp/Kn8Y+yFz5FK6XoBcesU=
-----END PUBLIC KEY-----`;

/** True when `listing` carries a valid signature (base64) by the release key. */
function signatureValid(listing, signatureB64, publicKey = UPDATE_PUBLIC_KEY) {
  try {
    return crypto.verify(
      null,
      Buffer.from(listing),
      publicKey,
      Buffer.from(String(signatureB64).trim(), "base64"),
    );
  } catch {
    return false;
  }
}

/** True when version a is newer than b ("1.10.0" > "1.9.3"); pre-release tags are never offered. */
function isNewer(a, b) {
  if (!/^\d+\.\d+\.\d+$/.test(a)) return false;
  const pa = a.split(".").map(Number);
  const pb = String(b).split(/[.-]/).slice(0, 3).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== (pb[i] || 0)) return pa[i] > (pb[i] || 0);
  return false;
}

/** The hex SHA-256 for `file` in a `sha256sum` listing ("<hash>  <name>" or "<hash> *<name>"), or null. */
function checksumFor(listing, file) {
  for (const line of String(listing).split(/\r?\n/)) {
    const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (m && m[2] === file) return m[1].toLowerCase();
  }
  return null;
}

/**
 * Stable manifest URLs for the latest release. The launcher verifies the signature, compares
 * versions and downloads only changed components; the shell never calls the GitHub API.
 */
function latestManifestUrls(repo) {
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(String(repo || ""))) return null;
  const base = `https://github.com/${repo}/releases/latest/download`;
  return {
    manifestUrl: `${base}/update-manifest.json`,
    manifestSignatureUrl: `${base}/update-manifest.json.sig`,
  };
}

module.exports = {
  UPDATE_PUBLIC_KEY,
  signatureValid,
  isNewer,
  checksumFor,
  latestManifestUrls,
};
