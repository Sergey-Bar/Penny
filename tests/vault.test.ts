import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let vault: typeof import("@/server/vault/storage");
let testDb: TestDatabase;
let dataDir: string;
const ws = 1;
const second = 2;

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-vault-"));
  process.env.PENNY_DATA_DIR = dataDir;
  testDb = await createTestDatabase("penny_vault");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home'), (2, 'Second', 'second')",
  );
  vault = await import("@/server/vault/storage");
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM vault_documents");
  fs.rmSync(path.join(dataDir, "vault"), { recursive: true, force: true });
});

const pdf = (text: string) => Buffer.from(`%PDF-1.4\n${text}\n%%EOF`);

describe("encrypted document vault", () => {
  it("stores encrypted bytes and returns the original file", async () => {
    const doc = (await vault.addVaultDocument(
      ws,
      { name: "lease.pdf", mime: "application/pdf", data: pdf("apartment 3") },
      "property",
    ))!;
    expect(doc).toMatchObject({ name: "lease.pdf", category: "property", mime: "application/pdf" });
    expect((await vault.listVaultDocuments(ws)).map((d) => d.id)).toEqual([doc.id]);

    const raw = fs.readFileSync(path.join(dataDir, "vault", String(ws), `${doc.id}.enc`), "utf8");
    expect(raw).not.toContain("%PDF");
    expect(raw).not.toContain("apartment 3");
    expect((await vault.readVaultFile(ws, doc.id))?.toString("utf8")).toBe(
      pdf("apartment 3").toString("utf8"),
    );
  });

  it("returns the same row for the same bytes and name instead of duplicating", async () => {
    const a = (await vault.addVaultDocument(ws, {
      name: "id.pdf",
      mime: "application/pdf",
      data: pdf("identity"),
    }))!;
    const b = (await vault.addVaultDocument(ws, {
      name: "id.pdf",
      mime: "application/pdf",
      data: pdf("identity"),
    }))!;
    expect(b.id).toBe(a.id);
    expect(await vault.listVaultDocuments(ws)).toHaveLength(1);
  });

  it("rejects unsupported types, empty files and unknown categories", async () => {
    expect(
      await vault.addVaultDocument(ws, {
        name: "evil.html",
        mime: "text/html",
        data: Buffer.from("<script>"),
      }),
    ).toBeNull();
    expect(
      await vault.addVaultDocument(ws, {
        name: "empty.pdf",
        mime: "application/pdf",
        data: Buffer.alloc(0),
      }),
    ).toBeNull();
    expect(
      await vault.addVaultDocument(
        ws,
        { name: "x.pdf", mime: "application/pdf", data: pdf("x") },
        "nope" as never,
      ),
    ).toBeNull();
  });

  it("keeps expiry, tags, owner and links for search and reminders", async () => {
    const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    const doc = (await vault.addVaultDocument(
      ws,
      { name: "policy.pdf", mime: "application/pdf", data: pdf("policy") },
      "insurance",
      {
        expiresAt,
        tags: ["renewal", "2026"],
        owner: "Dana",
        linkedType: "policy",
        linkedId: 12,
      },
    ))!;
    expect(doc).toMatchObject({
      expiresAt,
      tags: ["renewal", "2026"],
      owner: "Dana",
      linkedType: "policy",
      linkedId: 12,
    });
    expect((await vault.expiringVaultDocuments(ws, 60)).map((d) => d.id)).toEqual([doc.id]);
    expect(await vault.expiringVaultDocuments(ws, 7)).toEqual([]);

    const again = (await vault.addVaultDocument(
      ws,
      { name: "policy.pdf", mime: "application/pdf", data: pdf("policy") },
      "insurance",
      { tags: ["updated"], owner: "Noa" },
    ))!;
    expect(again.id).toBe(doc.id);
    expect(again).toMatchObject({ tags: ["updated"], owner: "Noa", expiresAt: null });

    const badExpiry = (await vault.addVaultDocument(
      ws,
      { name: "bad-expiry.pdf", mime: "application/pdf", data: pdf("bad-expiry") },
      "insurance",
      { expiresAt: "2026-02-30" },
    ))!;
    expect(badExpiry.expiresAt).toBeNull();
  });

  it("rejects non-decimal linked ids in the vault upload route", async () => {
    const { POST } = await import("@/app/api/vault/route");
    const upload = (linkedId: string) => {
      const form = new FormData();
      form.set(
        "file",
        new File([pdf(`link-${linkedId}`)], `link-${linkedId}.pdf`, { type: "application/pdf" }),
      );
      form.set("linkedType", "policy");
      form.set("linkedId", linkedId);
      return POST(new Request("http://127.0.0.1/api/vault", { method: "POST", body: form }));
    };
    for (const id of ["0x7", "1e2", "07", "0", "-1", "1.5", " 7"])
      expect((await upload(id)).status, id).toBe(400);
    const ok = await upload("7");
    expect(ok.status).toBe(201);
    expect(await ok.json()).toMatchObject({ linkedType: "policy", linkedId: 7 });
  });

  it("soft-deletes the row and removes the encrypted file", async () => {
    const doc = (await vault.addVaultDocument(ws, {
      name: "tax.pdf",
      mime: "application/pdf",
      data: pdf("tax"),
    }))!;
    const file = path.join(dataDir, "vault", String(ws), `${doc.id}.enc`);
    expect(fs.existsSync(file)).toBe(true);
    expect(await vault.deleteVaultDocument(ws, doc.id)).toBe(true);
    expect(fs.existsSync(file)).toBe(false);
    expect(await vault.getVaultDocument(ws, doc.id)).toBeNull();
    expect(await vault.readVaultFile(ws, doc.id)).toBeNull();
    expect(await vault.deleteVaultDocument(ws, doc.id)).toBe(false);
  });

  it("does not expose one workspace's vault to another", async () => {
    const doc = (await vault.addVaultDocument(ws, {
      name: "private.pdf",
      mime: "application/pdf",
      data: pdf("private"),
    }))!;
    expect(await vault.listVaultDocuments(second)).toEqual([]);
    expect(await vault.getVaultDocument(second, doc.id)).toBeNull();
    expect(await vault.readVaultFile(second, doc.id)).toBeNull();
  });
});
