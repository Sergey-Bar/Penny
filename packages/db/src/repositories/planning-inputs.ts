import { isISODate, israelToday } from "@penny/core/dates";
import { netSalary } from "@penny/core/tax";
import { withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

export interface PlanningSource {
  source: "ledger" | "assets" | "tax-ledger" | "override" | "assumption" | "missing";
  asOf: string | null;
}

export interface PlanningValues {
  salary: { grossMonthly: number; creditPoints: number; pensionPct: number; studyPct: number };
  selfProfit: number;
  rent: number;
  capital: { proceeds: number; costBasis: number };
  dividends: number;
  pension: {
    currentBalance: number;
    employeeMonthly: number;
    employerMonthly: number;
    annualReturnPct: number;
    annualFeePct: number;
    years: number;
  };
  retirement: { desiredMonthly: number; annuityYears: number };
  severance: { amount: number; lastMonthlySalary: number; years: number; taxRatePct: number };
  simulation: {
    initial: number;
    monthlyContribution: number;
    years: number;
    expectedAnnualReturnPct: number;
    annualVolatilityPct: number;
    goal: number;
    inflationPct: number;
  };
}

export type PlanningOverrides = {
  [K in keyof PlanningValues]?: PlanningValues[K] extends number
    ? number
    : Partial<PlanningValues[K]>;
};

export interface PlanningInputs {
  asOf: string;
  values: PlanningValues;
  sources: Record<keyof PlanningValues, PlanningSource>;
  missing: string[];
  overrides: PlanningOverrides;
  overrideAsOf: string | null;
  observed: {
    salaryNetMonthly: number;
    salaryMonths: number;
    depositMonthly: number;
    investmentAssets: number;
    spendingMonthly: number;
    spendingCategories: { name: string; monthly: number }[];
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

function estimateGrossFromNet(net: number): number {
  if (!Number.isFinite(net) || net <= 0) return 0;
  let low = 0;
  let high = Math.max(1000, net * 3);
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    const netMid = netSalary({
      grossMonthly: mid,
      creditPoints: 2.25,
      pensionPct: 6,
      studyPct: 2.5,
    }).netMonthly;
    if (netMid < net) low = mid;
    else high = mid;
  }
  return round((low + high) / 2);
}

async function readSettings(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
      [workspaceId, key],
    );
    return row?.value ?? null;
  });
}

export function parsePlanningOverrides(raw: string | null): {
  overrides: PlanningOverrides;
  asOf: string | null;
} {
  if (!raw) return { overrides: {}, asOf: null };
  try {
    const parsed = JSON.parse(raw) as { values?: unknown; asOf?: unknown };
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.values ||
      typeof parsed.values !== "object"
    )
      return { overrides: {}, asOf: null };
    return {
      overrides: sanitizeOverrides(parsed.values as Record<string, unknown>),
      asOf: typeof parsed.asOf === "string" && isISODate(parsed.asOf) ? parsed.asOf : null,
    };
  } catch {
    return { overrides: {}, asOf: null };
  }
}

const num = (value: unknown, min = 0, max = 1_000_000_000): number | undefined => {
  if (value === null || value === undefined || value === "") return undefined;
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(min, Math.min(max, parsed));
};
const r2 = (value: unknown, min = -100, max = 100) => num(value, min, max);

/** Unknown keys are dropped; a bad value keeps the previous auto value instead of a zero. */
export function sanitizeOverrides(input: Record<string, unknown>): PlanningOverrides {
  const output: PlanningOverrides = {};
  const section = (key: string): Record<string, unknown> | null => {
    const value = input[key];
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  };
  const salary = section("salary");
  if (salary) {
    const next: Partial<PlanningValues["salary"]> = {};
    const gross = num(salary.grossMonthly);
    const points = num(salary.creditPoints, 0, 20);
    const pension = r2(salary.pensionPct, 0, 100);
    const study = r2(salary.studyPct, 0, 100);
    if (gross !== undefined) next.grossMonthly = gross;
    if (points !== undefined) next.creditPoints = points;
    if (pension !== undefined) next.pensionPct = pension;
    if (study !== undefined) next.studyPct = study;
    if (Object.keys(next).length) output.salary = next;
  }
  const scalarKeys = ["selfProfit", "rent", "dividends"] as const;
  for (const key of scalarKeys) {
    const value = num(input[key]);
    if (value !== undefined) output[key] = value;
  }
  const capital = section("capital");
  if (capital) {
    const next: Partial<PlanningValues["capital"]> = {};
    const proceeds = num(capital.proceeds);
    const costBasis = num(capital.costBasis);
    if (proceeds !== undefined) next.proceeds = proceeds;
    if (costBasis !== undefined) next.costBasis = costBasis;
    if (Object.keys(next).length) output.capital = next;
  }
  const pension = section("pension");
  if (pension) {
    const next: Partial<PlanningValues["pension"]> = {};
    const balance = num(pension.currentBalance);
    const employee = num(pension.employeeMonthly, 0, 10_000_000);
    const employer = num(pension.employerMonthly, 0, 10_000_000);
    const annualReturnPct = r2(pension.annualReturnPct);
    const annualFeePct = r2(pension.annualFeePct, 0, 100);
    const years = num(pension.years, 0, 80);
    if (balance !== undefined) next.currentBalance = balance;
    if (employee !== undefined) next.employeeMonthly = employee;
    if (employer !== undefined) next.employerMonthly = employer;
    if (annualReturnPct !== undefined) next.annualReturnPct = annualReturnPct;
    if (annualFeePct !== undefined) next.annualFeePct = annualFeePct;
    if (years !== undefined) next.years = years;
    if (Object.keys(next).length) output.pension = next;
  }
  const retirement = section("retirement");
  if (retirement) {
    const next: Partial<PlanningValues["retirement"]> = {};
    const desiredMonthly = num(retirement.desiredMonthly);
    const annuityYears = num(retirement.annuityYears, 0, 80);
    if (desiredMonthly !== undefined) next.desiredMonthly = desiredMonthly;
    if (annuityYears !== undefined) next.annuityYears = annuityYears;
    if (Object.keys(next).length) output.retirement = next;
  }
  const severance = section("severance");
  if (severance) {
    const next: Partial<PlanningValues["severance"]> = {};
    const amount = num(severance.amount);
    const lastMonthlySalary = num(severance.lastMonthlySalary);
    const years = num(severance.years, 0, 80);
    const taxRatePct = r2(severance.taxRatePct, 0, 100);
    if (amount !== undefined) next.amount = amount;
    if (lastMonthlySalary !== undefined) next.lastMonthlySalary = lastMonthlySalary;
    if (years !== undefined) next.years = years;
    if (taxRatePct !== undefined) next.taxRatePct = taxRatePct;
    if (Object.keys(next).length) output.severance = next;
  }
  const simulation = section("simulation");
  if (simulation) {
    const next: Partial<PlanningValues["simulation"]> = {};
    const initial = num(simulation.initial);
    const monthlyContribution = num(simulation.monthlyContribution, 0, 10_000_000);
    const years = num(simulation.years, 0, 80);
    const expectedAnnualReturnPct = r2(simulation.expectedAnnualReturnPct);
    const annualVolatilityPct = r2(simulation.annualVolatilityPct, 0, 100);
    const goal = num(simulation.goal);
    const inflationPct = r2(simulation.inflationPct);
    if (initial !== undefined) next.initial = initial;
    if (monthlyContribution !== undefined) next.monthlyContribution = monthlyContribution;
    if (years !== undefined) next.years = years;
    if (expectedAnnualReturnPct !== undefined)
      next.expectedAnnualReturnPct = expectedAnnualReturnPct;
    if (annualVolatilityPct !== undefined) next.annualVolatilityPct = annualVolatilityPct;
    if (goal !== undefined) next.goal = goal;
    if (inflationPct !== undefined) next.inflationPct = inflationPct;
    if (Object.keys(next).length) output.simulation = next;
  }
  return output;
}

async function loadObserved(
  client: SqlClient,
  workspaceId: string,
  today: string,
): Promise<{
  salaryNetMonthly: number;
  salaryMonths: number;
  rentMonthly: number;
  selfProfitMonthly: number;
  dividendsAnnual: number;
  pensionBalance: number;
  depositMonthly: number;
  investmentAssets: number;
  assetAsOf: string | null;
  lotCost: number;
  lotAsOf: string | null;
  spendingMonthly: number;
  spendingCategories: { name: string; monthly: number }[];
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const salary = await tx.all<{ month: string; total: string }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month, SUM(t.charged_amount)::text AS total
         FROM category_transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.kind = 'income' AND t.status = 'completed'
          AND NOT t.is_excluded AND t.date >= ($2::date - interval '3 months')
          AND (COALESCE(c.name, '') ILIKE '%salary%' OR COALESCE(c.name, '') ILIKE '%משכורת%'
               OR t.description ILIKE '%salary%' OR t.description ILIKE '%משכורת%')
        GROUP BY month ORDER BY month`,
      [workspaceId, today],
    );
    const salaryNetMonthly =
      salary.length > 0
        ? round(
            salary.reduce((sum, row) => sum + Math.max(0, toNumber(row.total)), 0) / salary.length,
          )
        : 0;

    const rent = await tx.all<{ month: string; total: string }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month, SUM(t.charged_amount)::text AS total
         FROM category_transactions t
        WHERE t.workspace_id = $1 AND t.kind = 'income' AND t.status = 'completed'
          AND NOT t.is_excluded AND t.date >= ($2::date - interval '12 months')
          AND (t.description ILIKE '%rent%' OR t.description ILIKE '%שכירות%'
               OR t.description ILIKE '%שכר דירה%')
        GROUP BY month ORDER BY month`,
      [workspaceId, today],
    );
    const rentMonthly =
      rent.length > 0
        ? round(rent.reduce((sum, row) => sum + Math.max(0, toNumber(row.total)), 0) / 12)
        : 0;

    const business = await tx.get<{ income: string | null; expenses: string | null }>(
      `SELECT
         COALESCE(SUM(CASE WHEN t.kind = 'income' THEN t.charged_amount - t.personal_amount ELSE 0 END), 0)::text AS income,
         COALESCE(SUM(CASE WHEN t.kind = 'expense' THEN -(t.charged_amount - t.personal_amount) ELSE 0 END), 0)::text AS expenses
         FROM category_transactions t
         JOIN transactions tx ON tx.id = t.id
        WHERE t.workspace_id = $1 AND t.status = 'completed' AND NOT t.is_excluded
          AND tx.deleted_at IS NULL AND t.date >= ($2::date - interval '12 months')
          AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
          AND t.charged_amount != t.personal_amount`,
      [workspaceId, today],
    );
    const businessAnnual = Math.max(
      0,
      toNumber(business?.income ?? 0) - toNumber(business?.expenses ?? 0),
    );
    const selfProfitMonthly = round(businessAnnual / 12);

    const dividends = await tx.get<{ total: string | null }>(
      `SELECT COALESCE(SUM(gross_ils), 0)::text AS total FROM tax_dividends
        WHERE workspace_id = $1 AND paid_at >= ($2::date - interval '12 months')`,
      [workspaceId, today],
    );
    const dividendsAnnual = round(toNumber(dividends?.total ?? 0));

    const assets = await tx.all<{ type: string; total: string | null; deposit: string | null }>(
      `SELECT type, COALESCE(SUM(manual_value), 0)::text AS total,
              COALESCE(SUM(monthly_deposit), 0)::text AS deposit
         FROM assets WHERE workspace_id = $1 AND NOT is_liability
          AND UPPER(COALESCE(currency, 'ILS')) = 'ILS'
        GROUP BY type`,
      [workspaceId],
    );
    const assetAsOfRow = await tx.get<{ asOf: string | null }>(
      `SELECT MAX(created_at)::date::text AS "asOf" FROM assets WHERE workspace_id = $1`,
      [workspaceId],
    );
    const assetSum = (types: string[]) =>
      assets
        .filter((row) => types.includes(row.type))
        .reduce((sum, row) => sum + toNumber(row.total ?? 0), 0);
    const pensionTypes = ["pension", "study_fund", "provident"];
    const pensionBalance = round(assetSum(pensionTypes));
    const depositMonthly = round(
      assets
        .filter((row) => pensionTypes.includes(row.type))
        .reduce((sum, row) => sum + toNumber(row.deposit ?? 0), 0),
    );
    const investmentAssets = round(assetSum(["stock", "fund", "bond", "crypto", "metal"]));

    const lots = await tx.get<{ cost: string | null; asOf: string | null }>(
      `SELECT COALESCE(SUM(l.cost_ils * GREATEST(0, l.quantity - COALESCE(s.sold, 0)) / l.quantity), 0)::text AS cost,
              MAX(l.acquired_at)::date::text AS "asOf"
         FROM tax_lots l
         LEFT JOIN (SELECT lot_id, SUM(quantity) AS sold FROM tax_sales GROUP BY lot_id) s ON s.lot_id = l.id
        WHERE l.workspace_id = $1`,
      [workspaceId],
    );

    const spending = await tx.all<{ name: string; total: string }>(
      `SELECT COALESCE(c.name, t.description) AS name, SUM(-(t.charged_amount - t.personal_amount))::text AS total
         FROM category_transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.kind = 'expense' AND t.status = 'completed'
          AND NOT t.is_excluded AND t.date >= ($2::date - interval '3 months')
          AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
        GROUP BY COALESCE(c.name, t.description) ORDER BY total DESC LIMIT 12`,
      [workspaceId, today],
    );
    const spendingMonthly = round(spending.reduce((sum, row) => sum + toNumber(row.total), 0) / 3);

    return {
      salaryNetMonthly,
      salaryMonths: salary.length,
      rentMonthly,
      selfProfitMonthly,
      dividendsAnnual,
      pensionBalance,
      depositMonthly,
      investmentAssets,
      assetAsOf: assetAsOfRow?.asOf ?? null,
      lotCost: round(toNumber(lots?.cost ?? 0)),
      lotAsOf: lots?.asOf ?? null,
      spendingMonthly,
      spendingCategories: spending.map((row) => ({
        name: row.name,
        monthly: round(toNumber(row.total) / 3),
      })),
    };
  });
}

const ASSUMPTIONS = {
  creditPoints: 2.25,
  pensionPct: 6,
  studyPct: 2.5,
  annualReturnPct: 5,
  annualFeePct: 0.5,
  years: 20,
  annuityYears: 20,
  taxRatePct: 40,
  simulationYears: 20,
  expectedAnnualReturnPct: 6,
  annualVolatilityPct: 15,
  inflationPct: 2.5,
};

function emptyValues(): PlanningValues {
  return {
    salary: {
      grossMonthly: 0,
      creditPoints: ASSUMPTIONS.creditPoints,
      pensionPct: ASSUMPTIONS.pensionPct,
      studyPct: ASSUMPTIONS.studyPct,
    },
    selfProfit: 0,
    rent: 0,
    capital: { proceeds: 0, costBasis: 0 },
    dividends: 0,
    pension: {
      currentBalance: 0,
      employeeMonthly: 0,
      employerMonthly: 0,
      annualReturnPct: ASSUMPTIONS.annualReturnPct,
      annualFeePct: ASSUMPTIONS.annualFeePct,
      years: ASSUMPTIONS.years,
    },
    retirement: { desiredMonthly: 0, annuityYears: ASSUMPTIONS.annuityYears },
    severance: { amount: 0, lastMonthlySalary: 0, years: 0, taxRatePct: ASSUMPTIONS.taxRatePct },
    simulation: {
      initial: 0,
      monthlyContribution: 0,
      years: ASSUMPTIONS.simulationYears,
      expectedAnnualReturnPct: ASSUMPTIONS.expectedAnnualReturnPct,
      annualVolatilityPct: ASSUMPTIONS.annualVolatilityPct,
      goal: 0,
      inflationPct: ASSUMPTIONS.inflationPct,
    },
  };
}

/** Data behind the planning lab: auto values from the workspace, explicit overrides, and sources. */
export async function getPlanningInputs(
  client: SqlClient,
  workspaceId: string,
  today = israelToday(),
): Promise<PlanningInputs> {
  const rawOverride = await readSettings(client, workspaceId, "planning_profile");
  const { overrides, asOf: overrideAsOf } = parsePlanningOverrides(rawOverride);
  const observed = await loadObserved(client, workspaceId, today);
  const values = emptyValues();
  const sources = {} as Record<keyof PlanningValues, PlanningSource>;

  const salaryGross =
    observed.salaryNetMonthly > 0 ? estimateGrossFromNet(observed.salaryNetMonthly) : 0;
  values.salary = {
    ...values.salary,
    grossMonthly: salaryGross,
    ...(overrides.salary ?? {}),
  };
  sources.salary =
    overrides.salary && Object.keys(overrides.salary).length
      ? { source: "override", asOf: overrideAsOf }
      : observed.salaryMonths > 0
        ? { source: "ledger", asOf: today }
        : { source: "missing", asOf: null };

  values.selfProfit = overrides.selfProfit ?? observed.selfProfitMonthly;
  sources.selfProfit =
    overrides.selfProfit !== undefined
      ? { source: "override", asOf: overrideAsOf }
      : observed.selfProfitMonthly > 0
        ? { source: "ledger", asOf: today }
        : { source: "missing", asOf: null };

  values.rent = overrides.rent ?? observed.rentMonthly;
  sources.rent =
    overrides.rent !== undefined
      ? { source: "override", asOf: overrideAsOf }
      : observed.rentMonthly > 0
        ? { source: "ledger", asOf: today }
        : { source: "missing", asOf: null };

  values.dividends = overrides.dividends ?? observed.dividendsAnnual;
  sources.dividends =
    overrides.dividends !== undefined
      ? { source: "override", asOf: overrideAsOf }
      : observed.dividendsAnnual > 0
        ? { source: "tax-ledger", asOf: today }
        : { source: "missing", asOf: null };

  values.capital = {
    costBasis: overrides.capital?.costBasis ?? observed.lotCost,
    proceeds: overrides.capital?.proceeds ?? observed.investmentAssets,
  };
  sources.capital =
    overrides.capital && Object.keys(overrides.capital).length
      ? { source: "override", asOf: overrideAsOf }
      : observed.lotCost > 0 || observed.investmentAssets > 0
        ? { source: "assets", asOf: observed.lotAsOf ?? observed.assetAsOf }
        : { source: "missing", asOf: null };

  const depositTotal =
    observed.depositMonthly > 0
      ? observed.depositMonthly
      : salaryGross > 0
        ? round(salaryGross * ((values.salary.pensionPct + 6.5) / 100))
        : 0;
  const employeeAuto =
    salaryGross > 0
      ? round(Math.min(depositTotal, salaryGross * (values.salary.pensionPct / 100)))
      : depositTotal;
  values.pension = {
    ...values.pension,
    currentBalance: observed.pensionBalance ?? 0,
    employeeMonthly: employeeAuto,
    employerMonthly: Math.max(0, round(depositTotal - employeeAuto)),
    ...(overrides.pension ?? {}),
  };
  sources.pension =
    overrides.pension && Object.keys(overrides.pension).length
      ? { source: "override", asOf: overrideAsOf }
      : observed.pensionBalance > 0 || depositTotal > 0
        ? { source: "assets", asOf: observed.assetAsOf }
        : { source: "assumption", asOf: null };

  values.retirement = { ...values.retirement, ...(overrides.retirement ?? {}) };
  sources.retirement =
    overrides.retirement && Object.keys(overrides.retirement).length
      ? { source: "override", asOf: overrideAsOf }
      : { source: "assumption", asOf: null };

  values.severance = { ...values.severance, ...(overrides.severance ?? {}) };
  sources.severance =
    overrides.severance && Object.keys(overrides.severance).length
      ? { source: "override", asOf: overrideAsOf }
      : { source: "assumption", asOf: null };

  values.simulation = {
    ...values.simulation,
    initial: observed.investmentAssets + (observed.pensionBalance ?? 0),
    monthlyContribution: depositTotal,
    ...(overrides.simulation ?? {}),
  };
  sources.simulation =
    overrides.simulation && Object.keys(overrides.simulation).length
      ? { source: "override", asOf: overrideAsOf }
      : observed.investmentAssets > 0 || (observed.pensionBalance ?? 0) > 0
        ? { source: "assets", asOf: observed.assetAsOf }
        : { source: "assumption", asOf: null };

  const missing: string[] = [];
  if (values.salary.grossMonthly <= 0) missing.push("salary");
  if (values.retirement.desiredMonthly <= 0) missing.push("retirement.desiredMonthly");
  if (values.severance.amount <= 0) missing.push("severance.amount");
  if ((observed.pensionBalance ?? 0) <= 0) missing.push("pension.currentBalance");
  if (values.simulation.goal <= 0) missing.push("simulation.goal");

  // Keep net worth in the payload for the page's source strip without exposing it twice.
  return {
    asOf: today,
    values,
    sources,
    missing,
    overrides,
    overrideAsOf,
    observed: {
      salaryNetMonthly: observed.salaryNetMonthly,
      salaryMonths: observed.salaryMonths,
      depositMonthly: observed.depositMonthly,
      investmentAssets: observed.investmentAssets,
      spendingMonthly: observed.spendingMonthly,
      spendingCategories: observed.spendingCategories,
    },
  };
}

/** Saves only the fields the user changed; every write leaves a single audit row. */
export async function savePlanningOverrides(
  client: SqlClient,
  workspaceId: string,
  input: Record<string, unknown>,
  asOf = israelToday(),
): Promise<PlanningInputs> {
  const clean = sanitizeOverrides(input);
  await withWorkspace(client, workspaceId, async (tx) => {
    const beforeRaw = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'planning_profile'",
      [workspaceId],
    );
    const before = parsePlanningOverrides(beforeRaw?.value ?? null);
    const next = { values: clean, asOf };
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, 'planning_profile', $2, now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [workspaceId, JSON.stringify(next)],
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'planning.overrides.update', 'planning', 'profile', $2, $3)`,
      [workspaceId, JSON.stringify(before), JSON.stringify(next)],
    );
  });
  return getPlanningInputs(client, workspaceId, asOf);
}
