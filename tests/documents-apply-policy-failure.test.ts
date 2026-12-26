import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-policy-failure-"));

let testDb: TestDatabase;
let apply: typeof import("@/server/documents/apply");
let db: typeof import("@penny/db");
let id = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_policy_failure");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  db = await import("@penny/db");
  apply = await import("@/server/documents/apply");
  const extraction = {
    kind: "insurance_policy",
    confidence: 0.9,
    evidence: [],
    fields: {},
    warnings: [],
    needsConsent: false,
    usedAI: false,
    manual: false,
    insurancePolicy: { name: "Life", kind: "not-a-real-kind", monthlyPremium: 80 },
  };
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO document_inbox
       (workspace_id, file_name, original_name, mime, size, sha256, kind, status, confidence, extraction_json)
     VALUES (1, 'policy.pdf', 'policy.pdf', 'application/pdf', 1, $1, 'insurance_policy',
             'needs_review', 0.9, $2::jsonb)
     RETURNING id::text AS id`,
    [randomUUID(), JSON.stringify(extraction)],
  );
  id = Number(row?.id);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("document apply policy failure", () => {
  it("reports a policy that could not be saved", async () => {
    await expect(apply.approveInbox(1, id)).rejects.toThrow("could not save the policy");
    expect((await db.getInboxDocumentDetail(testDb.owner, "1", id))?.status).toBe("needs_review");
  });
});
