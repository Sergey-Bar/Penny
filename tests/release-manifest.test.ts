import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertSafeFileName,
  buildManifest,
  expectedComponentFile,
  releaseDownloadUrl,
  resolveSafeExtractPath,
  signManifest,
  signatureValid,
  validateManifest,
  verifyManifestAssets,
  verifySignedManifest,
} from "../scripts/release/manifest.mjs";

const tempDirs: string[] = [];
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-manifest-"));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function makeAssets(version = "4.1.0") {
  const dir = tempDir();
  const files: { id: string; platform: string; content: string }[] = [];
  for (const platform of ["win32-x64", "linux-x64"]) {
    for (const id of ["runtime", "desktop", "server", "postgres", "launcher"]) {
      files.push({ id, platform, content: `${id}-${platform}` });
    }
  }
  for (const file of files) {
    fs.writeFileSync(
      path.join(dir, expectedComponentFile({ version, id: file.id, platform: file.platform })),
      file.content,
    );
  }
  return dir;
}

describe("release update manifest", () => {
  it("builds a deterministic manifest with component files, sizes and hashes only", () => {
    const dir = makeAssets();
    const manifest = buildManifest({
      dir,
      version: "4.1.0",
      publishedAt: "2026-12-22T10:00:00.000Z",
      componentVersions: { runtime: "45.4.1", postgres: "17.2", launcher: "1.0.0" },
    });
    expect(manifest).toMatchObject({
      schema: 1,
      version: "4.1.0",
      tag: "v4.1.0",
    });
    expect(manifest.dbSchema.max).toBeGreaterThanOrEqual(46);
    expect(manifest.components).toHaveLength(10);
    const runtime = manifest.components.find(
      (c: { id: string; platform: string }) => c.id === "runtime" && c.platform === "win32-x64",
    );
    expect(runtime).toMatchObject({
      platform: "win32-x64",
      version: "45.4.1",
      file: "Penny-4.1.0-runtime-win32-x64.tar.zst",
      size: 17,
    });
    expect(runtime.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(
      manifest.components.find(
        (c: { id: string; platform: string }) => c.id === "server" && c.platform === "linux-x64",
      ),
    ).toMatchObject({
      file: "Penny-4.1.0-server-linux-x64.tar.zst",
    });
    expect(JSON.stringify(manifest)).not.toMatch(/https?:\/\//);
  });

  it("signs with Ed25519 and verifies signature before trusting any field", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
    const dir = makeAssets();
    const manifest = buildManifest({
      dir,
      version: "4.1.0",
      componentVersions: { runtime: "45.4.1", postgres: "17.2" },
    });
    const text = JSON.stringify(manifest);
    const sig = signManifest(text, privateKey.export({ type: "pkcs8", format: "pem" }));
    expect(signatureValid(text, sig, publicKey)).toBe(true);
    expect(verifySignedManifest(text, sig, publicKey).version).toBe("4.1.0");

    const tampered = text.replace("45.4.1", "99.0.0");
    expect(() => verifySignedManifest(tampered, sig, publicKey)).toThrow(/signature/i);
    expect(() => verifySignedManifest(text, `${sig.slice(0, -4)}AAAA`, publicKey)).toThrow(
      /signature/i,
    );
  });

  it("rejects URLs, unknown keys, duplicate components and bad names", () => {
    const dir = makeAssets();
    const manifest = buildManifest({
      dir,
      version: "4.1.0",
      componentVersions: { runtime: "45.4.1", postgres: "17.2" },
    });
    expect(() => validateManifest({ ...manifest, url: "https://evil.example/x" })).toThrow(
      /unknown manifest field/,
    );
    expect(() =>
      validateManifest({
        ...manifest,
        components: [{ ...manifest.components[0], file: "https://evil.example/a.tar.zst" }],
      }),
    ).toThrow(/URL|unsafe component file name/);
    expect(() =>
      validateManifest({
        ...manifest,
        components: [{ ...manifest.components[0], file: "../a.tar.zst" }],
      }),
    ).toThrow(/unsafe component file name/);
    expect(() =>
      validateManifest({
        ...manifest,
        components: [...manifest.components, manifest.components[0]],
      }),
    ).toThrow(/duplicate component/);
    expect(() =>
      validateManifest({ ...manifest, components: [{ ...manifest.components[0], sha256: "zz" }] }),
    ).toThrow(/sha256/);
    expect(() =>
      validateManifest({ ...manifest, components: [{ ...manifest.components[0], size: -1 }] }),
    ).toThrow(/size/);
    expect(() => validateManifest({ ...manifest, tag: "v9.9.9" })).toThrow(/tag/);
    expect(() => validateManifest({ ...manifest, dbSchema: { max: -1 } })).toThrow(/dbSchema/);
    expect(() => validateManifest({ ...manifest, dbSchema: { max: 0 } })).toThrow(/dbSchema/);
    expect(() =>
      validateManifest({
        ...manifest,
        components: manifest.components.filter(
          (c: { id: string; platform: string }) =>
            !(c.id === "desktop" && c.platform === "linux-x64"),
        ),
      }),
    ).toThrow(/incomplete component set/);
  });

  it("rejects a wrong platform extension and unsafe file names", () => {
    expect(() => assertSafeFileName("Penny Setup 4.1.0.exe")).toThrow();
    expect(() => assertSafeFileName("Penny-4.1.0-server-win32-x64.tar.zst")).not.toThrow();
    expect(() => assertSafeFileName("https://github.com/x/y.tar.zst")).toThrow();
    expect(() => assertSafeFileName("../x.tar.zst")).toThrow();
    expect(() => assertSafeFileName("C:\\x.tar.zst")).toThrow();
    expect(expectedComponentFile({ version: "4.1.0", id: "desktop", platform: "win32-x64" })).toBe(
      "Penny-4.1.0-desktop-win32-x64.tar.zst",
    );
    expect(expectedComponentFile({ version: "4.1.0", id: "launcher", platform: "linux-x64" })).toBe(
      "Penny-4.1.0-launcher-linux-x64.tar.zst",
    );
    expect(() =>
      expectedComponentFile({ version: "4.1.0", id: "desktop", platform: "darwin-arm64" }),
    ).toThrow();
    expect(() =>
      expectedComponentFile({ version: "4.1.0", id: "other", platform: "win32-x64" }),
    ).toThrow();
  });

  it("builds the download URL from tag and validates the file name", () => {
    expect(releaseDownloadUrl("v4.1.0", "Penny-4.1.0-server-win32-x64.tar.zst")).toBe(
      "https://github.com/Sergey-Bar/Penny/releases/download/v4.1.0/Penny-4.1.0-server-win32-x64.tar.zst",
    );
    expect(() =>
      releaseDownloadUrl("v4.1.0/../../x", "Penny-4.1.0-server-win32-x64.tar.zst"),
    ).toThrow();
    expect(() => releaseDownloadUrl("v4.1.0", "../evil.tar.zst")).toThrow();
  });

  it("verifies size and checksum of every asset and rejects missing or changed files", () => {
    const dir = makeAssets();
    const manifest = buildManifest({
      dir,
      version: "4.1.0",
      componentVersions: { runtime: "45.4.1", postgres: "17.2" },
    });
    expect(verifyManifestAssets(manifest, dir)).toBe(true);
    fs.writeFileSync(path.join(dir, "Penny-4.1.0-server-win32-x64.tar.zst"), "changed");
    expect(() => verifyManifestAssets(manifest, dir)).toThrow(/size mismatch/);
    fs.rmSync(path.join(dir, "Penny-4.1.0-desktop-win32-x64.tar.zst"));
    expect(() => verifyManifestAssets(manifest, dir)).toThrow(/missing component file/);
  });

  it("refuses archive path traversal and escaping symlinks", () => {
    const dest = tempDir();
    expect(resolveSafeExtractPath(dest, "app/server.js")).toBe(path.join(dest, "app", "server.js"));
    expect(() => resolveSafeExtractPath(dest, "../outside")).toThrow(/unsafe archive path/);
    expect(() => resolveSafeExtractPath(dest, "a/../../outside")).toThrow(/unsafe archive path/);
    expect(() => resolveSafeExtractPath(dest, "/etc/passwd")).toThrow(/unsafe archive path/);
    expect(() => resolveSafeExtractPath(dest, "C:\\Windows\\evil")).toThrow(/unsafe archive path/);
    expect(() => resolveSafeExtractPath(dest, "a\\..\\..\\x")).toThrow(/unsafe archive path/);
    expect(resolveSafeExtractPath(dest, "app/link", true, "../server.js")).toBe(
      path.join(dest, "app", "link"),
    );
    expect(() => resolveSafeExtractPath(dest, "app/link", true, "../../etc/passwd")).toThrow(
      /symlink escapes/,
    );
    expect(() => resolveSafeExtractPath(dest, "app/link", true, "/etc/passwd")).toThrow(
      /symlink escapes/,
    );
  });
});
