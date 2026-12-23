import "server-only";

import { getDb } from "@/server/db";
import { getWorkspaceSetting, setWorkspaceSetting } from "@/server/db/queries/settings";
import { listGoals, listPolicies } from "@/server/db/queries/plan";
import { netWorthHistory } from "@/server/db/queries/assets";
import { activeBudgetPeriod } from "@/server/lib/active-period";
import { israelToday } from "@/lib/dates";
import {
  REPORT_SECTIONS,
  normalizeReportView,
  normalizeSections,
  type ReportPack,
  type ReportSavedView,
  type ReportSectionId,
  type ReportTable,
} from "@/lib/report-pack";

const VIEWS_KEY = "report_pack_views";

function table(
  id: ReportSectionId,
  title: string,
  headers: string[],
  rows: (string | number | null)[][],
): ReportTable {
  return { id, title, headers, rows };
}

function cashflow(workspaceId: number, from: string, to: string): ReportTable {
  const rows = getDb()
    .prepare(
      `SELECT kind, flow_type AS flowType, COUNT(*) AS count, COALESCE(SUM(charged_amount), 0) AS total
         FROM transactions
        WHERE workspace_id = ? AND status = 'completed' AND is_excluded = 0
          AND deleted_at IS NULL AND date >= ? AND date <= ?
        GROUP BY kind, flow_type ORDER BY kind, flow_type`,
    )
    .all(workspaceId, from, to) as {
    kind: string;
    flowType: string | null;
    count: number;
    total: number;
  }[];
  return table(
    "cashflow",
    "Cash flow",
    ["kind", "flow", "count", "total"],
    rows.map((r) => [r.kind, r.flowType ?? "", r.count, Math.round(r.total * 100) / 100]),
  );
}

function budget(workspaceId: number, from: string, to: string): ReportTable {
  const active = activeBudgetPeriod(workspaceId, from);
  const period =
    active.period.key === activeBudgetPeriod(workspaceId, to).period.key ? active.period : null;
  if (!period) return table("budget", "Budget", ["category", "period", "planned", "spent"], []);
  const rows = getDb()
    .prepare(
      `SELECT c.name AS category, COALESCE(b.monthly_amount, 0) AS planned,
              COALESCE((SELECT SUM(t.charged_amount) FROM transactions t
                         WHERE t.workspace_id = c.workspace_id AND t.category_id = c.id
                           AND t.is_excluded = 0 AND t.deleted_at IS NULL AND t.kind = 'expense'
                           AND t.date >= ? AND t.date <= ?), 0) AS spent
         FROM categories c
         LEFT JOIN budgets b ON b.category_id = c.id AND b.workspace_id = c.workspace_id
        WHERE c.workspace_id = ? AND c.kind = 'expense'
        ORDER BY c.name`,
    )
    .all(period.from, period.to, workspaceId) as {
    category: string;
    planned: number;
    spent: number;
  }[];
  return table(
    "budget",
    "Budget",
    ["category", "period", "planned", "spent"],
    rows.map((r) => [
      r.category,
      period.key,
      Math.round(Number(r.planned) * 100) / 100,
      Math.round(Number(r.spent) * 100) / 100,
    ]),
  );
}

function networth(workspaceId: number, from: string, to: string): ReportTable {
  const history = netWorthHistory(workspaceId).filter((r) => r.date >= from && r.date <= to);
  if (history.length === 0) return table("networth", "Net worth", ["date", "netWorth"], []);
  const first = history[0];
  const last = history[history.length - 1];
  return table(
    "networth",
    "Net worth",
    ["date", "netWorth"],
    [
      [first.date, Math.round(first.netWorth * 100) / 100],
      [last.date, Math.round(last.netWorth * 100) / 100],
    ],
  );
}

function assetsByType(workspaceId: number): ReportTable {
  const rows = getDb()
    .prepare(
      `SELECT type, COUNT(*) AS count, COALESCE(SUM(COALESCE(manual_value, 0)), 0) AS value
         FROM assets WHERE workspace_id = ? GROUP BY type ORDER BY type`,
    )
    .all(workspaceId) as { type: string; count: number; value: number }[];
  return table(
    "investments",
    "Investments",
    ["type", "count", "value"],
    rows.map((r) => [r.type, r.count, Math.round(r.value * 100) / 100]),
  );
}

function pension(workspaceId: number): ReportTable {
  const rows = getDb()
    .prepare(
      `SELECT name AS label, '' AS provider, manual_value AS value, currency
         FROM assets WHERE workspace_id = ? AND type = 'pension' ORDER BY name`,
    )
    .all(workspaceId) as { label: string; provider: string; value: number; currency: string }[];
  return table(
    "pension",
    "Pension",
    ["label", "provider", "value", "currency"],
    rows.map((r) => [r.label, r.provider, Math.round(Number(r.value) * 100) / 100, r.currency]),
  );
}

function tax(workspaceId: number, to: string): ReportTable {
  const year = to.slice(0, 4);
  let rows: (string | number | null)[][] = [];
  try {
    const sales = getDb()
      .prepare(
        `SELECT COALESCE(SUM(gain), 0) AS gain, COUNT(*) AS count FROM tax_sales
          WHERE workspace_id = ? AND substr(sale_date, 1, 4) = ?`,
      )
      .get(workspaceId, year) as { gain: number; count: number };
    const dividends = getDb()
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS amount FROM tax_dividends
          WHERE workspace_id = ? AND substr(date, 1, 4) = ?`,
      )
      .get(workspaceId, year) as { amount: number };
    rows = [
      ["realized_gains", Math.round(Number(sales.gain) * 100) / 100],
      ["dividends", Math.round(Number(dividends.amount) * 100) / 100],
    ];
  } catch {
    rows = [];
  }
  return table("tax", "Tax", ["item", "amount"], rows);
}

function insurance(workspaceId: number): ReportTable {
  const rows = listPolicies(workspaceId);
  return table(
    "insurance",
    "Insurance",
    ["name", "kind", "provider", "monthlyPremium"],
    rows.map((p) => [p.name, p.kind, p.provider ?? "", Number(p.monthlyPremium) || 0]),
  );
}

function goals(workspaceId: number): ReportTable {
  return table(
    "goals",
    "Goals",
    ["name", "target", "saved", "targetDate"],
    listGoals(workspaceId).map((g) => [g.name, g.targetAmount, g.savedAmount, g.targetDate ?? ""]),
  );
}

export function buildReportPack(
  workspaceId: number,
  options: { from: string; to: string; sections?: unknown; locale?: string },
): ReportPack {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(options.from)
    ? options.from
    : `${israelToday().slice(0, 4)}-01-01`;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(options.to) ? options.to : israelToday();
  const sections = normalizeSections(options.sections ?? [...REPORT_SECTIONS]) ?? [
    ...REPORT_SECTIONS,
  ];
  const builders: Record<ReportSectionId, () => ReportTable> = {
    cashflow: () => cashflow(workspaceId, from, to),
    budget: () => budget(workspaceId, from, to),
    networth: () => networth(workspaceId, from, to),
    investments: () => assetsByType(workspaceId),
    pension: () => pension(workspaceId),
    tax: () => tax(workspaceId, to),
    insurance: () => insurance(workspaceId),
    goals: () => goals(workspaceId),
  };
  return {
    from,
    to: to < from ? from : to,
    locale: options.locale ?? "he",
    generatedAt: israelToday(),
    sections: sections.map((id) => builders[id]()),
  };
}

export function listReportViews(workspaceId: number): ReportSavedView[] {
  const raw = getWorkspaceSetting(workspaceId, VIEWS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((value) => normalizeReportView(value))
      .filter((value): value is ReportSavedView => value !== null);
  } catch {
    return [];
  }
}

export function saveReportView(workspaceId: number, input: unknown): ReportSavedView {
  const view = normalizeReportView(input);
  if (!view) throw new Error("Invalid report view");
  const views = listReportViews(workspaceId).filter((v) => v.id !== view.id);
  views.push(view);
  setWorkspaceSetting(workspaceId, VIEWS_KEY, JSON.stringify(views.slice(-50)));
  return view;
}

export function deleteReportView(workspaceId: number, id: string): boolean {
  const views = listReportViews(workspaceId);
  const next = views.filter((view) => view.id !== id);
  if (next.length === views.length) return false;
  setWorkspaceSetting(workspaceId, VIEWS_KEY, JSON.stringify(next));
  return true;
}
