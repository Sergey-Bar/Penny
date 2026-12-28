import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fsp from "node:fs/promises";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let parseImportBytes: typeof import("@/server/lib/import/parse").parseImportBytes;
let parseImportFile: typeof import("@/server/lib/import/parse").parseImportFile;
let getParsePage: typeof import("@/server/lib/import/parse").getParsePage;
let createImportAccount: typeof import("@penny/db").createImportAccount;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-parse-branch-"));
  pg = await createTestDatabase("penny_parse_branch");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Parse', 'parse') ON CONFLICT DO NOTHING",
  );
  await import("@/server/db/index");
  ({ parseImportBytes, parseImportFile, getParsePage } = await import("@/server/lib/import/parse"));
  ({ createImportAccount } = await import("@penny/db"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const encode = (text: string) => new TextEncoder().encode(text);
const parse = (
  text: string,
  options: Parameters<typeof parseImportBytes>[2] = {},
  name = "statement.csv",
) => parseImportBytes(1, { bytes: encode(text), name }, options);

const errorOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as { status?: number; code?: string; message?: string };
  }
  throw new Error("expected the call to reject");
};

describe("parseImportBytes mapping and warnings", () => {
  it("merges a caller mapping over the detected one", async () => {
    const result = await parse(
      "Date,Description,Amount,Memo,Currency\n2024-01-01,Shop,10,note,USD",
      {
        mapping: { amount: null, description: 1 },
      },
    );
    expect(result.mapping).toMatchObject({
      date: 0,
      description: 1,
      amount: null,
      memo: 3,
      originalCurrency: 4,
    });
    expect(result.warnings.map((w) => w.code)).toContain("headerNotFound");
    const sanitized = await parse("Date,Description,Amount\n2024-01-01,Shop,10", {
      headerRow: -1,
      mapping: { amount: "bad" as never, description: -2 as never },
      dateOrder: "bad" as never,
      signConvention: "bad" as never,
    });
    expect(sanitized.header.row).toBe(0);
    expect(sanitized.mapping).toMatchObject({ date: 0, description: 1, amount: 2 });
    expect(sanitized.dateOrder).toBe("ymd");
    expect(sanitized.signConvention).not.toBe("bad");
    const badAccount = await errorOf(
      parse("Date,Description,Amount\n2024-01-01,Shop,10", { accountId: true as never }),
    );
    expect(badAccount).toMatchObject({ status: 400, code: "accountMissing" });
  });

  it("rejects an upload above the byte cap before reading it", async () => {
    const error = await errorOf(
      parseImportBytes(1, {
        bytes: new Uint8Array(25 * 1024 * 1024 + 1),
        name: "huge.csv",
      }),
    );
    expect(error.status).toBe(413);
    expect(error.code).toBe("tooLarge");
  });

  it("rejects an unknown sheet name", async () => {
    const error = await errorOf(
      parse("Date,Description,Amount\n2024-01-01,Shop,10", {
        sheetName: "Nope",
      }),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("unsupportedFormat");
  });

  it("falls back to row zero when no header is found", async () => {
    const result = await parse("not a header\n1,2,3");
    expect(result.header.row).toBe(0);
    expect(result.warnings.map((w) => w.code)).toContain("headerNotFound");
  });

  it("honours an explicit header row and an out-of-range header", async () => {
    const explicit = await parse("junk\nDate,Description,Amount\n2024-01-01,Shop,-10", {
      headerRow: 1,
    });
    expect(explicit.header.row).toBe(1);
    expect(explicit.rows.total).toBe(1);

    const missing = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      headerRow: 99,
    });
    expect(missing.header.row).toBe(99);
    expect(missing.header.cells).toEqual([]);
  });

  it("handles a missing date mapping and a short date cell", async () => {
    const noDate = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      mapping: { date: null, description: 1, amount: 2 },
      dateOrder: "dmy",
    });
    expect(noDate.mapping.date).toBeNull();

    const short = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      mapping: { date: 5 },
    });
    expect(short.rows.total).toBe(1);
  });

  it("handles missing amount and description mappings and short cells", async () => {
    const noAmount = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      mapping: { date: 0, description: 1, amount: null, debit: null, credit: null },
    });
    expect(noAmount.mapping.amount).toBeNull();

    const shortAmount = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      mapping: { amount: 5 },
    });
    expect(shortAmount.mapping.amount).toBe(5);

    const noDescription = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      mapping: { date: 0, description: null, amount: 2 },
    });
    expect(noDescription.mapping.description).toBeNull();

    const shortDescription = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      mapping: { description: 5 },
    });
    expect(shortDescription.mapping.description).toBe(5);
  });

  it("reads a kind column, including a short kind cell", async () => {
    const typed = await parse(
      "Date,Description,Amount,Type\n2024-01-01,Shop,-10,expense\n2024-01-02,Refund,10,refund",
    );
    expect(typed.mapping.kind).toBe(3);
    expect(typed.rows.total).toBe(2);

    const short = await parse("Date,Description,Amount,Type\n2024-01-01,Shop,-10", {
      mapping: { kind: 3 },
    });
    expect(short.rows.total).toBe(1);
  });

  it("rejects an account id that does not exist and reports one that does", async () => {
    const missing = await errorOf(
      parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
        accountId: 999_999,
      }),
    );
    expect(missing.status).toBe(400);
    expect(missing.code).toBe("accountMissing");

    const account = (
      await createImportAccount(pg.owner, "1", {
        provider: "leumi",
        kind: "bank",
        number: "parse-1",
        label: "Parse account",
        currency: "ILS",
      })
    ).account;
    const found = await parse("Date,Description,Amount\n2024-01-01,Shop,-10", {
      accountId: account.id,
    });
    expect(found.account).toMatchObject({ id: account.id, provider: "leumi" });
  });

  it("does not trust a header-only bank preset for the sign convention", async () => {
    const result = await parse(
      "\u05ea\u05d0\u05e8\u05d9\u05da,\u05ea\u05d9\u05d0\u05d5\u05e8,\u05e1\u05db\u05d5\u05dd\n01/02/2024,Shop,10\n03/02/2024,Shop again,20",
      {},
      "export.csv",
    );
    expect(result.accountHint).toMatchObject({ kind: "bank" });
    expect(result.signConvention).not.toBe("explicit");
  });

  it("uses a trusted preset sign convention for a matching file name or other account", async () => {
    const trusted = await parse(
      "\u05ea\u05d0\u05e8\u05d9\u05da,\u05ea\u05d9\u05d0\u05d5\u05e8,\u05e1\u05db\u05d5\u05dd\n01/02/2024,Shop,10",
      {},
      "hapoalim.csv",
    );
    expect(trusted.signConvention).toBe("explicit");

    const other = (
      await createImportAccount(pg.owner, "1", {
        provider: "other",
        kind: "other",
        number: "parse-other",
        label: "Other account",
        currency: "ILS",
      })
    ).account;
    const otherResult = await parse(
      "\u05ea\u05d0\u05e8\u05d9\u05da,\u05ea\u05d9\u05d0\u05d5\u05e8,\u05e1\u05db\u05d5\u05dd\n01/02/2024,Shop,10",
      { accountId: other.id },
      "export.csv",
    );
    expect(otherResult.account).toMatchObject({ id: other.id, kind: "other" });
  });

  it("warns about pending rows, skipped rows and too many rows", async () => {
    const pending = await parse("Date,Description,Amount,Status\n2024-01-01,Shop,-10,pending");
    expect(pending.warnings).toContainEqual({ code: "pendingRow", detail: "1" });

    const skipped = await parse("Date,Description,Amount\n2024-01-01,Shop,-10\nTotal,,100");
    expect(skipped.warnings).toContainEqual({ code: "noRows", detail: "1" });

    const rows = Array.from({ length: 1001 }, (_, i) => `2024-01-01,Shop ${i},-${i + 1}`).join(
      "\n",
    );
    const many = await parse(`Date,Description,Amount\n${rows}`);
    expect(many.rows.total).toBe(1001);
    expect(many.warnings.map((w) => w.code)).toContain("tooManyRows");
    expect(many.rows.limit).toBe(200);
  });

  it("uses a ymd date order and a balance column", async () => {
    const result = await parse(
      "Date,Description,Amount,Balance\n2024-01-01,Shop,-10,990\n2024-01-02,Shop,-20,970",
      { dateOrder: "ymd" },
    );
    expect(result.dateOrder).toBe("ymd");
    expect(result.balance).not.toBeNull();
  });

  it("clamps offset and limit options", async () => {
    const text = "Date,Description,Amount\n2024-01-01,A,-1\n2024-01-02,B,-2\n2024-01-03,C,-3";
    const paged = await parse(text, { offset: 1, limit: 1 });
    expect(paged.rows).toMatchObject({ total: 3, offset: 1, limit: 1 });
    expect(paged.rows.page.map((row) => row.description)).toEqual(["B"]);

    const clamped = await parse(text, { offset: -5, limit: 0 });
    expect(clamped.rows).toMatchObject({ offset: 0, limit: 1 });

    const fractional = await parse(text, { offset: 1.9, limit: 1.5 });
    expect(fractional.rows).toMatchObject({ offset: 1, limit: 1 });
    expect(fractional.rows.page.map((row) => row.description)).toEqual(["B"]);
    const nonFinite = await parse(text, {
      offset: Number.NaN,
      limit: Number.POSITIVE_INFINITY,
    });
    expect(nonFinite.rows).toMatchObject({ offset: 0, limit: 200 });
  });
});

describe("parseImportFile guards and parse pages", () => {
  it("rejects a recorded size above the cap without opening the file", async () => {
    const error = await errorOf(
      parseImportFile(1, {
        path: path.join(os.tmpdir(), "does-not-exist.csv"),
        fileName: "x.csv",
        size: 25 * 1024 * 1024 + 1,
      }),
    );
    expect(error.status).toBe(413);
  });

  it("rejects an actual file above the cap", async () => {
    const max = 25 * 1024 * 1024;
    const handle = {
      stat: async () => ({ size: max + 1 }),
      read: async () => ({ bytesRead: 0 }),
      close: async () => undefined,
    };
    const open = vi.spyOn(fsp, "open").mockResolvedValueOnce(handle as never);
    try {
      const error = await errorOf(
        parseImportFile(1, { path: "fake.csv", fileName: "fake.csv", size: 1 }),
      );
      expect(error.status).toBe(413);
    } finally {
      open.mockRestore();
    }
  });

  it("stops when a read returns zero bytes", async () => {
    const handle = {
      stat: async () => ({ size: 10 }),
      read: async () => ({ bytesRead: 0 }),
      close: async () => undefined,
    };
    const open = vi.spyOn(fsp, "open").mockResolvedValueOnce(handle as never);
    try {
      const error = await errorOf(
        parseImportFile(1, { path: "fake.csv", fileName: "fake.csv", size: 10 }),
      );
      expect(error.code).toBe("noRows");
    } finally {
      open.mockRestore();
    }
  });

  it("rejects a read that claims more than the cap", async () => {
    const handle = {
      stat: async () => ({ size: 25 * 1024 * 1024 }),
      read: async () => ({ bytesRead: 25 * 1024 * 1024 + 1 }),
      close: async () => undefined,
    };
    const open = vi.spyOn(fsp, "open").mockResolvedValueOnce(handle as never);
    try {
      const error = await errorOf(
        parseImportFile(1, { path: "fake.csv", fileName: "fake.csv", size: 10 }),
      );
      expect(error.status).toBe(413);
    } finally {
      open.mockRestore();
    }
  });

  it("reads a real file and serves its page", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-parse-real-"));
    const filePath = path.join(dir, "statement.csv");
    fs.writeFileSync(
      filePath,
      "Date,Description,Amount\n2024-01-01,A,-1\n2024-01-02,B,-2\n2024-01-03,C,-3",
    );
    const parsed = await parseImportFile(1, {
      path: filePath,
      fileName: "statement.csv",
      size: fs.statSync(filePath).size,
    });
    expect(parsed.rows.total).toBe(3);

    const page = getParsePage(parsed.parseId, 1);
    expect(page.rows).toMatchObject({ total: 3, offset: 0, limit: 200 });
    expect(page.rows.page).toHaveLength(3);

    const clamped = getParsePage(parsed.parseId, 1, -1, 0);
    expect(clamped.rows).toMatchObject({ offset: 0, limit: 1 });
    expect(clamped.rows.page).toHaveLength(1);

    const fractional = getParsePage(parsed.parseId, 1, 1.9, 1.5);
    expect(fractional.rows).toMatchObject({ offset: 1, limit: 1 });
    expect(fractional.rows.page.map((row) => row.description)).toEqual(["B"]);
    const nonFinite = getParsePage(parsed.parseId, 1, Number.NaN, Number.POSITIVE_INFINITY);
    expect(nonFinite.rows).toMatchObject({ offset: 0, limit: 200 });
  });

  it("rejects an expired parse and another workspace's parse", async () => {
    expect(
      await (async () => {
        try {
          getParsePage("missing", 1);
        } catch (error) {
          return error as { status: number; code: string };
        }
      })(),
    ).toMatchObject({ status: 410, code: "parseExpired" });

    const parsed = await parse("Date,Description,Amount\n2024-01-01,A,-1");
    expect(() => getParsePage(parsed.parseId, 2)).toThrow();
  });
});
