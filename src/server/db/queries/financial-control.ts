import "server-only";

import {
  applyAutomaticGoalRules as applyAutomaticGoalRulesPg,
  getWorkspaceSetting,
  inWorkspace,
  listCommitmentsPg,
  type SqlClient,
} from "@penny/db";
import { roundSums } from "@/lib/money";
import { ApiError } from "@/server/lib/api-error";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { requireV3Database } from "@/server/v3/db";
import { israelToday } from "@/server/lib/date-utils";
import { shiftMonth } from "@/lib/recap";
import { monthDay } from "@/lib/balance-forecast";
import {
  validDay,
  type Commitment,
  type ControlPayload,
  type GoalRule,
  type GoalLink,
  type QualityFinding,
} from "@/lib/financial-control";

const num = (raw: unknown): number => Number(raw ?? 0);

async function commitmentsIn(tx: SqlClient, ws: number): Promise<Commitment[]> {
  const rows = await listCommitmentsPg(tx, String(ws));
  return rows.map((c) => ({
    ...c,
    cadence: c.cadence as Commitment["cadence"],
    source: c.source as Commitment["source"],
    status: c.status as Commitment["status"],
  }));
}

export async function listCommitments(ws: number): Promise<Commitment[]> {
  const db = requireV3Database();
  return inWorkspace(db, ws, (tx) => commitmentsIn(tx, ws));
}

async function reserveIn(tx: SqlClient, ws: number): Promise<number> {
  const raw = await getWorkspaceSetting(tx, String(ws), "cash_reserve");
  const n = Number(raw ?? 0);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export async function cashReserve(ws: number): Promise<number> {
  const db = requireV3Database();
  return inWorkspace(db, ws, (tx) => reserveIn(tx, ws));
}

async function goalLinks(tx: SqlClient, ws: number): Promise<GoalLink[]> {
  const rows = await tx.all<{
    transactionId: number;
    goalId: number;
    contribution: string;
    description: string;
    date: string;
  }>(
    `SELECT l.transaction_id::int AS "transactionId", l.goal_id::int AS "goalId",
            l.contribution::text AS contribution, t.description,
            to_char(t.date, 'YYYY-MM-DD') AS date
       FROM goal_links l JOIN transactions t ON t.id = l.transaction_id
      WHERE t.workspace_id = $1 ORDER BY t.date DESC`,
    [ws],
  );
  return rows.map((row) => ({
    transactionId: Number(row.transactionId),
    goalId: Number(row.goalId),
    contribution: num(row.contribution),
    description: row.description,
    date: row.date,
  }));
}

async function goalRules(tx: SqlClient, ws: number): Promise<GoalRule[]> {
  const rows = await tx.all<{
    id: number;
    goalId: number;
    account: string;
    description: string;
    direction: number;
    fromDate: string;
    enabled: boolean;
    automatic: boolean;
    transactionSign: number;
  }>(
    `SELECT id::int AS id, goal_id::int AS "goalId", account, description, direction,
            to_char(from_date, 'YYYY-MM-DD') AS "fromDate", enabled, automatic,
            transaction_sign::int AS "transactionSign"
       FROM goal_rules WHERE workspace_id = $1 ORDER BY id DESC`,
    [ws],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    goalId: Number(row.goalId),
    account: row.account,
    description: row.description,
    direction: Number(row.direction),
    fromDate: row.fromDate,
    enabled: row.enabled ? 1 : 0,
    automatic: row.automatic ? 1 : 0,
    transactionSign: Number(row.transactionSign),
  }));
}

export async function controlPayload(
  ws: number,
  month = israelToday().slice(0, 7),
): Promise<ControlPayload> {
  const db = requireV3Database();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ApiError("Invalid month", 400);
  return inWorkspace(db, ws, async (tx) => {
    const today = israelToday();
    const previousMonth = shiftMonth(month, -1);
    const day = month === today.slice(0, 7) ? Number(today.slice(8)) : 31;
    const end = (m: string) => monthDay(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, day);
    const aggregate = async (m: string) =>
      roundSums(
        (
          await tx.all<{ categoryId: number; name: string; amount: string }>(
            `SELECT COALESCE(t.category_id, 0)::int AS "categoryId",
                    COALESCE(c.name, 'Uncategorized') AS name,
                    SUM(-t.personal_amount)::text AS amount
               FROM category_transactions t
               LEFT JOIN transactions tx ON tx.id = t.id
               LEFT JOIN categories c ON c.id = t.category_id
              WHERE t.workspace_id = $1 AND t.kind = 'expense' AND t.status = 'completed'
                AND NOT t.is_excluded AND tx.deleted_at IS NULL
                AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
                AND t.date::text BETWEEN $2 AND $3
              GROUP BY t.category_id, c.name`,
            [ws, `${m}-01`, end(m)],
          )
        ).map((row) => ({
          categoryId: Number(row.categoryId),
          name: row.name,
          amount: num(row.amount),
        })),
        "amount",
      );
    const current = await aggregate(month);
    const previous = await aggregate(previousMonth);
    const ids = new Set([...current, ...previous].map((c) => c.categoryId));
    const drivers = [...ids]
      .map((id) => {
        const a = current.find((c) => c.categoryId === id);
        const b = previous.find((c) => c.categoryId === id);
        return {
          categoryId: id,
          name: a?.name ?? b!.name,
          current: a?.amount ?? 0,
          previous: b?.amount ?? 0,
          delta: (a?.amount ?? 0) - (b?.amount ?? 0),
        };
      })
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const quality: QualityFinding[] = [];
    const count = async (sql: string): Promise<number> => {
      const row = await tx.get<{ n: number }>(sql, [ws]);
      return Number(row?.n ?? 0);
    };
    const duplicate = await count(
      `SELECT COUNT(*)::int AS n FROM (
         SELECT date, description, charged_amount, account_number, provider
           FROM transactions
          WHERE workspace_id = $1 AND status = 'completed' AND NOT is_excluded
          GROUP BY date, description, charged_amount, account_number, provider
         HAVING COUNT(*) > 1
       ) sub`,
    );
    if (duplicate)
      quality.push({
        key: "duplicates",
        severity: "review",
        title: "תנועות דומות",
        detail: "אותו בית עסק, חשבון, יום וסכום. ייתכן שמדובר ברכישות נפרדות — לא מחקנו דבר.",
        href: "/transactions",
        count: duplicate,
      });
    const missing = await count(
      `SELECT COUNT(*)::int AS n FROM bank_credentials b
        WHERE b.workspace_id = $1
          AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.credential_id = b.id)`,
    );
    if (missing)
      quality.push({
        key: "missing",
        severity: "missing",
        title: "חיבורים ללא תנועות",
        detail: "בדקו שהחשבון חובר וסונכרן, או ייבאו דוח.",
        href: "/settings/connections",
        count: missing,
      });
    const stale = await count(
      `SELECT COUNT(*)::int AS n FROM account_balances
        WHERE workspace_id = $1 AND updated_at < now() - interval '2 days'`,
    );
    if (stale)
      quality.push({
        key: "stale",
        severity: "missing",
        title: "יתרות שלא עודכנו ביומיים האחרונים",
        detail: "סכום פנוי ותחזיות עשויים להשתנות אחרי סנכרון.",
        href: "/settings/connections",
        count: stale,
      });
    const refunds = await count(
      `SELECT COUNT(*)::int AS n FROM transactions
        WHERE workspace_id = $1 AND charged_amount > 0 AND kind = 'expense'
          AND NOT is_excluded`,
    );
    if (refunds)
      quality.push({
        key: "refunds",
        severity: "review",
        title: "זיכויים והחזרים",
        detail:
          "בדקו את שיוך הקטגוריה ואת הקשר לרכישה. אין לשנות החזר להכנסה רק בגלל הסימן החיובי.",
        href: "/transactions",
        count: refunds,
      });
    const settlement = await count(
      `SELECT COUNT(*)::int AS n FROM transactions
        WHERE workspace_id = $1 AND kind = 'expense' AND NOT is_excluded
          AND (description LIKE '%חיוב כרטיס%' OR description LIKE '%פרעון כרטיס%' OR description LIKE '%פירעון כרטיס%')`,
    );
    if (settlement)
      quality.push({
        key: "settlement",
        severity: "review",
        title: "חיובי כרטיס שעשויים להיספר פעמיים",
        detail: "אם רכישות הכרטיס כבר מופיעות, בדקו אם החיוב בבנק צריך להיות מסומן כהעברה.",
        href: "/transactions",
        count: settlement,
      });
    const participants = await tx.all<{ id: number; name: string }>(
      `SELECT id::int AS id, name FROM app_users
        WHERE NOT disabled
          AND (is_admin OR id IN (SELECT user_id FROM workspace_members WHERE workspace_id = $1))`,
      [ws],
    );
    const taskRows = await tx.all<{
      transactionId: number;
      userId: number;
      name: string;
      description: string;
      done: boolean;
    }>(
      `SELECT k.transaction_id::int AS "transactionId", k.user_id::int AS "userId",
              u.name, t.description, k.done
         FROM transaction_tasks k
         JOIN transactions t ON t.id = k.transaction_id
         JOIN app_users u ON u.id = k.user_id
        WHERE t.workspace_id = $1
        ORDER BY k.done, k.updated_at DESC`,
      [ws],
    );
    const auditRows = await tx.all<{
      id: number;
      action: string;
      createdAt: string;
      actorName: string | null;
    }>(
      `SELECT a.id::int AS id, a.action,
              to_char(a.created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
              u.name AS "actorName"
         FROM control_audit a LEFT JOIN app_users u ON u.id = a.actor_id
        WHERE a.workspace_id = $1 ORDER BY a.id DESC LIMIT 30`,
      [ws],
    );
    return {
      participants: participants.map((p) => ({ id: Number(p.id), name: p.name })),
      tasks: taskRows.map((t) => ({
        transactionId: Number(t.transactionId),
        userId: Number(t.userId),
        name: t.name,
        description: t.description,
        done: t.done ? 1 : 0,
      })),
      commitments: await commitmentsIn(tx, ws),
      links: await goalLinks(tx, ws),
      rules: await goalRules(tx, ws),
      reserve: await reserveIn(tx, ws),
      quality,
      drivers,
      month,
      previousMonth,
      audit: auditRows.map((a) => ({
        id: Number(a.id),
        action: a.action,
        createdAt: a.createdAt,
        actorName: a.actorName,
      })),
    };
  });
}

async function previewRuleIn(
  tx: SqlClient,
  ws: number,
  rule: Pick<
    GoalRule,
    "account" | "description" | "direction" | "fromDate" | "goalId" | "transactionSign"
  >,
): Promise<GoalLink[]> {
  const goal = await tx.get("SELECT 1 FROM goals WHERE workspace_id = $1 AND id = $2", [
    ws,
    rule.goalId,
  ]);
  if (!goal) throw new ApiError("Goal not found", 404);
  if (
    !validDay(rule.fromDate) ||
    !rule.account ||
    !rule.description.trim() ||
    ![1, -1].includes(rule.direction)
  )
    throw new ApiError("Invalid rule", 400);
  const rows = await tx.all<{
    transactionId: number;
    description: string;
    date: string;
    contribution: string;
    goalId: number;
  }>(
    `SELECT t.id::int AS "transactionId", t.description,
            to_char(t.date, 'YYYY-MM-DD') AS date,
            (ABS(t.charged_amount) * $2::numeric)::text AS contribution,
            $3::int AS "goalId"
       FROM transactions t
      WHERE t.workspace_id = $1 AND t.account_number = $4
        AND strpos(lower(t.description), lower($5)) > 0
        AND t.date::text >= $6
        AND t.charged_amount * $7::numeric > 0
        AND t.kind = 'transfer' AND t.status = 'completed' AND NOT t.is_excluded
        AND t.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM goal_links l WHERE l.transaction_id = t.id)
      ORDER BY t.date DESC LIMIT 201`,
    [
      ws,
      rule.direction,
      rule.goalId,
      rule.account,
      rule.description,
      rule.fromDate,
      rule.transactionSign === 1 ? 1 : -1,
    ],
  );
  return rows.map((row) => ({
    transactionId: Number(row.transactionId),
    description: row.description,
    date: row.date,
    contribution: num(row.contribution),
    goalId: Number(row.goalId),
  }));
}

export async function previewGoalRule(
  ws: number,
  rule: Pick<
    GoalRule,
    "account" | "description" | "direction" | "fromDate" | "goalId" | "transactionSign"
  >,
): Promise<GoalLink[]> {
  const db = requireV3Database();
  return inWorkspace(db, ws, (tx) => previewRuleIn(tx, ws, rule));
}

export async function controlCommand(
  ws: number,
  body: Record<string, unknown>,
  actorId: number | null = null,
): Promise<Record<string, unknown>> {
  const db = requireV3Database();
  const action = body.action;
  const number = (x: unknown) => {
    if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || x >= 1e10)
      throw new ApiError("Invalid amount", 400);
    return x;
  };
  return inWorkspace(db, ws, async (tx) => {
    const audit = async (before: unknown, after: unknown): Promise<number> => {
      const row = await tx.get<{ id: number }>(
        `INSERT INTO control_audit (workspace_id, action, before_json, after_json, actor_id)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5) RETURNING id::int AS id`,
        [ws, String(action), JSON.stringify(before), JSON.stringify(after), actorId],
      );
      return Number(row?.id ?? 0);
    };
    if (action === "assign") {
      const txnId = safePositiveInt(body.transactionId);
      const userId = safePositiveInt(body.userId);
      if (
        txnId == null ||
        userId == null ||
        !(await tx.get("SELECT 1 FROM transactions WHERE workspace_id = $1 AND id = $2", [
          ws,
          txnId,
        ])) ||
        !(await tx.get(
          `SELECT 1 FROM app_users
            WHERE id = $1 AND NOT disabled
              AND (is_admin OR id IN (SELECT user_id FROM workspace_members WHERE workspace_id = $2))`,
          [userId, ws],
        ))
      )
        throw new ApiError("Invalid assignment", 400);
      const before =
        (await tx.get<Record<string, unknown>>(
          "SELECT * FROM transaction_tasks WHERE transaction_id = $1",
          [txnId],
        )) ?? null;
      await tx.query(
        `INSERT INTO transaction_tasks (transaction_id, user_id, done)
         VALUES ($1, $2, $3)
         ON CONFLICT (transaction_id) DO UPDATE SET
           user_id = EXCLUDED.user_id, done = EXCLUDED.done, updated_at = now()`,
        [txnId, userId, body.done === true],
      );
      await audit(before, {
        transactionId: txnId,
        userId,
        done: body.done === true,
      });
      return { success: true };
    }
    if (action === "reserve") {
      const amount = number(body.amount);
      const before = await reserveIn(tx, ws);
      await tx.query(
        `INSERT INTO workspace_settings (workspace_id, key, value)
         VALUES ($1, 'cash_reserve', $2)
         ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [ws, String(amount)],
      );
      await audit(before, amount);
      return { success: true };
    }
    if (action === "commitment") {
      const item = body.item as Commitment;
      if (
        !item ||
        typeof item.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 80 ||
        !validDay(item.nextDate) ||
        !["once", "monthly", "yearly"].includes(item.cadence) ||
        !["bank", "card"].includes(item.source) ||
        !["active", "cancelled"].includes(item.status) ||
        (item.trialEnd != null && !validDay(item.trialEnd))
      )
        throw new ApiError("Invalid commitment", 400);
      number(item.amount);
      const before = item.id
        ? ((await commitmentsIn(tx, ws)).find((c) => c.id === item.id) ?? null)
        : null;
      if (item.id && !before) throw new ApiError("Not found", 404);
      if (before)
        await tx.query(
          `UPDATE commitments
              SET name = $1, amount = $2, next_date = $3::date, cadence = $4, source = $5,
                  status = $6, trial_end = $7, previous_amount = $8, updated_at = now()
            WHERE workspace_id = $9 AND id = $10`,
          [
            item.name.trim(),
            item.amount,
            item.nextDate,
            item.cadence,
            item.source,
            item.status,
            item.trialEnd,
            before.amount !== item.amount ? before.amount : before.previousAmount,
            ws,
            item.id,
          ],
        );
      else
        await tx.query(
          `INSERT INTO commitments
             (workspace_id, name, amount, next_date, cadence, source, status, trial_end, series_key)
           VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9)`,
          [
            ws,
            item.name.trim(),
            item.amount,
            item.nextDate,
            item.cadence,
            item.source,
            item.status,
            item.trialEnd,
            typeof item.seriesKey === "string" ? item.seriesKey.slice(0, 300) : null,
          ],
        );
      await audit(before, item);
      return { success: true };
    }
    if (action === "link") {
      const id = safePositiveInt(body.transactionId);
      const goal = safePositiveInt(body.goalId);
      const contribution = finiteNumber(body.contribution);
      if (id == null || goal == null || contribution == null)
        throw new ApiError(
          "Link a completed transfer and an amount no larger than the transfer",
          400,
        );
      const txn = await tx.get<{ charged_amount: number; kind: string; status: string }>(
        `SELECT charged_amount::float8 AS charged_amount, kind, status
           FROM transactions WHERE workspace_id = $1 AND id = $2`,
        [ws, id],
      );
      if (
        !txn ||
        txn.kind !== "transfer" ||
        txn.status !== "completed" ||
        !Number.isFinite(contribution) ||
        Math.abs(contribution) > Math.abs(num(txn.charged_amount)) ||
        contribution === 0 ||
        !(await tx.get("SELECT 1 FROM goals WHERE workspace_id = $1 AND id = $2", [ws, goal]))
      )
        throw new ApiError(
          "Link a completed transfer and an amount no larger than the transfer",
          400,
        );
      const before = (await goalLinks(tx, ws)).find((l) => l.transactionId === id) ?? null;
      await tx.query(
        `INSERT INTO goal_links (transaction_id, goal_id, contribution)
         VALUES ($1, $2, $3)
         ON CONFLICT (transaction_id) DO UPDATE SET
           goal_id = EXCLUDED.goal_id, contribution = EXCLUDED.contribution`,
        [id, goal, contribution],
      );
      await audit(before, { transactionId: id, goalId: goal, contribution });
      return { success: true };
    }
    if (action === "unlink") {
      const before = (await goalLinks(tx, ws)).find((l) => l.transactionId === body.transactionId);
      if (!before) throw new ApiError("Not found", 404);
      await tx.query("DELETE FROM goal_links WHERE transaction_id = $1", [before.transactionId]);
      await audit(before, null);
      return { success: true };
    }
    if (action === "rule-preview" || action === "rule-save" || action === "rule-apply") {
      const rule = body.rule as GoalRule;
      const matches = await previewRuleIn(tx, ws, rule);
      if (action === "rule-preview") return { matches };
      if (matches.length > 200)
        throw new ApiError("Narrow the date range to 200 transfers or fewer", 400);
      if (action === "rule-save") {
        await tx.query(
          `INSERT INTO goal_rules
             (workspace_id, goal_id, account, description, direction, from_date, automatic, transaction_sign)
           VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8)`,
          [
            ws,
            rule.goalId,
            rule.account,
            rule.description,
            rule.direction,
            body.automatic === true && rule.fromDate < israelToday()
              ? israelToday()
              : rule.fromDate,
            body.automatic === true,
            rule.transactionSign === 1 ? 1 : -1,
          ],
        );
        await audit(null, rule);
        return { success: true };
      }
      if (
        !Array.isArray(body.expectedIds) ||
        JSON.stringify(matches.map((m) => m.transactionId)) !== JSON.stringify(body.expectedIds)
      )
        throw new ApiError("Preview changed. Preview again before applying.", 409);
      for (const m of matches)
        await tx.query(
          "INSERT INTO goal_links (transaction_id, goal_id, contribution) VALUES ($1, $2, $3)",
          [m.transactionId, m.goalId, m.contribution],
        );
      const undoId = await audit([], matches);
      return { success: true, undoId };
    }
    if (action === "rule-toggle") {
      const before = (await goalRules(tx, ws)).find((r) => r.id === body.id);
      if (!before) throw new ApiError("Not found", 404);
      await tx.query("UPDATE goal_rules SET enabled = $1 WHERE workspace_id = $2 AND id = $3", [
        body.enabled === true,
        ws,
        before.id,
      ]);
      await audit(before, { ...before, enabled: body.enabled === true ? 1 : 0 });
      return { success: true };
    }
    if (action === "undo-rule") {
      const undoId = safePositiveInt(body.id);
      if (undoId == null) throw new ApiError("Undo unavailable", 400);
      const entry = await tx.get<{ after_json: string | GoalLink[] }>(
        `SELECT after_json FROM control_audit
          WHERE workspace_id = $1 AND id = $2 AND action = 'rule-apply'`,
        [ws, undoId],
      );
      if (!entry) throw new ApiError("Undo unavailable", 400);
      const after =
        typeof entry.after_json === "string"
          ? (JSON.parse(entry.after_json) as GoalLink[])
          : entry.after_json;
      const current = await goalLinks(tx, ws);
      if (
        after.some(
          (a) =>
            !current.some(
              (c) =>
                c.transactionId === a.transactionId &&
                c.goalId === a.goalId &&
                c.contribution === a.contribution,
            ),
        )
      )
        throw new ApiError("Links changed since this action", 409);
      for (const a of after)
        await tx.query("DELETE FROM goal_links WHERE transaction_id = $1", [a.transactionId]);
      await tx.query(
        "UPDATE control_audit SET action = 'rule-undone' WHERE id = $1 AND workspace_id = $2",
        [undoId, ws],
      );
      await audit(after, []);
      return { success: true };
    }
    throw new ApiError("Unknown action", 400);
  });
}

/** Opt-in rules run after sync; ordinary saved rules only offer previews. */
export async function applyAutomaticGoalRules(ws: number): Promise<void> {
  await applyAutomaticGoalRulesPg(requireV3Database(), String(ws));
}
