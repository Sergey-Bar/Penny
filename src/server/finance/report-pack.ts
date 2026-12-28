import "server-only";

import {
  getReportAssetsByType,
  getReportBudgetRows,
  getReportCashflow,
  getReportGoals,
  getReportInsurancePolicies,
  getReportNetWorthHistory,
  getReportPensionAssets,
  getWorkspaceSetting,
  listTaxDividends,
  listTaxSales,
  setWorkspaceSetting,
  type SqlClient,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { activeBudgetPeriodOf } from "@/lib/finance-period";
import { parsePlan } from "@/lib/plan";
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

async function readPlan(client: SqlClient, workspaceId: number) {
  const raw = await getWorkspaceSetting(client, String(workspaceId), "financial_plan");
  if (!raw) return parsePlan({});
  try {
    return parsePlan(JSON.parse(raw));
  } catch {
    return parsePlan({});
  }
}

async function cashflow(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<ReportTable> {
  const rows = await getReportCashflow(client, String(workspaceId), from, to);
  return table(
    "cashflow",
    "Cash flow",
    ["kind", "flow", "count", "total"],
    rows.map((r) => [r.kind, r.flowType ?? "", r.count, Math.round(r.total * 100) / 100]),
  );
}

async function budget(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<ReportTable> {
  const plan = await readPlan(client, workspaceId);
  const active = activeBudgetPeriodOf(plan, from);
  const period =
    active.period.key === activeBudgetPeriodOf(plan, to).period.key ? active.period : null;
  if (!period) return table("budget", "Budget", ["category", "period", "planned", "spent"], []);
  const rows = await getReportBudgetRows(client, String(workspaceId), period.from, period.to);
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

async function networth(
  client: SqlClient,
  workspaceId: number,
  from: string,
  to: string,
): Promise<ReportTable> {
  const history = await getReportNetWorthHistory(client, String(workspaceId), from, to);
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

async function assetsByType(client: SqlClient, workspaceId: number): Promise<ReportTable> {
  const rows = await getReportAssetsByType(client, String(workspaceId));
  return table(
    "investments",
    "Investments",
    ["type", "count", "value"],
    rows.map((r) => [r.type, r.count, Math.round(r.value * 100) / 100]),
  );
}

async function pension(client: SqlClient, workspaceId: number): Promise<ReportTable> {
  const rows = await getReportPensionAssets(client, String(workspaceId));
  return table(
    "pension",
    "Pension",
    ["label", "provider", "value", "currency"],
    rows.map((r) => [r.label, r.provider, Math.round(Number(r.value) * 100) / 100, r.currency]),
  );
}

async function tax(client: SqlClient, workspaceId: number, to: string): Promise<ReportTable> {
  const year = to.slice(0, 4);
  const total = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
  const [sales, dividends] = await Promise.all([
    listTaxSales(client, String(workspaceId)),
    listTaxDividends(client, String(workspaceId)),
  ]);
  const rows: (string | number | null)[][] = [
    [
      "realized_gains",
      total(sales.filter((sale) => sale.soldAt.startsWith(year)).map((sale) => sale.gainIls)),
    ],
    [
      "dividends",
      total(
        dividends
          .filter((dividend) => dividend.paidAt.startsWith(year))
          .map((dividend) => dividend.grossIls),
      ),
    ],
  ];
  return table("tax", "Tax", ["item", "amount"], rows);
}

async function insurance(client: SqlClient, workspaceId: number): Promise<ReportTable> {
  const rows = await getReportInsurancePolicies(client, String(workspaceId));
  return table(
    "insurance",
    "Insurance",
    ["name", "kind", "provider", "monthlyPremium"],
    rows.map((p) => [p.name, p.kind, p.provider ?? "", Number(p.monthlyPremium) || 0]),
  );
}

async function goals(client: SqlClient, workspaceId: number): Promise<ReportTable> {
  const rows = await getReportGoals(client, String(workspaceId));
  return table(
    "goals",
    "Goals",
    ["name", "target", "saved", "targetDate"],
    rows.map((g) => [g.name, g.target, g.saved, g.targetDate ?? ""]),
  );
}

export async function buildReportPack(
  workspaceId: number,
  options: { from: string; to: string; sections?: unknown; locale?: string },
  client: SqlClient = requireV3Database(),
): Promise<ReportPack> {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(options.from)
    ? options.from
    : `${israelToday().slice(0, 4)}-01-01`;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(options.to) ? options.to : israelToday();
  const sections = normalizeSections(options.sections ?? [...REPORT_SECTIONS]) ?? [
    ...REPORT_SECTIONS,
  ];
  const builders: Record<ReportSectionId, () => Promise<ReportTable>> = {
    cashflow: () => cashflow(client, workspaceId, from, to),
    budget: () => budget(client, workspaceId, from, to),
    networth: () => networth(client, workspaceId, from, to),
    investments: () => assetsByType(client, workspaceId),
    pension: () => pension(client, workspaceId),
    tax: () => tax(client, workspaceId, to),
    insurance: () => insurance(client, workspaceId),
    goals: () => goals(client, workspaceId),
  };
  const built: ReportTable[] = [];
  for (const id of sections) built.push(await builders[id]());
  return {
    from,
    to: to < from ? from : to,
    locale: options.locale ?? "he",
    generatedAt: israelToday(),
    sections: built,
  };
}

export async function listReportViews(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<ReportSavedView[]> {
  const raw = await getWorkspaceSetting(client, String(workspaceId), VIEWS_KEY);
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

export async function saveReportView(
  workspaceId: number,
  input: unknown,
  client: SqlClient = requireV3Database(),
): Promise<ReportSavedView> {
  const view = normalizeReportView(input);
  if (!view) throw new Error("Invalid report view");
  const views = (await listReportViews(workspaceId, client)).filter((v) => v.id !== view.id);
  views.push(view);
  await setWorkspaceSetting(
    client,
    String(workspaceId),
    VIEWS_KEY,
    JSON.stringify(views.slice(-50)),
  );
  return view;
}

export async function deleteReportView(
  workspaceId: number,
  id: string,
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  const views = await listReportViews(workspaceId, client);
  const next = views.filter((view) => view.id !== id);
  if (next.length === views.length) return false;
  await setWorkspaceSetting(client, String(workspaceId), VIEWS_KEY, JSON.stringify(next));
  return true;
}
