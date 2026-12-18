import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readBackup } from "@/lib/portable-backup-format";
import {
  DRILL_PASSPHRASE,
  buildFixture,
  createDrillBackup,
  restoreDrillBackup,
} from "../scripts/restore-drill.mjs";

describe("restore drill", () => {
  it(
    "writes the real PENNYBK2 format and restores the database, key and files",
    { timeout: 180_000 },
    () => {
      const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-drill-test-"));
      try {
        const fixture = buildFixture(work);
        const file = path.join(work, "drill.pennybak");
        createDrillBackup(fixture.dataDir, file);

        const bytes = fs.readFileSync(file);
        expect(bytes.subarray(0, 8).toString("utf8")).toBe("PENNYBK2");
        expect(readBackup(bytes, DRILL_PASSPHRASE).files).toHaveProperty("policies/drill.txt");

        const restored = restoreDrillBackup(file, path.join(work, "restored"));
        expect(restored.transactions).toBe(1000);
        expect(restored.migrations).toBeGreaterThan(0);
        expect(fs.readFileSync(path.join(restored.dataDir, ".encryption-key"), "utf8").trim()).toBe(
          fixture.key.toString("hex"),
        );
        expect(fs.readFileSync(path.join(restored.dataDir, "policies", "drill.txt"), "utf8")).toBe(
          "restore drill policy document",
        );
      } finally {
        fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
      }
    },
  );

  // The backup write is disk-bound and slower on the Windows CI runner; 120s was not enough (it reached 141s).
  it("refuses a corrupted portable file instead of restoring it", { timeout: 300_000 }, () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-drill-bad-"));
    try {
      const fixture = buildFixture(work);
      const file = path.join(work, "drill.pennybak");
      createDrillBackup(fixture.dataDir, file);
      const bytes = fs.readFileSync(file);
      bytes[bytes.length - 1] ^= 0xff;
      expect(() => readBackup(bytes, DRILL_PASSPHRASE)).toThrow("badPassphrase");
    } finally {
      fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
    }
  });
});
