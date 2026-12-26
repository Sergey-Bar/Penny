import { withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

const roundCents = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  const cents = Math.round(Number((Math.abs(n) * 100).toPrecision(12)));
  return (n < 0 ? -1 : 1) * (cents / 100);
};

const TRIP_LINES = [
  "flights",
  "lodging",
  "food",
  "attractions",
  "insurance",
  "transport",
  "shopping",
  "other",
] as const;

export type TripLine = (typeof TRIP_LINES)[number];

export interface PlanTrip {
  start: string;
  end: string;
  travelers: number;
  lines: Partial<Record<TripLine, number>>;
}

const TRIP_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseTrip(raw: unknown): PlanTrip | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const start = typeof r.start === "string" && TRIP_DATE.test(r.start) ? r.start : null;
  const end = typeof r.end === "string" && TRIP_DATE.test(r.end) ? r.end : null;
  if (!start || !end || end < start) return null;
  const travelers = Number(r.travelers);
  const l = (r.lines ?? {}) as Record<string, unknown>;
  const lines: PlanTrip["lines"] = {};
  for (const key of TRIP_LINES) {
    const n = Number(l[key]);
    if (Number.isFinite(n) && n > 0 && n < 1e8) lines[key] = Math.round(n);
  }
  return {
    start,
    end,
    travelers: Number.isInteger(travelers) && travelers >= 1 && travelers <= 30 ? travelers : 1,
    lines,
  };
}

export type PlanGoalColor = "indigo" | "green" | "amber" | "orange" | "red";

export interface PlanGoal {
  openingSavedAmount: number;
  id: number;
  name: string;
  targetAmount: number;
  targetDate: string;
  savedAmount: number;
  kind: "general" | "vacation";
  trip?: PlanTrip | null;
  actual?: number;
  icon?: string | null;
  color?: PlanGoalColor | null;
  monthly?: number | null;
  dated?: boolean;
}

export interface PlanGoalInput {
  id?: number;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string;
  trip?: PlanTrip | null;
  extra?: Pick<PlanGoal, "icon" | "color" | "monthly" | "dated"> | null;
}

export type PlanPolicyKind =
  | "health"
  | "shaban"
  | "life"
  | "mortgage_life"
  | "disability"
  | "long_term_care"
  | "home"
  | "car"
  | "travel"
  | "other";

export interface PlanPolicy {
  id: number;
  name: string;
  kind: PlanPolicyKind;
  provider: string | null;
  monthlyPremium: number;
  renewalMonth: string | null;
  insured: string | null;
}

export interface PlanPolicyInput {
  id?: number;
  name: string;
  kind: PlanPolicyKind;
  provider: string | null;
  monthlyPremium: number;
  renewalMonth?: string | null;
  insured?: string | null;
}

/** Whether the workspace has any transaction, used to pick the first Home style. */
export async function workspaceHasTransactions(
  client: SqlClient,
  workspaceId: string,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ has: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM transactions WHERE workspace_id = $1 LIMIT 1) AS has",
      [workspaceId],
    );
    return row?.has === true;
  });
}

async function tripActual(
  tx: SqlClient,
  workspaceId: string,
  start: string,
  end: string,
): Promise<number> {
  const row = await tx.get<{ total: string }>(
    `SELECT COALESCE(SUM(t.spend), 0)::text AS total
       FROM v_spend_rows t JOIN categories c ON c.id = t.category_id
      WHERE t.workspace_id = $1 AND t.date BETWEEN $2::date AND $3::date
        AND (c.name = 'Travel' OR c.parent_id IN (SELECT id FROM categories WHERE workspace_id = $1 AND name = 'Travel'))`,
    [workspaceId, start, end],
  );
  return Math.max(0, roundCents(toNumber(row?.total ?? 0)));
}

export async function listPlanGoals(
  client: SqlClient,
  workspaceId: string,
): Promise<PlanGoal[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      kind: "general" | "vacation";
      details: string | null;
      targetAmount: string;
      targetDate: string;
      openingSavedAmount: string;
      savedAmount: string;
    }>(
      `SELECT g.id::text AS id, g.name, COALESCE(g.kind, 'general') AS kind, g.details,
              g.target_amount::text AS "targetAmount",
              to_char(g.target_date, 'YYYY-MM') AS "targetDate",
              g.saved_amount::text AS "openingSavedAmount",
              (g.saved_amount + COALESCE((SELECT SUM(l.contribution) FROM goal_links l
                 JOIN transactions t ON t.id = l.transaction_id
                WHERE l.goal_id = g.id AND NOT t.is_excluded AND t.deleted_at IS NULL
                  AND t.kind = 'transfer' AND t.status = 'completed'), 0))::text AS "savedAmount"
         FROM goals g
        WHERE g.workspace_id = $1
        ORDER BY g.target_date`,
      [workspaceId],
    );
    const out: PlanGoal[] = [];
    for (const row of rows) {
      const goal: PlanGoal = {
        id: toNumber(row.id),
        name: row.name,
        kind: row.kind,
        targetAmount: toNumber(row.targetAmount),
        targetDate: row.targetDate,
        openingSavedAmount: toNumber(row.openingSavedAmount),
        savedAmount: roundCents(toNumber(row.savedAmount)),
      };
      if (goal.kind !== "vacation") {
        let extra: Record<string, unknown> = {};
        try {
          extra = (JSON.parse(row.details ?? "{}") ?? {}) as Record<string, unknown>;
        } catch {
          /* bad JSON: no extras */
        }
        out.push({ ...extra, ...goal });
        continue;
      }
      let trip: PlanTrip | null = null;
      try {
        trip = parseTrip(JSON.parse(row.details ?? "null"));
      } catch {
        /* bad JSON: plain goal */
      }
      out.push({
        ...goal,
        trip,
        actual: trip ? await tripActual(tx, workspaceId, trip.start, trip.end) : 0,
      });
    }
    return out;
  });
}

export async function upsertPlanGoal(
  client: SqlClient,
  workspaceId: string,
  goal: PlanGoalInput,
): Promise<boolean> {
  const kind = goal.trip ? "vacation" : "general";
  const details = goal.trip
    ? JSON.stringify(goal.trip)
    : goal.extra
      ? JSON.stringify(goal.extra)
      : null;
  const targetDate = /^\d{4}-\d{2}$/.test(goal.targetDate)
    ? `${goal.targetDate}-01`
    : goal.targetDate;
  return withWorkspace(client, workspaceId, async (tx) => {
    if (goal.id) {
      const result = await tx.query(
        `UPDATE goals
            SET name = $3, target_amount = $4, target_date = $5::date, saved_amount = $6,
                kind = $7, details = $8
          WHERE workspace_id = $1 AND id = $2`,
        [
          workspaceId,
          goal.id,
          goal.name,
          goal.targetAmount,
          targetDate,
          goal.savedAmount,
          kind,
          details,
        ],
      );
      return (result.rowCount ?? 0) > 0;
    }
    await tx.query(
      `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount, kind, details)
       VALUES ($1, $2, $3, $4::date, $5, $6, $7)`,
      [
        workspaceId,
        goal.name,
        goal.targetAmount,
        targetDate,
        goal.savedAmount,
        kind,
        details,
      ],
    );
    return true;
  });
}

export async function listPlanPolicies(
  client: SqlClient,
  workspaceId: string,
): Promise<PlanPolicy[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      kind: PlanPolicyKind;
      provider: string | null;
      monthlyPremium: string;
      renewalMonth: string | null;
      insured: string | null;
    }>(
      `SELECT id::text AS id, name, kind, provider,
              monthly_premium::text AS "monthlyPremium",
              renewal_month AS "renewalMonth", insured
         FROM insurance_policies
        WHERE workspace_id = $1
        ORDER BY renewal_month IS NULL, renewal_month, kind, name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: toNumber(row.id),
      name: row.name,
      kind: row.kind,
      provider: row.provider,
      monthlyPremium: toNumber(row.monthlyPremium),
      renewalMonth: row.renewalMonth,
      insured: row.insured,
    }));
  });
}

export async function upsertPlanPolicy(
  client: SqlClient,
  workspaceId: string,
  policy: PlanPolicyInput,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    if (policy.id) {
      const result = await tx.query(
        `UPDATE insurance_policies
            SET name = $3, kind = $4, provider = $5, monthly_premium = $6,
                renewal_month = $7, insured = $8
          WHERE workspace_id = $1 AND id = $2`,
        [
          workspaceId,
          policy.id,
          policy.name,
          policy.kind,
          policy.provider,
          policy.monthlyPremium,
          policy.renewalMonth ?? null,
          policy.insured ?? null,
        ],
      );
      return (result.rowCount ?? 0) > 0;
    }
    await tx.query(
      `INSERT INTO insurance_policies
         (workspace_id, name, kind, provider, monthly_premium, renewal_month, insured)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        workspaceId,
        policy.name,
        policy.kind,
        policy.provider,
        policy.monthlyPremium,
        policy.renewalMonth ?? null,
        policy.insured ?? null,
      ],
    );
    return true;
  });
}

/** Deletes a goal or policy by id. The table is fixed by the caller's union, never input text. */
export async function deletePlanRow(
  client: SqlClient,
  workspaceId: string,
  table: "goals" | "insurance_policies",
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const sql =
      table === "goals"
        ? "DELETE FROM goals WHERE workspace_id = $1 AND id = $2"
        : "DELETE FROM insurance_policies WHERE workspace_id = $1 AND id = $2";
    const result = await tx.query(sql, [workspaceId, id]);
    return (result.rowCount ?? 0) > 0;
  });
}

export async function saveManualNetWorth(
  client: SqlClient,
  workspaceId: string,
  date: string,
  netWorth: number,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO net_worth_manual (workspace_id, date, net_worth)
       VALUES ($1, $2::date, $3)
       ON CONFLICT (workspace_id, date) DO UPDATE SET net_worth = EXCLUDED.net_worth`,
      [workspaceId, date, netWorth],
    );
  });
}

export async function deleteManualNetWorth(
  client: SqlClient,
  workspaceId: string,
  date: string,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      "DELETE FROM net_worth_manual WHERE workspace_id = $1 AND date = $2::date",
      [workspaceId, date],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function getPlanView(
  client: SqlClient,
  workspaceId: string,
  profile: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM synced_preferences WHERE workspace_id = $1 AND profile = $2 AND key = 'plan-view'",
      [workspaceId, profile],
    );
    return row?.value ?? null;
  });
}

export async function savePlanView(
  client: SqlClient,
  workspaceId: string,
  profile: string,
  value: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO synced_preferences (workspace_id, profile, key, value, revision)
       VALUES ($1, $2, 'plan-view', $3, 1)
       ON CONFLICT (workspace_id, profile, key) DO UPDATE SET
         value = EXCLUDED.value,
         revision = synced_preferences.revision + 1,
         updated_at = now()`,
      [workspaceId, profile, value],
    );
  });
}

export interface GoalAccountShare {
  accountId: number;
  name: string;
  sharePct: number;
  balance: number;
  asOf: string;
  source: "balance" | "transactions";
}

export interface GoalProgress {
  targetAmount: number;
  savedByShares: number;
  progressPct: number;
  asOf: string | null;
  accounts: GoalAccountShare[];
}

async function accountBalance(
  tx: SqlClient,
  workspaceId: string,
  accountId: number,
): Promise<{ balance: number; asOf: string; source: "balance" | "transactions" }> {
  const linked = await tx.get<{ balance: string; asOf: string }>(
    `SELECT balance::text AS balance,
            COALESCE(
              to_char(as_of, 'YYYY-MM-DD'),
              to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
              ''
            ) AS "asOf"
       FROM account_balances
      WHERE workspace_id = $1 AND account_id = $2
      ORDER BY COALESCE(as_of, (updated_at AT TIME ZONE 'UTC')::date) DESC, updated_at DESC
      LIMIT 1`,
    [workspaceId, accountId],
  );
  if (linked)
    return { balance: toNumber(linked.balance), asOf: linked.asOf ?? "", source: "balance" };
  const row = await tx.get<{ balance: string; asOf: string }>(
    `SELECT COALESCE(SUM(charged_amount), 0)::text AS balance,
            COALESCE(MAX(date)::text, '') AS "asOf"
       FROM transactions
      WHERE workspace_id = $1 AND account_id = $2 AND status = 'completed'
        AND NOT is_excluded AND deleted_at IS NULL`,
    [workspaceId, accountId],
  );
  return {
    balance: toNumber(row?.balance ?? 0),
    asOf: row?.asOf ?? "",
    source: "transactions",
  };
}

export async function listGoalAccountShares(
  client: SqlClient,
  workspaceId: string,
  goalId: number,
): Promise<GoalAccountShare[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ accountId: string; name: string; sharePct: string }>(
      `SELECT l.account_id::text AS "accountId",
              COALESCE(a.label, a.number, '') AS name,
              l.share_pct::text AS "sharePct"
         FROM goal_account_links l JOIN accounts a ON a.id = l.account_id
        WHERE l.goal_id = $1 AND a.workspace_id = $2
        ORDER BY l.share_pct DESC, l.account_id`,
      [goalId, workspaceId],
    );
    const out: GoalAccountShare[] = [];
    for (const row of rows) {
      const accountId = toNumber(row.accountId);
      const balance = await accountBalance(tx, workspaceId, accountId);
      out.push({
        accountId,
        name: row.name,
        sharePct: toNumber(row.sharePct),
        ...balance,
      });
    }
    return out;
  });
}

/** Replaces a goal's links. The DB trigger is the final guard; this validates before any write. */
export async function setGoalAccountShares(
  client: SqlClient,
  workspaceId: string,
  goalId: number,
  shares: { accountId: number; sharePct: number }[],
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const goal = await tx.get(
      "SELECT 1 FROM goals WHERE workspace_id = $1 AND id = $2",
      [workspaceId, goalId],
    );
    if (!goal) return false;
    const clean = shares
      .map((share) => ({
        accountId: Number(share.accountId),
        sharePct: Number(share.sharePct),
      }))
      .filter(
        (share) =>
          Number.isSafeInteger(share.accountId) &&
          share.accountId > 0 &&
          Number.isFinite(share.sharePct) &&
          share.sharePct > 0 &&
          share.sharePct <= 100,
      );
    if (clean.length !== shares.length) return false;
    for (const share of clean) {
      const account = await tx.get(
        "SELECT 1 FROM accounts WHERE workspace_id = $1 AND id = $2",
        [workspaceId, share.accountId],
      );
      if (!account) return false;
    }
    const accountIds = [...new Set(clean.map((share) => share.accountId))];
    for (const accountId of accountIds) {
      const others = await tx.get<{ total: string }>(
        `SELECT COALESCE(SUM(share_pct), 0)::text AS total
           FROM goal_account_links
          WHERE account_id = $1 AND goal_id <> $2`,
        [accountId, goalId],
      );
      const goalTotal = clean
        .filter((share) => share.accountId === accountId)
        .reduce((sum, share) => sum + share.sharePct, 0);
      if (toNumber(others?.total ?? 0) + goalTotal > 100.0001) return false;
    }
    await tx.query("DELETE FROM goal_account_links WHERE goal_id = $1", [goalId]);
    for (const share of clean) {
      await tx.query(
        "INSERT INTO goal_account_links (goal_id, account_id, share_pct) VALUES ($1, $2, $3)",
        [goalId, share.accountId, share.sharePct],
      );
    }
    return true;
  });
}

export async function goalProgress(
  client: SqlClient,
  workspaceId: string,
  goal: { id: number; targetAmount: number },
): Promise<GoalProgress> {
  const accounts = await listGoalAccountShares(client, workspaceId, goal.id);
  const savedByShares =
    Math.round(
      accounts.reduce((sum, account) => sum + account.balance * (account.sharePct / 100), 0) *
        100,
    ) / 100;
  return {
    targetAmount: goal.targetAmount,
    savedByShares,
    progressPct:
      goal.targetAmount > 0 ? Math.min(100, (savedByShares / goal.targetAmount) * 100) : 0,
    asOf: accounts.reduce<string | null>(
      (latest, account) => (!latest || account.asOf > latest ? account.asOf : latest),
      null,
    ),
    accounts,
  };
}

/**
 * Median monthly contribution over the last six complete months. Fewer than six complete months of
 * history returns null ("no pace"); it never turns a missing month into zero.
 */
export async function goalPace(
  client: SqlClient,
  workspaceId: string,
  goalId: number,
  today: string,
): Promise<number | null> {
  const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  const months: string[] = [];
  for (let i = 6; i >= 1; i--) {
    const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - i, 1));
    months.push(date.toISOString().slice(0, 7));
  }
  const earliest = `${months[0]}-01`;
  const monthStart = `${today.slice(0, 7)}-01`;
  return withWorkspace(client, workspaceId, async (tx) => {
    const oldest = await tx.get<{ oldest: string | null }>(
      `SELECT MIN(t.date)::text AS oldest
         FROM goal_links l JOIN transactions t ON t.id = l.transaction_id
        WHERE l.goal_id = $1 AND t.workspace_id = $2 AND t.status = 'completed'`,
      [goalId, workspaceId],
    );
    if (!oldest?.oldest || oldest.oldest.slice(0, 7) > months[0]) return null;
    const rows = await tx.all<{ month: string; total: string }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month, SUM(l.contribution)::text AS total
         FROM goal_links l JOIN transactions t ON t.id = l.transaction_id
        WHERE l.goal_id = $1 AND t.workspace_id = $2 AND t.status = 'completed'
          AND t.date >= $3::date AND t.date < $4::date
        GROUP BY to_char(t.date, 'YYYY-MM')`,
      [goalId, workspaceId, earliest, monthStart],
    );
    const byMonth = new Map(rows.map((row) => [row.month, toNumber(row.total)]));
    const values = months.map((month) => byMonth.get(month) ?? 0).sort((a, b) => a - b);
    return Math.round(((values[3] + values[2]) / 2) * 100) / 100;
  });
}
