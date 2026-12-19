import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

let db: ReturnType<typeof import("@/server/db/index").getDb>;
let backup: typeof import("@/server/db/backup");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-backup-prune-"));
  db = (await import("@/server/db/index")).getDb();
  backup = await import("@/server/db/backup");
});

const tick = () => new Promise((r) => setTimeout(r, 15));

describe("pre-migration backup pruning", () => {
  it("keeps the pre-restore copy through many migration copies and drops old keys with their copy", async () => {
    const restore = backup.backupBeforeMigration(db, "restore")!;
    fs.writeFileSync(`${restore}.dbkey`, "a".repeat(64));
    await tick();
    const oldest = backup.backupBeforeMigration(db, "migration")!;
    fs.writeFileSync(`${oldest}.key`, "b".repeat(64));
    fs.writeFileSync(`${oldest}.dbkey`, "c".repeat(64));
    for (let i = 0; i < 6; i++) {
      await tick();
      backup.backupBeforeMigration(db, "migration");
    }
    const names = fs.readdirSync(backup.backupDir());
    expect(names).toContain(path.basename(restore));
    expect(names).toContain(`${path.basename(restore)}.dbkey`);
    expect(names).not.toContain(path.basename(oldest));
    expect(names).not.toContain(`${path.basename(oldest)}.key`);
    expect(names).not.toContain(`${path.basename(oldest)}.dbkey`);
    expect(names.filter((n) => n.endsWith("-migration.db"))).toHaveLength(5);
  });
});
