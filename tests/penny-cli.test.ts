import { describe, expect, it, vi } from "vitest";
import { parseCliArgs, runCli } from "../scripts/penny-cli";

const token = "ab".repeat(32);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("penny CLI", () => {
  it("never accepts secrets in argv", () => {
    const parsed = parseCliArgs(["export", "--format", "csv", "--token", "abc"]);
    expect(parsed.errors.join(" ")).toMatch(/never pass secrets in argv/);
    expect(parsed.errors.join(" ")).toContain("--token");
    expect(parseCliArgs(["sync-riseup", "--connection-id", "3"]).errors).toEqual([]);
    expect(parseCliArgs(["export", "--format", "xml"]).errors).toContain(
      "--format must be ynab, json, csv, google-sheets or money-matter-preview",
    );
    expect(parseCliArgs(["sync-riseup"]).errors).toContain(
      "--connection-id is required for sync-riseup",
    );
  });

  it("exports transactions in the requested format using the local MCP token", async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      const headers: Record<string, string> = {};
      new Headers(init?.headers).forEach((value, key) => {
        headers[key] = value;
      });
      seen.push({ url, headers });
      return json({
        transactions: [
          {
            date: "2026-12-01",
            chargedAmount: -42.5,
            description: "Shop",
            memo: "x",
            accountLabel: "Visa",
            provider: "hisec",
          },
          { date: "2026-12-02", chargedAmount: 9000, description: "Salary", provider: "hisec" },
        ],
      });
    });
    const lines: string[] = [];
    const code = await runCli(["export", "--format", "ynab"], {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      env: {
        PENNY_BASE_URL: "http://127.0.0.1:9999",
        PENNY_DATA_DIR: "/tmp/nonexistent",
        PENNY_WORKSPACE_ID: "2",
      },
      readFile: () => token,
      stdout: (line) => lines.push(line),
    });
    expect(code).toBe(0);
    expect(seen[0].url).toBe("http://127.0.0.1:9999/api/transactions?limit=500");
    expect(seen[0].headers["x-penny-mcp-token"]).toBe(token);
    expect(seen[0].headers["x-workspace-id"]).toBe("2");
    expect(lines.join("\n")).toContain("Date\tPayee\tMemo\tOutflow\tInflow");
    expect(lines.join("\n")).toContain("42.50");
  });

  it("makes MoneyMatter export a preview only", async () => {
    const fetchImpl = vi.fn(async () =>
      json({ transactions: [{ date: "2026-12-01", chargedAmount: -10, description: "Shop" }] }),
    );
    const lines: string[] = [];
    const code = await runCli(["export", "--format", "money-matter-preview"], {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      env: {},
      readFile: () => "",
      stdout: (line) => lines.push(line),
    });
    expect(code).toBe(0);
    const preview = JSON.parse(lines.join("\n"));
    expect(preview).toMatchObject({ format: "money_matter", requiresApproval: true, rows: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("sync-riseup reads the token from the environment and posts it once", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      return json({ ok: true, code: "ok", warnings: [] });
    });
    const lines: string[] = [];
    const code = await runCli(["sync-riseup", "--connection-id", "4"], {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      env: { PENNY_RISEUP_TOKEN: "riseup_pat_secret" },
      readFile: () => "",
      stdout: (line) => lines.push(line),
    });
    expect(code).toBe(0);
    expect(calls[0].url).toBe("http://127.0.0.1:41234/api/v3/finance360/connections/4/sync");
    expect(calls[0].body).toEqual({ apiToken: "riseup_pat_secret" });
    expect(lines.join("\n")).toContain("completed");

    const missing = await runCli(["sync-riseup", "--connection-id", "4"], {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      env: {},
      readFile: () => "",
      stdout: () => {},
      stderr: () => {},
    });
    expect(missing).toBe(2);
  });
});
