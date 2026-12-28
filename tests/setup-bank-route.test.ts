import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({
  db: null as unknown as Database.Database,
  scrape: vi.fn(async () => ({ success: true, accounts: [] })),
}));

vi.mock("@/server/db", () => ({ getDb: () => holder.db }));
vi.mock("@/server/scrapers/isolate", () => ({ scrapeBankIsolated: holder.scrape }));
vi.mock("@/server/sync/lock", () => ({ tryAcquireSync: () => () => undefined }));

import { runMigrations } from "@/server/db/migrate";
import {
  getBankCredentials,
  listBankCredentials,
  saveBankCredentials,
} from "@/server/db/queries/bank-credentials";

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  holder.scrape.mockClear();
});
afterEach(() => holder.db.close());

const request = (body: unknown) =>
  new Request("http://localhost/api/setup/bank", {
    method: "POST",
    headers: { "content-type": "application/json", "x-workspace-id": "1" },
    body: JSON.stringify(body),
  });

describe("bank setup uses the stored provider", () => {
  it("keeps both logins and rejects a duplicate label without overwriting either one", async () => {
    const { POST } = await import("@/app/api/setup/bank/route");
    const add = (label: string, username: string) =>
      POST(request({ provider: "cal", label, credentials: { username, password: "synthetic" } }));
    const first = await add("First", "fixture-a");
    const second = await add("Second", "fixture-b");
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const a = (await first.json()).credentialId;
    const b = (await second.json()).credentialId;
    expect(a).not.toBe(b);
    expect((await add("First", "fixture-c")).status).toBe(409);
    expect(listBankCredentials(1)).toHaveLength(2);
    expect(getBankCredentials(1, a)?.username).toBe("fixture-a");
    expect(getBankCredentials(1, b)?.username).toBe("fixture-b");
    expect(holder.scrape).not.toHaveBeenCalled();
  });

  it("rejects an unknown provider instead of passing it to a scraper", async () => {
    const { POST } = await import("@/app/api/setup/bank/route");
    expect((await POST(request({ provider: "not-a-bank", credentials: {} }))).status).toBe(400);
  });

  it("keeps the provider of an existing credential even when the client sends another one", async () => {
    const credentialId = saveBankCredentials(
      1,
      "hapoalim",
      { userCode: "u", password: "old" },
      { label: "Hapoalim" },
    );
    const { POST } = await import("@/app/api/setup/bank/route");
    const res = await POST(
      request({ provider: "wise", credentialId, credentials: { password: "new" } }),
    );
    // Wise would have required apiToken; Hapoalim only needs the password that is already stored.
    expect(res.status).toBe(200);
  });

  it("does not crash on a non-string credential field", async () => {
    const { POST } = await import("@/app/api/setup/bank/route");
    const res = await POST(
      request({ provider: "hapoalim", credentials: { userCode: 123, password: "x" } }),
    );
    expect(res.status).toBe(200);
  });

  it("rejects coerced boolean credential ids on save and test", async () => {
    const { POST: save } = await import("@/app/api/setup/bank/route");
    const { POST: test } = await import("@/app/api/setup/bank/test/route");
    expect(
      (
        await save(
          request({ provider: "hapoalim", credentialId: true, credentials: { password: "x" } }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await test(
          new Request("http://localhost/api/setup/bank/test", {
            method: "POST",
            headers: { "content-type": "application/json", "x-workspace-id": "1" },
            body: JSON.stringify({ provider: "hapoalim", credentialId: true }),
          }),
        )
      ).status,
    ).toBe(400);
  });

  it("tests with the stored provider rather than the client's", async () => {
    const credentialId = saveBankCredentials(
      1,
      "hapoalim",
      { userCode: "u", password: "old" },
      { label: "Hapoalim" },
    );
    const { POST } = await import("@/app/api/setup/bank/test/route");
    const res = await POST(
      new Request("http://localhost/api/setup/bank/test", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": "1" },
        body: JSON.stringify({ provider: "wise", credentialId }),
      }),
    );
    expect(res.status).toBe(200);
    expect(holder.scrape).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 1,
        provider: "hapoalim",
        credentials: expect.any(Object),
        startDate: expect.any(Date),
      }),
    );
  });
});
