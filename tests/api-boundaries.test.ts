import { describe, it, expect, beforeAll, afterAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";

// Boundary bodies every mutating route must answer with 4xx (never 5xx): empty, broken JSON, JSON null, wrong shapes.
const BAD_BODIES: (string | undefined)[] = [
  undefined,
  "not json",
  "null",
  "[]",
  "{}",
  '"x"',
  JSON.stringify({ categoryId: "abc", amount: "x" }),
];
const BAD_IDS = ["0", "-1", "999999", "abc", "1.5"];

type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
const req = (method: string, body?: string) =>
  new Request("http://127.0.0.1/api/x", {
    method,
    headers: { "content-type": "application/json" },
    body,
  });

let testDb: import("./v3/helpers/postgres").TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bounds-"));
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_api_bounds");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("./v3/helpers/postgres");
  await stopSharedPostgres();
});

async function expect4xx(name: string, h: Handler, method: string, id = "1") {
  for (const body of BAD_BODIES) {
    const res = await h(req(method, body), { params: Promise.resolve({ id }) });
    expect(res.status, `${method} ${name} id=${id} body=${body}`).toBeGreaterThanOrEqual(400);
    expect(res.status, `${method} ${name} id=${id} body=${body}`).toBeLessThan(500);
  }
}

describe("API boundaries: invalid bodies give 4xx, not 500", () => {
  it("budgets PUT", async () => {
    const m = await import("@/app/api/budgets/route");
    await expect4xx("budgets", m.PUT as Handler, "PUT");
  });
  it("budgets PUT rejects non-numeric, negative and infinite amounts", async () => {
    const { PUT } = await import("@/app/api/budgets/route");
    for (const raw of ['"x"', "-1", "1e400", "true"]) {
      const res = await PUT(req("PUT", `{"categoryId":1,"amount":${raw}}`));
      expect(res.status).toBe(400);
    }
  });
  it("legacy rule, merchant and vault routes reject non-decimal ids", async () => {
    const rules = await import("@/app/api/rules/[id]/route");
    const merchants = await import("@/app/api/excluded-merchants/[id]/route");
    const vault = await import("@/app/api/vault/[id]/route");
    for (const id of ["0x1", "1e1", "01", "0", "-1", "1.5"]) {
      const params = { params: Promise.resolve({ id }) };
      expect((await rules.DELETE(req("DELETE"), params)).status).toBe(400);
      expect((await merchants.DELETE(req("DELETE"), params)).status).toBe(400);
      expect((await vault.GET(req("GET"), params)).status).toBe(400);
      expect((await vault.DELETE(req("DELETE"), params)).status).toBe(400);
    }
  });

  it("more legacy resource routes reject non-decimal ids", async () => {
    const care = await import("@/app/api/household/care-costs/[id]/route");
    const planned = await import("@/app/api/planned/[id]/route");
    const shares = await import("@/app/api/shares/[id]/route");
    const excluded = await import("@/app/api/transactions/[id]/exclude/route");
    for (const id of ["0x1", "1e1", "01", "0", "-1", "1.5"]) {
      const params = { params: Promise.resolve({ id }) };
      expect((await care.DELETE(req("DELETE"), params)).status).toBe(400);
      expect(
        (await planned.PATCH(req("PATCH", JSON.stringify({ status: "paid" })), params)).status,
      ).toBe(400);
      expect(
        (await shares.PATCH(req("PATCH", JSON.stringify({ settled: true })), params)).status,
      ).toBe(400);
      expect(
        (await excluded.POST(req("POST", JSON.stringify({ excluded: true })), params)).status,
      ).toBe(400);
    }
  });

  it("query-string and pip routes reject non-decimal ids", async () => {
    const calendar = await import("@/app/api/calendar/route");
    const tokens = await import("@/app/api/device-tokens/route");
    const sheet = await import("@/app/api/import/sheet/route");
    const manual = await import("@/app/api/transactions/manual/route");
    const payback = await import("@/app/api/transactions/[id]/payback/route");
    const managedReport = await import("@/app/api/managed/[id]/report/route");
    for (const id of ["0x1", "1e1", "01", "0", "-1", "1.5", " 1", "1 "]) {
      const q = encodeURIComponent(id);
      expect(
        (
          await calendar.DELETE(
            new Request(`http://127.0.0.1/api/calendar?id=${q}`, { method: "DELETE" }),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await tokens.DELETE(
            new Request(`http://127.0.0.1/api/device-tokens?id=${q}`, { method: "DELETE" }),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await sheet.DELETE(
            new Request(`http://127.0.0.1/api/import/sheet?import=${q}`, { method: "DELETE" }),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await manual.DELETE(
            new Request(`http://127.0.0.1/api/transactions/manual?id=${q}`, {
              method: "DELETE",
            }),
          )
        ).status,
      ).toBe(400);
      const params = { params: Promise.resolve({ id }) };
      expect((await payback.GET(req("GET"), params)).status).toBe(400);
      expect((await managedReport.GET(req("GET"), params)).status).toBe(400);
    }
  });

  it("uses strict decimal query values for reconcile day windows", async () => {
    const { GET } = await import("@/app/api/transactions/reconcile/route");
    for (const days of ["0x10", "1e1"])
      expect(
        (
          await (
            await GET(new Request(`http://127.0.0.1/api/transactions/reconcile?days=${days}`))
          ).json()
        ).days,
      ).toBe(14);
  });

  it("rejects non-decimal numeric query parameters", async () => {
    const overview = await import("@/app/api/overview/route");
    for (const offset of ["0x10", "1e1", "1.5", "-1", ""]) {
      expect(
        (
          await overview.GET(
            new Request(
              `http://127.0.0.1/api/overview?period=month&offset=${encodeURIComponent(offset)}`,
            ),
          )
        ).status,
      ).toBe(400);
    }
  });

  it("recurring manual and trash routes reject invalid ids", async () => {
    const recurring = await import("@/app/api/recurring/manual/[id]/route");
    const trash = await import("@/app/api/trash/route");
    for (const id of ["0x1", "1e1", "01", "0", "-1", "1.5"]) {
      const params = { params: Promise.resolve({ id }) };
      expect((await recurring.GET(req("GET"), params)).status).toBe(400);
      expect((await recurring.DELETE(req("DELETE"), params)).status).toBe(400);
    }
    for (const id of [0, -1, 1.5, "1", null])
      expect(
        (await trash.POST(req("POST", JSON.stringify({ action: "restore", id })))).status,
      ).toBe(400);
  });

  it("categories POST and PATCH", async () => {
    const c = await import("@/app/api/categories/route");
    await expect4xx("categories", c.POST as Handler, "POST");
    const ci = await import("@/app/api/categories/[id]/route");
    for (const id of BAD_IDS) await expect4xx("categories/[id]", ci.PATCH as Handler, "PATCH", id);
    for (const id of ["0x1", "1e1", "01", "1.5", "0", "-1"]) {
      const res = await ci.DELETE(req("DELETE"), { params: Promise.resolve({ id }) });
      expect(res.status).toBe(400);
      const patch = await ci.PATCH(req("PATCH", JSON.stringify({ name: "X" })), {
        params: Promise.resolve({ id }),
      });
      expect(patch.status).toBe(400);
    }
    for (const parentId of [-1, 0, 1.5, 1e20]) {
      const res = await ci.PATCH(req("PATCH", JSON.stringify({ parentId })), {
        params: Promise.resolve({ id: "1" }),
      });
      expect(res.status).toBe(400);
    }
  });
  it("transactions/manual POST, PATCH and DELETE", async () => {
    const m = await import("@/app/api/transactions/manual/route");
    await expect4xx("transactions/manual", m.POST as unknown as Handler, "POST");
    for (const id of BAD_IDS) {
      const url = `http://127.0.0.1/api/transactions/manual?id=${id}`;
      for (const body of BAD_BODIES) {
        const res = await m.PATCH(
          new Request(url, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body,
          }),
        );
        expect(res.status, `PATCH id=${id} body=${body}`).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThan(500);
      }
      const del = await m.DELETE(new Request(url, { method: "DELETE" }));
      expect(del.status, `DELETE id=${id}`).toBeGreaterThanOrEqual(400);
      expect(del.status).toBeLessThan(500);
    }
  });
  it("categorize/apply POST", async () => {
    const m = await import("@/app/api/categorize/apply/route");
    await expect4xx("categorize/apply", m.POST as Handler, "POST");
    for (const body of [
      {
        assignments: [{ transactionId: 1, categoryName: "Food", isNew: true }],
        approvedNewCategoryNames: "Food",
      },
      {
        assignments: [{ transactionId: 1, categoryName: 5, isNew: true }],
        approvedNewCategoryNames: [],
      },
      {
        assignments: [{ transactionId: "x", categoryName: "Food", isNew: false }],
        approvedNewCategoryNames: [],
      },
      {
        assignments: [{ transactionId: 1, categoryName: "Food", isNew: false }],
        approvedNewCategoryNames: [],
        rejectionFallbacks: "x",
      },
    ]) {
      const response = await m.POST(req("POST", JSON.stringify(body)));
      expect(response.status).toBe(400);
    }
    const proto = await m.POST(
      req(
        "POST",
        JSON.stringify({
          assignments: [{ transactionId: 1, categoryName: "__proto__", isNew: true }],
          approvedNewCategoryNames: [],
          rejectionFallbacks: {},
        }),
      ),
    );
    expect(proto.status).toBe(200);
    expect(await proto.json()).toMatchObject({ appliedCount: 0, skippedCount: 1 });
  });
  it("import POST", async () => {
    const m = await import("@/app/api/import/route");
    await expect4xx("import", m.POST as Handler, "POST");
  });
  it("settings PUT", async () => {
    const m = await import("@/app/api/settings/route");
    for (const body of [undefined, "not json", "null", "[]"]) {
      const res = await (m.PUT as Handler)(req("PUT", body), {
        params: Promise.resolve({ id: "" }),
      });
      expect(res.status, String(body)).toBe(400);
    }
  });
  it("setup/ai POST rejects unknown providers", async () => {
    const m = await import("@/app/api/setup/ai/route");
    await expect4xx("setup/ai", m.POST as Handler, "POST");
  });
  it("transactions cash/owners/exclude/[id]", async () => {
    await expect4xx(
      "transactions/cash",
      (await import("@/app/api/transactions/cash/route")).POST as Handler,
      "POST",
    );
    await expect4xx(
      "transactions/owners",
      (await import("@/app/api/transactions/owners/route")).PUT as Handler,
      "PUT",
    );
    const ex = (await import("@/app/api/transactions/[id]/exclude/route")).POST as Handler;
    const tx = await import("@/app/api/transactions/[id]/route");
    for (const id of BAD_IDS) {
      await expect4xx("transactions/[id]/exclude", ex, "POST", id);
      await expect4xx("transactions/[id]", tx.PUT as Handler, "PUT", id);
      await expect4xx("transactions/[id]", tx.PATCH as Handler, "PATCH", id);
    }
  });
});

describe("API boundaries: text, ids and profiles", () => {
  const json = (method: string, body: unknown, headers: Record<string, string> = {}) =>
    new Request("http://127.0.0.1/api/x", {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });

  it("category names: 40 chars ok, 41 rejected, duplicate 409, markup stored as plain text", async () => {
    const { POST } = await import("@/app/api/categories/route");
    const { DELETE } = await import("@/app/api/categories/[id]/route");
    const ok = await POST(json("POST", { name: "א".repeat(40), kind: "expense" }));
    expect(ok.status).toBeLessThan(300);
    const created = (await ok.json()) as { id: number };
    expect((await POST(json("POST", { name: "א".repeat(41), kind: "expense" }))).status).toBe(400);
    expect((await POST(json("POST", { name: "א".repeat(40), kind: "expense" }))).status).toBe(409);
    const xss = await POST(json("POST", { name: "<img src=x onerror=alert(1)>", kind: "expense" }));
    expect(xss.status).toBeLessThan(300);
    const x = (await xss.json()) as { id: number; name: string };
    expect(x.name).toBe("<img src=x onerror=alert(1)>");
    for (const c of [created, x])
      await DELETE(new Request("http://127.0.0.1/api/x", { method: "DELETE" }), {
        params: Promise.resolve({ id: String(c.id) }),
      });
  });

  it("profiles: invalid ids 404, the last profile cannot be deleted, a bad x-profile-id never 500s", async () => {
    const p = await import("@/app/api/profiles/[id]/route");
    for (const id of BAD_IDS) {
      const res = await p.DELETE(new Request("http://127.0.0.1/api/x", { method: "DELETE" }), {
        params: Promise.resolve({ id }),
      });
      expect(res.status, id).toBeGreaterThanOrEqual(400);
      expect(res.status, id).toBeLessThan(500);
    }
    const list = (await (await (await import("@/app/api/profiles/route")).GET()).json()) as {
      id: number;
    }[];
    if (list.length === 1) {
      const res = await p.DELETE(new Request("http://127.0.0.1/api/x", { method: "DELETE" }), {
        params: Promise.resolve({ id: String(list[0].id) }),
      });
      expect(res.status).toBe(409);
    }
    const s = await import("@/app/api/settings/route");
    for (const h of ["abc", "-1", "0", "999999", "1e400"]) {
      const res = await s.GET(
        new Request("http://127.0.0.1/api/settings", { headers: { "x-profile-id": h } }),
      );
      expect(res.status, h).toBeLessThan(500);
    }
  });
});

describe("delete-all transactions requires explicit confirmation", () => {
  it("refuses without the confirm token and accepts with it", async () => {
    const { DELETE } = await import("@/app/api/data/transactions/route");
    for (const body of [undefined, "{}", '{"confirm":"yes"}', "null"]) {
      expect((await DELETE(req("DELETE", body))).status).toBe(400);
    }
    const ok = await DELETE(req("DELETE", JSON.stringify({ confirm: "delete-all-transactions" })));
    expect(ok.status).toBe(200);
  });
});
