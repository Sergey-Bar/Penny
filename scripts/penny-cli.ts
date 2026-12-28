#!/usr/bin/env tsx
/**
 * Penny CLI: headless export and sync helpers. Secrets are never accepted in argv; tokens come from
 * the environment or the local MCP token file. Every command prints only counts and summaries.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  formatExport,
  moneyMatterExportPreview,
  type ExportTransaction,
} from "../src/server/export/destinations";

export interface CliDeps {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
  readFile?: (file: string) => string;
  writeFile?: (file: string, content: string) => void;
}

export interface ParsedCli {
  command: "export" | "scrape" | "sync-riseup" | "help";
  format?: string;
  out?: string;
  force?: boolean;
  connectionId?: number;
  baseUrl?: string;
  tokenFile?: string;
  limit?: number;
  errors: string[];
}

const USAGE = `Penny CLI

Usage:
  penny export --format ynab|json|csv|google-sheets|money-matter-preview [--out file] [--force]
  penny scrape --all
  penny sync-riseup --connection-id <n>

Connection:
  --base-url <url>     Penny app URL (default PENNY_BASE_URL or http://127.0.0.1:41234)
  --token-file <path>  Local MCP token file (default <data dir>/mcp-token)

Secrets:
  - Never pass tokens, passwords or keys in argv; use PENNY_RISEUP_TOKEN,
    PENNY_SESSION_COOKIE or the token file.
  - MoneyMatter write export is a preview only; applying it requires explicit approval in the app.
`;

export function parseCliArgs(argv: string[]): ParsedCli {
  const errors: string[] = [];
  const [command, ...rest] = argv;
  const parsed: ParsedCli = {
    command: (["export", "scrape", "sync-riseup", "help"].includes(command ?? "")
      ? command
      : "help") as ParsedCli["command"],
    errors,
  };
  if (!command || !["export", "scrape", "sync-riseup", "help"].includes(command)) {
    if (command) errors.push(`unknown command: ${command}`);
    parsed.command = "help";
    return parsed;
  }
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];
    const value = () => {
      const next = rest[index + 1];
      if (next === undefined || next.startsWith("--")) {
        errors.push(`${arg} needs a value`);
        return "";
      }
      index += 1;
      return next;
    };
    if (/^--(token|password|passwd|key|secret|mcp-token)$/.test(arg)) {
      errors.push(
        `never pass secrets in argv (${arg}); use environment variables or the token file`,
      );
      if (rest[index + 1] !== undefined && !rest[index + 1].startsWith("--")) index += 1;
      continue;
    }
    switch (arg) {
      case "--format":
        parsed.format = value();
        break;
      case "--out":
        parsed.out = value();
        break;
      case "--force":
        parsed.force = true;
        break;
      case "--connection-id": {
        const raw = value();
        const id = Number(raw);
        if (!Number.isInteger(id) || id <= 0)
          errors.push("--connection-id must be a positive integer");
        else parsed.connectionId = id;
        break;
      }
      case "--all":
        parsed.format = parsed.format ?? "all";
        break;
      case "--base-url":
        parsed.baseUrl = value();
        break;
      case "--token-file":
        parsed.tokenFile = value();
        break;
      case "--limit": {
        const raw = value();
        const limit = Number(raw);
        if (!Number.isInteger(limit) || limit < 1 || limit > 2000)
          errors.push("--limit must be 1..2000");
        else parsed.limit = limit;
        break;
      }
      case "--help":
      case "-h":
        parsed.command = "help";
        break;
      default:
        errors.push(`unknown argument: ${arg}`);
    }
  }
  if (
    parsed.command === "export" &&
    !["ynab", "json", "csv", "google-sheets", "money-matter-preview"].includes(parsed.format ?? "")
  ) {
    errors.push("--format must be ynab, json, csv, google-sheets or money-matter-preview");
  }
  if (parsed.command === "sync-riseup" && !parsed.connectionId)
    errors.push("--connection-id is required for sync-riseup");
  return parsed;
}

function defaultTokenFile(env: Record<string, string | undefined>): string {
  const dir = env.PENNY_DATA_DIR
    ? path.resolve(env.PENNY_DATA_DIR)
    : env.PENNY_INSTALL === "desktop"
      ? path.join(os.homedir(), ".penny", "data")
      : path.join(process.cwd(), "data");
  return path.join(dir, "mcp-token");
}

function tokenFromFile(parsed: ParsedCli, deps: CliDeps): string {
  const env = deps.env ?? process.env;
  const file = parsed.tokenFile ?? defaultTokenFile(env);
  try {
    const raw = (deps.readFile ?? ((value: string) => fs.readFileSync(value, "utf8")))(file).trim();
    return /^[0-9a-f]{64}$/.test(raw) ? raw : "";
  } catch {
    return "";
  }
}

function toExportTransactions(payload: unknown): ExportTransaction[] {
  const rows = (payload as { transactions?: unknown[] } | null)?.transactions;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as Record<string, unknown>;
    const date = typeof record.date === "string" ? record.date.slice(0, 10) : null;
    const amount =
      typeof record.chargedAmount === "number"
        ? record.chargedAmount
        : typeof record.amount === "number"
          ? record.amount
          : null;
    if (!date || amount === null) return [];
    return [
      {
        date,
        amount,
        description: String(record.description ?? ""),
        memo: record.memo == null ? null : String(record.memo),
        account: record.accountLabel == null ? null : String(record.accountLabel),
        currency: typeof record.currency === "string" ? record.currency : null,
        source: record.provider == null ? null : String(record.provider),
        identifier: record.identifier == null ? null : String(record.identifier),
      } satisfies ExportTransaction,
    ];
  });
}

export async function runCli(argv: string[], deps: CliDeps = {}): Promise<number> {
  const parsed = parseCliArgs(argv);
  const write = deps.stdout ?? ((line: string) => console.log(line));
  const error = deps.stderr ?? ((line: string) => console.error(line));
  if (parsed.errors.length > 0) {
    for (const issue of parsed.errors) error(`penny: ${issue}`);
    return 2;
  }
  if (parsed.command === "help") {
    write(USAGE);
    return 0;
  }
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const baseUrl = (parsed.baseUrl ?? env.PENNY_BASE_URL ?? "http://127.0.0.1:41234").replace(
    /\/+$/,
    "",
  );
  const headers: Record<string, string> = {};
  if (env.PENNY_WORKSPACE_ID) headers["x-workspace-id"] = env.PENNY_WORKSPACE_ID;
  const token = tokenFromFile(parsed, deps);
  if (token) headers["x-penny-mcp-token"] = token;

  try {
    if (parsed.command === "export") {
      const limit = parsed.limit ?? 500;
      const response = await fetchImpl(`${baseUrl}/api/transactions?limit=${limit}`, { headers });
      if (!response.ok) {
        error(`penny: export failed with HTTP ${response.status}`);
        return 1;
      }
      const transactions = toExportTransactions(await response.json());
      const format = parsed.format ?? "json";
      const output =
        format === "money-matter-preview"
          ? JSON.stringify(moneyMatterExportPreview(transactions), null, 2) + "\n"
          : format === "google-sheets"
            ? JSON.stringify(
                {
                  format: "google-sheets",
                  rows: JSON.parse(formatExport("google_sheets", transactions)),
                  count: transactions.length,
                },
                null,
                2,
              ) + "\n"
            : formatExport(format as "ynab" | "json" | "csv", transactions);
      if (parsed.out) {
        if (fs.existsSync(parsed.out) && !parsed.force) {
          error("penny: output file exists; pass --force to overwrite");
          return 1;
        }
        (
          deps.writeFile ??
          ((file: string, content: string) => fs.writeFileSync(file, content, "utf8"))
        )(parsed.out, output);
        write(
          `penny: exported ${transactions.length} transaction(s) as ${format} to ${parsed.out}`,
        );
      } else {
        write(output.trimEnd());
      }
      return 0;
    }

    if (parsed.command === "scrape") {
      if (env.PENNY_SESSION_COOKIE) headers.cookie = env.PENNY_SESSION_COOKIE;
      const response = await fetchImpl(`${baseUrl}/api/sync`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json", accept: "text/event-stream" },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        error(
          `penny: scrape failed with HTTP ${response.status}. Sign in and set PENNY_SESSION_COOKIE, or trigger sync from the app.`,
        );
        return 1;
      }
      write("penny: sync started; follow progress in the app activity view.");
      return 0;
    }

    // sync-riseup
    const riseupToken = env.PENNY_RISEUP_TOKEN;
    if (!riseupToken) {
      error("penny: set PENNY_RISEUP_TOKEN for this command; tokens are never accepted in argv");
      return 2;
    }
    if (env.PENNY_SESSION_COOKIE) headers.cookie = env.PENNY_SESSION_COOKIE;
    const response = await fetchImpl(
      `${baseUrl}/api/v3/finance360/connections/${parsed.connectionId}/sync`,
      {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ apiToken: riseupToken }),
      },
    );
    if (!response.ok) {
      error(`penny: riseup sync failed with HTTP ${response.status}`);
      return 1;
    }
    const result = (await response.json()) as { ok?: boolean; code?: string; warnings?: string[] };
    write(
      `penny: riseup sync ${result.ok ? "completed" : "needs attention"} (${result.code ?? "unknown"})`,
    );
    for (const warning of result.warnings ?? []) write(`- ${warning}`);
    return result.ok ? 0 : 1;
  } catch (caught) {
    error(`penny: ${caught instanceof Error ? caught.message : String(caught)}`);
    return 1;
  }
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
