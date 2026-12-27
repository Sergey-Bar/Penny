#!/usr/bin/env node
/**
 * Penny's MCP server over stdio.
 *
 * Read-only by default: every read tool asks the running app over its local HTTP API,
 * so this process never opens the database, never writes anything and never
 * listens on a port. When the person turns on MCP write in Settings, one extra
 * tool (penny_suggest_write) records a draft for approval in the Inbox; nothing
 * is applied until a person approves it. Set PENNY_BASE_URL when the app runs
 * somewhere other than the default 127.0.0.1:41234, and PENNY_WORKSPACE_ID to
 * read a specific household workspace.
 *
 * With the app lock on, the app keeps a token in its data folder that opens
 * these reads (and only these). PENNY_DATA_DIR, or PENNY_INSTALL=desktop, says
 * where that folder is when it is not the repository's own data folder.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_BASE_URL = "http://127.0.0.1:41234";
const SERVER_NAME = "penny";
const SERVER_VERSION = "0.3.0";
const DEFAULT_PROTOCOL_VERSION = "2025-06-18";
const KNOWN_PROTOCOL_VERSIONS = new Set(["2024-11-05", "2025-03-26", "2025-06-18"]);

const TOKEN_HEADER = "x-penny-mcp-token";

/**
 * The app's data folder, as src/server/lib/data-dir.ts resolves it: PENNY_DATA_DIR, else ./data of
 * the checkout (taken from this file, since an MCP client starts it from any folder). The desktop
 * app keeps its data in the per-user app folder instead (desktop/main.cjs).
 * @param {Record<string, string | undefined>} [env]
 */
export function dataDir(env = process.env) {
  if (env.PENNY_DATA_DIR) return path.resolve(env.PENNY_DATA_DIR);
  if (env.PENNY_INSTALL === "desktop") {
    const appData =
      process.platform === "win32"
        ? (env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"))
        : process.platform === "darwin"
          ? path.join(os.homedir(), "Library", "Application Support")
          : (env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"));
    return path.join(appData, "Penny", "data");
  }
  return path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
}

/** The token the app wrote, or "" when there is none (lock never used, or another data folder). */
function readToken(file) {
  if (!file) return "";
  try {
    const token = fs.readFileSync(file, "utf8").trim();
    return /^[0-9a-f]{64}$/.test(token) ? token : "";
  } catch {
    return "";
  }
}

/** An error the model should read as an explanation, not as a crash. */
export class PennyError extends Error {}

const ils = (value) =>
  `${Number(value) < 0 ? "−" : ""}₪${Math.round(Math.abs(Number(value) || 0)).toLocaleString("en-US")}`;

const pct = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");

/** Whole number inside [min, max], or the fallback for anything that isn't one. */
function intArg(value, fallback, min, max) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function textArg(value, maxLength = 120) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function dateArg(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

/** Money out of a row that may carry either the charged or the original amount. */
const rowAmount = (row) => Number(row?.chargedAmount ?? row?.originalAmount ?? 0);

export function formatOverview(payload) {
  const totals = payload?.totals ?? {};
  const lines = [
    `Period: ${payload?.period?.from ?? "?"} to ${payload?.period?.to ?? "?"}`,
    `Income: ${ils(totals.income)}`,
    `Spending: ${ils(totals.expenses)}`,
    `Net: ${ils(totals.net)}${totals.savingsRate != null ? ` (savings rate ${Math.round(totals.savingsRate * 100)}%)` : ""}`,
  ];
  const byCost = payload?.byCost ?? {};
  lines.push(
    `Spending by type: fixed ${ils(byCost.fixed)} · variable ${ils(byCost.variable)} · unplanned ${ils(byCost.unplanned)}`,
  );
  if (payload?.uncategorized > 0) lines.push(`Still uncategorized: ${ils(payload.uncategorized)}`);

  const categories = (payload?.categories ?? [])
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);
  const total = categories.reduce((sum, c) => sum + c.spent, 0);
  if (categories.length > 0) {
    lines.push("", "By category:");
    for (const c of categories.slice(0, 12)) {
      const previous = c.previous > 0 ? ` · previous period ${ils(c.previous)}` : "";
      lines.push(`- ${c.name}: ${ils(c.spent)} (${pct(c.spent, total)} of spending)${previous}`);
    }
    if (categories.length > 12) lines.push(`- and ${categories.length - 12} more categories`);
  }
  return lines.join("\n");
}

export function formatTransactions(result) {
  const rows = result?.transactions ?? [];
  if (rows.length === 0) return "No transactions match that filter.";
  const lines = rows.map((t) => {
    const category = t.categoryName ?? "uncategorized";
    const account = t.accountLabel ?? t.provider ?? "account";
    return `${t.date}  ${ils(rowAmount(t))}  ${t.description ?? ""}  [${category} · ${account} · ${t.kind}]`;
  });
  const total = Number(result?.total ?? rows.length);
  if (total > rows.length)
    lines.push(
      `Showing ${rows.length} of ${total}. Narrow the dates or the search to see the rest.`,
    );
  return lines.join("\n");
}

export function formatBudgets(summary) {
  const rows = (summary?.categoriesWithData ?? [])
    .filter((r) => r && r.isParent !== true && Number(r.budget) > 0)
    .sort((a, b) => b.spent - a.spent);
  const lines = [
    `Spent so far in this household month: ${ils(summary?.periodTotal)}${Number(summary?.totalBudget) > 0 ? ` of a ${ils(summary.totalBudget)} target` : ""}`,
  ];
  if (Number(summary?.uncategorized) > 0)
    lines.push(`Still uncategorized: ${ils(summary.uncategorized)}`);
  if (rows.length === 0) {
    lines.push("", "No category has a budget set yet.");
    return lines.join("\n");
  }
  lines.push("", "Category budgets:");
  for (const r of rows) {
    lines.push(
      `- ${r.categoryName}: spent ${ils(r.spent)} of ${ils(r.budget)} (${pct(r.spent, r.budget)} used, ${ils(r.remaining)} left)`,
    );
  }
  return lines.join("\n");
}

export function formatNetWorth(payload) {
  const totals = payload?.totals ?? {};
  const lines = [
    `Net worth: ${ils(totals.netWorth)}`,
    `Assets: ${ils(totals.assets)} (liquid ${ils(totals.liquid)}) · Liabilities: ${ils(totals.liabilities)}`,
  ];
  if (Number(totals.deferredTax) > 0)
    lines.push(`Deferred tax on unrealised gains: ${ils(totals.deferredTax)}`);
  const assets = (payload?.assets ?? [])
    .filter((a) => Number(a?.valueIls) > 0)
    .sort((a, b) => Number(b.valueIls) - Number(a.valueIls));
  if (assets.length > 0) {
    lines.push("", "Holdings, largest first:");
    for (const a of assets.slice(0, 12)) {
      lines.push(
        `- ${a.name ?? "asset"} (${a.type}${a.liquid ? ", liquid" : ""}): ${ils(a.valueIls)}`,
      );
    }
    if (assets.length > 12) lines.push(`- and ${assets.length - 12} more`);
  }
  return lines.join("\n");
}

export function formatUpcoming(payload) {
  const totals = payload?.totals ?? {};
  const lines = [
    `Planned purchases: ${ils(totals.planned)} · still upcoming ${ils(totals.upcoming)} · overdue ${ils(totals.overdue)}`,
  ];
  const items = (payload?.items ?? [])
    .filter((item) => item?.nextPayment && item.status === "planned")
    .sort((a, b) => String(a.nextPayment.date).localeCompare(String(b.nextPayment.date)));
  if (items.length === 0) {
    lines.push("", "Nothing is planned ahead right now.");
    return lines.join("\n");
  }
  lines.push("", "Next payments:");
  for (const item of items.slice(0, 15)) {
    const when = item.nextPayment.chargeDate ?? item.nextPayment.spendDate ?? item.nextPayment.date;
    const overdue = item.overdue ? " · overdue" : "";
    lines.push(`- ${when}  ${item.description}  ${ils(item.nextPayment.amount)}${overdue}`);
  }
  return lines.join("\n");
}

export function formatBalanceForecast(payload) {
  const f = payload?.forecast;
  if (!f) return "No bank account has synced a balance yet, so there is no forecast.";
  const points = f.points ?? [];
  const lines = [`Lowest expected bank balance: ${ils(f.low?.balance)} on ${f.low?.date ?? "?"}`];
  lines.push(
    f.firstNegative
      ? `The balance is expected to go below zero on ${f.firstNegative}.`
      : "The balance is not expected to go below zero in this window.",
  );
  if (f.nextPayday) lines.push(`Next income after the low point: ${f.nextPayday}`);
  if (points.length > 0) {
    lines.push("", "Expected balance, weekly:");
    for (let i = 0; i < points.length; i += 7)
      lines.push(`- ${points[i].date}: ${ils(points[i].balance)}`);
  }
  return lines.join("\n");
}

export function formatCashAhead(payload) {
  if (payload?.safeToSpend == null)
    return "No bank account has synced a balance yet, so there is nothing to work out.";
  const lines = [
    `Free to spend until ${payload.until} (${payload.daysLeft} days): ${ils(payload.safeToSpend)}`,
    `In the bank: ${ils(payload.bank)} · card bills due before then: ${ils(payload.billsDue)}`,
  ];
  if (Number(payload.bankDebitsDue) > 0)
    lines.push(`Bank debits due before then: ${ils(payload.bankDebitsDue)}`);
  if (Number(payload.reservedCash) > 0) lines.push(`Set aside: ${ils(payload.reservedCash)}`);
  lines.push(`Income expected then (not counted above): ${ils(payload.salaryExpected)}`);
  return lines.join("\n");
}

const CASHFLOW_SIGNS = {
  overdraft: "overdraft interest in two or more of the last three months",
  installments: "a large share of card spending is in installments",
  loans: "a new loan was taken in the last six months",
  lateFees: "late or returned-payment fees in the last six months",
  noBuffer: "almost no liquid cash to fall back on",
  deficit: "months where spending was higher than income",
};

export function formatCashflowHealth(payload) {
  if (!payload?.hasData) return "There are not enough transactions yet to judge the cash flow.";
  const lines = [
    `Cash flow: ${payload.level}`,
    `Average month: income ${ils(payload.avgIncome)} · spending ${ils(payload.avgExpenses)}`,
    `Liquid cash: ${ils(payload.facts?.liquid)}`,
  ];
  const signs = payload.signs ?? [];
  if (signs.length === 0) lines.push("", "No warning signs.");
  else {
    lines.push("", "Warning signs:");
    for (const s of signs) lines.push(`- ${CASHFLOW_SIGNS[s] ?? s}`);
  }
  return lines.join("\n");
}

export function formatInsights(payload) {
  const lines = [];
  const series = [...(payload?.series ?? [])].sort(
    (a, b) => Number(b.expectedAmount) - Number(a.expectedAmount),
  );
  if (series.length > 0) {
    lines.push("Recurring charges:");
    for (const s of series.slice(0, 20)) {
      const change = s.priceChange
        ? ` · price changed from ${ils(s.priceChange.from)} to ${ils(s.priceChange.to)} on ${s.priceChange.date}`
        : "";
      lines.push(
        `- ${s.merchant}: ${ils(s.expectedAmount)} ${s.cadence}, last charged ${s.lastDate}${change}`,
      );
    }
    if (series.length > 20) lines.push(`- and ${series.length - 20} more`);
  }
  const bills = payload?.forecast ?? [];
  if (bills.length > 0) {
    lines.push("", "Expected card bills:");
    for (const b of bills)
      lines.push(`- ${b.date}${b.account ? ` (card ${b.account})` : ""}: ${ils(b.total)}`);
  }
  const anomalies = payload?.anomalies ?? [];
  if (anomalies.length > 0) {
    lines.push("", "Unusual this month:");
    for (const a of anomalies) lines.push(`- ${a.detail}`);
  }
  return lines.length > 0
    ? lines.join("\n").trim()
    : "No recurring charges, card bills or unusual spending were found yet.";
}

export function formatPension(connections, reports) {
  const lines = [];
  const list = reports?.reports ?? [];
  if (list.length > 0) {
    lines.push("Pension reports, newest first:");
    for (const r of list)
      lines.push(
        `- ${r.asOf}: total savings ${ils(r.totalSavings)} across ${r.products} products${r.member ? ` (${r.member})` : ""}`,
      );
  }
  const conns = connections?.connections ?? [];
  if (conns.length > 0) {
    lines.push("", "Connected funds:");
    for (const c of conns) {
      const error = c.lastError ? ` · last error: ${c.lastError}` : "";
      lines.push(`- ${c.fundId}: last synced ${c.lastSyncAt ?? "never"} (${c.state})${error}`);
    }
  }
  return lines.length > 0
    ? lines.join("\n").trim()
    : "No pension report was imported and no fund is connected. Pension balances entered by hand are part of net worth.";
}

export function formatInsurance(payload) {
  const totals = payload?.totals ?? {};
  const policies = (payload?.policies ?? []).filter((p) => !p.archived);
  if (policies.length === 0) return "No insurance policy is recorded.";
  const lines = [
    `${policies.length} policies · ${ils(totals.monthly)} a month · paid in the last 12 months: ${ils(totals.paidLast12)}`,
    "",
  ];
  for (const p of policies) {
    const renews = p.renewalMonth ? ` · renews ${p.renewalMonth}` : "";
    const soon = p.renewalSoon ? " (soon)" : "";
    lines.push(
      `- ${p.name} (${p.kind}${p.provider ? `, ${p.provider}` : ""}): ${ils(p.monthlyPremium)} a month${renews}${soon}`,
    );
  }
  const unlinked = payload?.unlinked ?? [];
  if (unlinked.length > 0)
    lines.push("", `${unlinked.length} insurance-looking charges match no recorded policy.`);
  return lines.join("\n");
}

export function formatSyncStatus(payload) {
  const sync = payload?.sync ?? {};
  const scheduler = payload?.scheduler ?? {};
  return [
    sync.active
      ? `A ${sync.kind ? `${sync.kind} ` : ""}sync is running since ${sync.since}${sync.stale ? " and looks stuck" : ""}.`
      : "No sync is running right now.",
    scheduler.armed
      ? `Next automatic sync: ${scheduler.nextRunAt}`
      : "Automatic sync is not scheduled.",
  ].join("\n");
}

const NO_ARGS = { type: "object", properties: {}, additionalProperties: false };

export function formatFinanceSummary(payload) {
  if (!payload || typeof payload !== "object") return "No household summary is available yet.";
  const counts = payload.rightsCounts ?? {};
  const members = Array.isArray(payload.members) ? payload.members : [];
  const lines = [`As of ${payload.asOf ?? "today"}, ${members.length} member(s) are profiled.`];
  if (members.length)
    lines.push(`Members: ${members.map((m) => m.name ?? `#${m.id}`).join(", ")}.`);
  const statusParts = Object.entries(counts)
    .filter(([, value]) => Number(value) > 0)
    .map(([key, value]) => `${key} ${value}`);
  if (statusParts.length) lines.push(`Rights pre-checks: ${statusParts.join(", ")}.`);
  const protection = payload.protection ?? {};
  lines.push(
    `Protection after state and employer cover: ${Number(protection.likelyGaps) || 0} possible gap(s), ${Number(protection.overlaps) || 0} overlap(s), ${Number(protection.missingFacts) || 0} missing fact(s).`,
  );
  const actions = Array.isArray(payload.topActions) ? payload.topActions : [];
  if (actions.length) {
    lines.push("Needs attention now (evidence-backed, not advice):");
    actions.slice(0, 3).forEach((action, index) => {
      lines.push(`${index + 1}. ${action.title} — ${action.why} [${action.source}]`);
    });
  } else {
    lines.push("No evidence-backed action needs attention right now.");
  }
  const connections = Array.isArray(payload.connections) ? payload.connections : [];
  if (connections.length) {
    lines.push(`Connections: ${connections.map((c) => `${c.provider} (${c.status})`).join(", ")}.`);
  }
  return lines.join("\n");
}

export function formatRights(payload) {
  const members = Array.isArray(payload?.members) ? payload.members : [];
  if (members.length === 0)
    return "No member profiles yet. Add members and facts in Household 360 first.";
  const lines = [payload.note ?? "Pre-checks only; not eligibility determinations."];
  for (const member of members) {
    lines.push(`\n${member.memberName}:`);
    const items = Array.isArray(member.items) ? member.items : [];
    if (items.length === 0) lines.push("- No relevant right found from the known facts.");
    for (const item of items.slice(0, 10)) {
      const missing =
        Array.isArray(item.missingFacts) && item.missingFacts.length
          ? ` · missing: ${item.missingFacts.join(", ")}`
          : "";
      const estimate =
        item.estimateMin != null || item.estimateMax != null
          ? ` · estimate ${ils(item.estimateMin ?? 0)}–${ils(item.estimateMax ?? 0)}`
          : " · cannot estimate";
      lines.push(`- ${item.catalogId}: ${item.status}${estimate}${missing} [${item.source}]`);
    }
  }
  return lines.join("\n");
}

export function formatProtection(payload) {
  if (!payload || typeof payload !== "object") return "No protection report is available yet.";
  const lines = [
    payload.note ?? "State, HMO and employer cover is counted before a gap is flagged.",
  ];
  const members = payload.members ?? {};
  const entries = Object.entries(members);
  if (entries.length === 0) lines.push("Add household members and policies to see coverage.");
  for (const [id, rows] of entries) {
    const list = Array.isArray(rows) ? rows : [];
    lines.push(`\nMember ${id}:`);
    if (list.length === 0) lines.push("- No gap or overlap flagged from the known facts.");
    for (const row of list.slice(0, 10)) {
      const state =
        Array.isArray(row.stateCoverApplied) && row.stateCoverApplied.length
          ? ` (state/employer: ${row.stateCoverApplied.join("; ")})`
          : "";
      lines.push(`- ${row.type}: ${row.status}${state}`);
    }
  }
  const overlaps = Array.isArray(payload.overlaps) ? payload.overlaps : [];
  if (overlaps.length)
    lines.push(`\nPossible overlaps: ${overlaps.map((o) => o.kind).join(", ")}.`);
  const missing = Array.isArray(payload.missingFacts) ? payload.missingFacts : [];
  if (missing.length) lines.push(`Missing facts: ${missing.join(", ")}.`);
  return lines.join("\n");
}

export function formatPensionFit(payload) {
  if (!payload || typeof payload !== "object") return "No pension comparison is available yet.";
  const lines = [payload.note ?? "Ordering follows the chosen objective only."];
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (payload.linkOnly) {
    lines.push(
      `No licensed fund feed is connected, so this is a link-only comparison. Open ${payload.mygemelUrl ?? "mygemel"} to review funds; Penny does not rank paid offers.`,
    );
  }
  if (rows.length === 0) lines.push("No fund rows match the stated filters yet.");
  for (const row of rows.slice(0, 8)) {
    const fee = row.totalFeePct == null ? "fee not available" : `fee ${row.totalFeePct}%`;
    lines.push(`- ${row.wrapper} · ${row.track}: ${fee}${row.asOf ? ` · as of ${row.asOf}` : ""}`);
  }
  const excluded = Array.isArray(payload.excluded) ? payload.excluded : [];
  if (excluded.length) {
    const reasons = [...new Set(excluded.map((row) => row.reasonKey))].join(", ");
    lines.push(`Excluded by filters: ${reasons}.`);
  }
  return lines.join("\n");
}

export function formatConnections(payload) {
  const connections = Array.isArray(payload?.connections) ? payload.connections : [];
  const lines = [];
  if (connections.length === 0)
    lines.push("No connections are configured. Connections are user-owned and off by default.");
  for (const connection of connections) {
    const expiry = connection.tokenExpiresAt ? ` · token expires ${connection.tokenExpiresAt}` : "";
    const last = connection.lastSuccessAt ? ` · last success ${connection.lastSuccessAt}` : "";
    lines.push(
      `- ${connection.provider}${connection.engine ? ` (${connection.engine})` : ""}: ${connection.status} · ${connection.authKind}/${connection.sourceTier}${expiry}${last}`,
    );
  }
  const preferences = Array.isArray(payload?.preferences) ? payload.preferences : [];
  if (preferences.length) {
    lines.push("Engine preferences:");
    for (const pref of preferences) {
      lines.push(
        `- ${pref.provider}: ${pref.chosenEngine}${pref.dryRunReference ? ` (dry-run ${pref.dryRunReference})` : ""}`,
      );
    }
  }
  return lines.join("\n");
}

export const TOOLS = [
  {
    name: "penny_overview",
    description:
      "Income, spending, net, savings rate and the spending breakdown by category for one period of the household's money.",
    inputSchema: {
      type: "object",
      properties: {
        period: {
          type: "string",
          enum: ["month", "quarter", "half", "year"],
          description: "Length of the period. Defaults to month.",
        },
        offset: {
          type: "integer",
          minimum: 0,
          maximum: 60,
          description: "0 is the current period, 1 the one before it, and so on.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "penny_transactions",
    description:
      "Search the household's transactions by date range, free text or kind. Amounts are signed: spending is negative.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "First date, YYYY-MM-DD." },
        to: { type: "string", description: "Last date, YYYY-MM-DD." },
        search: { type: "string", description: "Text to look for in the description or the memo." },
        kind: {
          type: "string",
          enum: ["expense", "income", "all"],
          description: "Defaults to all.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 200,
          description: "How many rows to return, newest first. Defaults to 25.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "penny_budgets",
    description:
      "Where this household month stands: spending against the monthly target, and each category budget with what is left.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "penny_net_worth",
    description:
      "Net worth now: assets, liquid assets, liabilities, deferred tax and the largest holdings.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "penny_upcoming",
    description: "Planned purchases and their next payments, including anything overdue.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "penny_balance_forecast",
    description:
      "The expected bank balance over the next 90 days: the lowest point, whether it goes below zero, and the balance week by week.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_cash_ahead",
    description:
      "How much is free to spend until the next payday: the bank balance minus the card bills that are due first.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_cashflow_health",
    description:
      "Whether the household's cash flow is healthy, and the warning signs found: overdraft, installments, new loans, late fees, no buffer, deficit months.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_insights",
    description:
      "Recurring charges and subscriptions with any price change, the expected card bills, and unusual spending this month.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_pension",
    description:
      "Imported pension reports with total savings, and the pension funds that are connected with their last sync.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_insurance",
    description:
      "Insurance policies with their monthly cost and renewal month, and charges that look like insurance but match no policy.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_sync_status",
    description: "Whether a bank sync is running now, and when the next automatic sync is due.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_suggest_write",
    description:
      "Draft one of five changes for the household to approve: set a category, add a manual cash transaction, create a rule, add a note or add tags. Nothing is applied until the person approves the draft.",
    inputSchema: {
      type: "object",
      properties: {
        tool: {
          type: "string",
          enum: [
            "penny_set_category",
            "penny_add_transaction",
            "penny_create_rule",
            "penny_add_note",
            "penny_add_tag",
          ],
        },
        args: { type: "object", description: "The tool's own arguments." },
      },
      required: ["tool", "args"],
      additionalProperties: false,
    },
  },
  {
    name: "penny_finance_summary",
    description:
      "Household 360 summary: members, rights pre-check counts, protection gaps after state/employer cover, at most three evidence-backed actions and connection health.",
    inputSchema: NO_ARGS,
  },
  {
    name: "penny_rights",
    description:
      "Rights and National Insurance pre-checks per member: status, estimate range, missing facts, source and checked date. Never an eligibility determination.",
    inputSchema: {
      type: "object",
      properties: {
        memberId: { type: "integer", minimum: 1, description: "Optional household member id." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "penny_protection",
    description:
      "Protection 360 gaps and overlaps per member after counting state, HMO and employer cover first. No insurance advice or selling.",
    inputSchema: {
      type: "object",
      properties: {
        memberId: { type: "integer", minimum: 1, description: "Optional household member id." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "penny_pension_fit",
    description:
      "Pension fit and comparison: filters from stated constraints, link-only outbound comparison when no licensed feed is connected, and fee rows ordered by the chosen objective only.",
    inputSchema: {
      type: "object",
      properties: {
        horizonYears: { type: "number", minimum: 0, maximum: 80 },
        riskCapacity: { type: "string", enum: ["low", "medium", "high"] },
        wrapper: { type: "string", maxLength: 60 },
        kosher: { type: "boolean" },
        objective: {
          type: "string",
          enum: ["fees", "return_1m", "return_12m", "return_36m", "return_60m", "sharpe", "aum"],
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "penny_connections",
    description:
      "Connection health: providers, engines, auth kind, source tier, status, expiry and last success, plus per-account engine preferences. No secrets are returned.",
    inputSchema: NO_ARGS,
  },
];

/** Write tool names, mirroring src/server/lib/mcp-write.ts. */
export const WRITE_TOOL_NAMES = [
  "penny_set_category",
  "penny_add_transaction",
  "penny_create_rule",
  "penny_add_note",
  "penny_add_tag",
];

/** The tools to advertise: the read list, plus the draft tool while the writes flag is on. */
export function toolList(writesEnabled) {
  return writesEnabled ? TOOLS : TOOLS.filter((tool) => tool.name !== "penny_suggest_write");
}

export async function callApi(path, deps = {}) {
  const baseUrl = (deps.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const headers = {};
  if (deps.workspaceId != null && deps.workspaceId !== "")
    headers["x-workspace-id"] = String(deps.workspaceId);
  if (deps.body !== undefined) headers["content-type"] = "application/json";

  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = readToken(deps.tokenFile);
    if (token) headers[TOKEN_HEADER] = token;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        headers,
        method: deps.method ?? "GET",
        body: deps.body === undefined ? undefined : JSON.stringify(deps.body),
      });
    } catch {
      throw new PennyError(
        `Penny is not answering at ${baseUrl}. Start the app (the Penny service, or npm start), or point PENNY_BASE_URL at the address it does answer on.`,
      );
    }
    // A locked app writes the token file on the first refused call, so one more try can pass.
    if (response.status !== 401 || readToken(deps.tokenFile) === token) break;
  }
  if (response.status === 401) {
    throw new PennyError(
      "Penny is locked and refused the request. Check that PENNY_DATA_DIR (or PENNY_INSTALL=desktop) points this server at the app's data folder, or unlock the app; when the app has separate user accounts, MCP access is not available.",
    );
  }
  if (response.status === 403 && path.startsWith("/api/mcp/")) {
    throw new PennyError(
      "MCP writes are off. Turn them on in Settings > AI > MCP write, then try again.",
    );
  }
  if (!response.ok) {
    throw new PennyError(
      `Penny answered ${response.status} for ${path}. Check the app's settings and try again.`,
    );
  }
  try {
    return await response.json();
  } catch {
    throw new PennyError(`Penny sent a reply that was not readable data for ${path}.`);
  }
}

/** Ask the app whether writes are enabled; a read failure means "off". */
async function writesEnabled(deps = {}) {
  if (typeof deps.writesEnabled === "boolean") return deps.writesEnabled;
  try {
    const payload = await callApi("/api/mcp/drafts?status=pending", deps);
    return payload?.enabled === true;
  } catch {
    return false;
  }
}

export const TOOL_HANDLERS = {
  penny_overview: async (args, deps) => {
    const period = ["month", "quarter", "half", "year"].includes(args?.period)
      ? args.period
      : "month";
    const offset = intArg(args?.offset, 0, 0, 60);
    const payload = await callApi(`/api/overview?period=${period}&offset=${offset}`, deps);
    return formatOverview(payload);
  },
  penny_transactions: async (args, deps) => {
    const params = new URLSearchParams();
    const from = dateArg(args?.from);
    const to = dateArg(args?.to);
    const search = textArg(args?.search);
    const kind = ["expense", "income", "all"].includes(args?.kind) ? args.kind : "all";
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (search) params.set("search", search);
    params.set("kind", kind);
    params.set("limit", String(intArg(args?.limit, 25, 1, 200)));
    const result = await callApi(`/api/transactions?${params.toString()}`, deps);
    return formatTransactions(result);
  },
  penny_budgets: async (_args, deps) => formatBudgets(await callApi("/api/summary", deps)),
  penny_net_worth: async (_args, deps) => formatNetWorth(await callApi("/api/assets", deps)),
  penny_upcoming: async (_args, deps) => formatUpcoming(await callApi("/api/planned", deps)),
  penny_balance_forecast: async (_args, deps) =>
    formatBalanceForecast(await callApi("/api/balance-forecast", deps)),
  penny_cash_ahead: async (_args, deps) => formatCashAhead(await callApi("/api/cash-ahead", deps)),
  penny_cashflow_health: async (_args, deps) =>
    formatCashflowHealth(await callApi("/api/cashflow-health", deps)),
  penny_insights: async (_args, deps) => formatInsights(await callApi("/api/insights", deps)),
  penny_pension: async (_args, deps) =>
    formatPension(await callApi("/api/pension", deps), await callApi("/api/pension/report", deps)),
  penny_insurance: async (_args, deps) => formatInsurance(await callApi("/api/insurance", deps)),
  penny_sync_status: async (_args, deps) => formatSyncStatus(await callApi("/api/activity", deps)),
  penny_finance_summary: async (_args, deps) =>
    formatFinanceSummary(await callApi("/api/mcp/finance360/summary", deps)),
  penny_rights: async (args, deps) => {
    const params = new URLSearchParams();
    const memberId = intArg(args?.memberId, 0, 1, 1_000_000);
    if (memberId) params.set("memberId", String(memberId));
    const query = params.toString();
    return formatRights(
      await callApi(`/api/mcp/finance360/rights${query ? `?${query}` : ""}`, deps),
    );
  },
  penny_protection: async (args, deps) => {
    const params = new URLSearchParams();
    const memberId = intArg(args?.memberId, 0, 1, 1_000_000);
    if (memberId) params.set("memberId", String(memberId));
    const query = params.toString();
    return formatProtection(
      await callApi(`/api/mcp/finance360/protection${query ? `?${query}` : ""}`, deps),
    );
  },
  penny_pension_fit: async (args, deps) => {
    const params = new URLSearchParams();
    if (typeof args?.horizonYears === "number")
      params.set("horizonYears", String(args.horizonYears));
    if (["low", "medium", "high"].includes(args?.riskCapacity))
      params.set("riskCapacity", args.riskCapacity);
    if (typeof args?.wrapper === "string" && args.wrapper.trim())
      params.set("wrapper", args.wrapper.trim().slice(0, 60));
    if (args?.kosher === true) params.set("kosher", "1");
    if (
      ["fees", "return_1m", "return_12m", "return_36m", "return_60m", "sharpe", "aum"].includes(
        args?.objective,
      )
    ) {
      params.set("objective", args.objective);
    }
    const query = params.toString();
    return formatPensionFit(
      await callApi(`/api/mcp/finance360/pension-fit${query ? `?${query}` : ""}`, deps),
    );
  },
  penny_connections: async (_args, deps) =>
    formatConnections(await callApi("/api/mcp/finance360/connections", deps)),
  penny_suggest_write: async (args, deps) => {
    const tool = args?.tool;
    if (!WRITE_TOOL_NAMES.includes(tool)) {
      throw new PennyError(`Unknown write tool: ${String(tool)}`);
    }
    const created = await callApi("/api/mcp/drafts", {
      ...deps,
      method: "POST",
      body: { tool, args: args?.args ?? {} },
    });
    const draft = created?.draft;
    return draft
      ? `Draft ${draft.id} is waiting for approval: ${tool}. Open the Inbox to approve or reject it; nothing has been changed yet.`
      : "The draft was created but the reply was unclear. Open the Inbox to check it.";
  },
};

const errorResponse = (id, code, message) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

/**
 * One JSON-RPC message in, one reply out (or null for a notification).
/**
 * Transport and protocol only: every read tool answers, and the single draft tool exists only while
 * the app's MCP-write flag is on.
 */
export async function handleMessage(message, deps = {}) {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return errorResponse(message && "id" in message ? message.id : null, -32600, "Invalid Request");
  }
  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  if (method === "initialize") {
    const requested = params?.protocolVersion;
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: KNOWN_PROTOCOL_VERSIONS.has(requested)
          ? requested
          : DEFAULT_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        instructions:
          "Read-only access by default to a local Penny household budget. Ask about spending, budgets, transactions, net worth, planned purchases, the balance ahead, subscriptions, insurance, pension and sync status. When the person turns on MCP write in Settings, one draft tool (penny_suggest_write) records a proposed change for approval in the Inbox; nothing is applied until a person approves it, and no tool can delete, move money, change settings or read credentials.",
      },
    };
  }

  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list")
    return { jsonrpc: "2.0", id, result: { tools: toolList(await writesEnabled(deps)) } };

  if (method === "tools/call") {
    const name = params?.name;
    const handler = Object.hasOwn(TOOL_HANDLERS, name) ? TOOL_HANDLERS[name] : null;
    if (!handler) return errorResponse(id, -32602, `Unknown tool: ${String(name)}`);
    if (name === "penny_suggest_write" && !(await writesEnabled(deps))) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: "MCP writes are off. Turn them on in Settings > AI > MCP write, then ask again.",
            },
          ],
          isError: true,
        },
      };
    }
    try {
      const text = await handler(params?.arguments ?? {}, deps);
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: false } };
    } catch (error) {
      const text =
        error instanceof PennyError
          ? error.message
          : `The tool failed: ${error instanceof Error ? error.message : String(error)}`;
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } };
    }
  }

  // Notifications (initialized, cancelled) and anything else the client sends
  // that expects no answer must stay silent.
  if (isNotification || method.startsWith("notifications/")) return null;
  return errorResponse(id, -32601, `Unknown method: ${method}`);
}

/** Serves JSON-RPC over newline-delimited stdin/stdout, one reply per request, in order. */
export function run(options = {}) {
  const stdin = options.stdin ?? process.stdin;
  const stdout = options.stdout ?? process.stdout;
  const deps = {
    baseUrl: options.baseUrl ?? process.env.PENNY_BASE_URL ?? DEFAULT_BASE_URL,
    workspaceId: options.workspaceId ?? process.env.PENNY_WORKSPACE_ID ?? null,
    fetchImpl: options.fetchImpl,
    tokenFile: options.tokenFile ?? path.join(dataDir(), "mcp-token"),
  };

  let buffer = "";
  let queue = Promise.resolve();

  const write = (message) => {
    stdout.write(`${JSON.stringify(message)}\n`);
  };

  const processLine = async (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      write(errorResponse(null, -32700, "Parse error"));
      return;
    }
    const reply = await handleMessage(message, deps);
    if (reply) write(reply);
  };

  const accept = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    queue = queue.then(() => processLine(trimmed)).catch(() => {});
  };

  stdin.setEncoding?.("utf8");
  stdin.on("data", (chunk) => {
    buffer += chunk;
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      accept(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  });
  stdin.on("end", () => {
    accept(buffer);
    buffer = "";
  });
  return queue;
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) void run();
