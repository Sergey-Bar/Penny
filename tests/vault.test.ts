import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let getDb: typeof import("@/server/db").getDb;
let vault: typeof import("@/server/vault/storage");
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let dataDir: string;
let ws = 1;

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-vault-"));
  process.env.PENNY_DATA_DIR = dataDir;
  getDb = (await import("@/server/db")).getDb;
  vault = await import("@/server/vault/storage");
  createWorkspace = (await import("@/server/db/queries/workspaces")).createWorkspace;
  ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

beforeEach(() => {
  getDb().prepare("DELETE FROM vault_documents").run();
  fs.rmSync(path.join(dataDir, "vault"), { recursive: true, force: true });
});

const pdf = (text: string) => Buffer.from(`%PDF-1.4\n${text}\n%%EOF`);

describe("encrypted document vault", () => {
  it("stores encrypted bytes and returns the original file", () => {
    const doc = vault.addVaultDocument(
      ws,
      { name: "lease.pdf", mime: "application/pdf", data: pdf("apartment 3") },
      "property",
    )!;
    expect(doc).toMatchObject({ name: "lease.pdf", category: "property", mime: "application/pdf" });
    expect(vault.listVaultDocuments(ws).map((d) => d.id)).toEqual([doc.id]);

    const raw = fs.readFileSync(path.join(dataDir, "vault", String(ws), `${doc.id}.enc`), "utf8");
    expect(raw).not.toContain("%PDF");
    expect(raw).not.toContain("apartment 3");
    expect(vault.readVaultFile(ws, doc.id)?.toString("utf8")).toBe(
      pdf("apartment 3").toString("utf8"),
    );
  });

  it("returns the same row for the same bytes and name instead of duplicating", () => {
    const a = vault.addVaultDocument(ws, {
      name: "id.pdf",
      mime: "application/pdf",
      data: pdf("identity"),
    })!;
    const b = vault.addVaultDocument(ws, {
      name: "id.pdf",
      mime: "application/pdf",
      data: pdf("identity"),
    })!;
    expect(b.id).toBe(a.id);
    expect(vault.listVaultDocuments(ws)).toHaveLength(1);
  });

  it("rejects unsupported types, empty files and unknown categories", () => {
    expect(
      vault.addVaultDocument(ws, {
        name: "evil.html",
        mime: "text/html",
        data: Buffer.from("<script>"),
      }),
    ).toBeNull();
    expect(
      vault.addVaultDocument(ws, {
        name: "empty.pdf",
        mime: "application/pdf",
        data: Buffer.alloc(0),
      }),
    ).toBeNull();
    expect(
      vault.addVaultDocument(
        ws,
        { name: "x.pdf", mime: "application/pdf", data: pdf("x") },
        "nope" as never,
      ),
    ).toBeNull();
  });

  it("keeps expiry, tags, owner and links for search and reminders", () => {
    const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    const doc = vault.addVaultDocument(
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
    )!;
    expect(doc).toMatchObject({
      expiresAt,
      tags: ["renewal", "2026"],
      owner: "Dana",
      linkedType: "policy",
      linkedId: 12,
    });
    expect(vault.expiringVaultDocuments(ws, 60).map((d) => d.id)).toEqual([doc.id]);
    expect(vault.expiringVaultDocuments(ws, 7)).toEqual([]);

    const again = vault.addVaultDocument(
      ws,
      { name: "policy.pdf", mime: "application/pdf", data: pdf("policy") },
      "insurance",
      { tags: ["updated"], owner: "Noa" },
    )!;
    expect(again.id).toBe(doc.id);
    expect(again).toMatchObject({ tags: ["updated"], owner: "Noa", expiresAt: null });

    const badExpiry = vault.addVaultDocument(
      ws,
      { name: "bad-expiry.pdf", mime: "application/pdf", data: pdf("bad-expiry") },
      "insurance",
      { expiresAt: "2026-02-30" },
    )!;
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

  it("soft-deletes the row and removes the encrypted file", () => {
    const doc = vault.addVaultDocument(ws, {
      name: "tax.pdf",
      mime: "application/pdf",
      data: pdf("tax"),
    })!;
    const file = path.join(dataDir, "vault", String(ws), `${doc.id}.enc`);
    expect(fs.existsSync(file)).toBe(true);
    expect(vault.deleteVaultDocument(ws, doc.id)).toBe(true);
    expect(fs.existsSync(file)).toBe(false);
    expect(vault.getVaultDocument(ws, doc.id)).toBeNull();
    expect(vault.readVaultFile(ws, doc.id)).toBeNull();
    expect(vault.deleteVaultDocument(ws, doc.id)).toBe(false);
  });

  it("does not expose one workspace's vault to another", () => {
    const second = createWorkspace("Second").id;
    const doc = vault.addVaultDocument(ws, {
      name: "private.pdf",
      mime: "application/pdf",
      data: pdf("private"),
    })!;
    expect(vault.listVaultDocuments(second)).toEqual([]);
    expect(vault.getVaultDocument(second, doc.id)).toBeNull();
    expect(vault.readVaultFile(second, doc.id)).toBeNull();
  });
});
