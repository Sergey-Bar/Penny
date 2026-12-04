import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-insurance-mime-"));
});

const ctx = (id: string | number) => ({ params: Promise.resolve({ docId: String(id) }) });

describe("insurance document download type", () => {
  it("serves an allowlisted PDF inline and an unknown mime as an attachment", async () => {
    const { getDb } = await import("@/server/db");
    const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
    const { upsertInsurancePolicy } = await import("@/server/db/queries/insurance");
    const { GET } = await import("@/app/api/insurance/documents/[docId]/route");

    const db = getDb();
    const ws = getWorkspaceIdFromRequest(new Request("http://127.0.0.1/"));
    const policyId = upsertInsurancePolicy(ws, {
      name: "Health",
      kind: "health",
      provider: null,
      monthlyPremium: 100,
    })!;

    const evilId = Number(
      db
        .prepare(
          "INSERT INTO insurance_documents (workspace_id, policy_id, file_name, original_name, mime, size) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(ws, policyId, "evil.html", "evil.html", "text/html", 27).lastInsertRowid,
    );
    const { dataDir } = await import("@/server/lib/data-dir");
    const folder = path.join(dataDir(), "policies", String(ws), String(policyId));
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "evil.html"), "<script>alert(1)</script>");

    const evil = await GET(new Request("http://127.0.0.1/"), ctx(evilId));
    expect(evil.headers.get("content-type")).toBe("application/octet-stream");
    expect(evil.headers.get("content-disposition")).toMatch(/^attachment;/);
  });
});
