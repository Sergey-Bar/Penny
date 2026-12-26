// Assets, insurance, credit-scores, shares and pension investment repository.

import { isISODate } from "@penny/core/dates";
import { withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface InsurancePolicy {
  id: number;
  name: string;
  kind: string;
  provider: string | null;
  monthlyPremium: number;
  renewalMonth: string | null;
  insured: string | null;
  beneficiary: string | null;
  policyNumber: string | null;
  paymentAccount: string | null;
  matchPattern: string | null;
  startDate: string | null;
  endDate: string | null;
  coverage: number | null;
  deductible: number | null;
  agentName: string | null;
  agentPhone: string | null;
  notes: string | null;
  archived: boolean;
}

interface PolicyRow {
  id: string;
  name: string;
  kind: string;
  provider: string | null;
  monthly_premium: string;
  renewal_month: string | null;
  insured: string | null;
  beneficiary: string | null;
  policy_number: string | null;
  payment_account: string | null;
  match_pattern: string | null;
  start_date: string | null;
  end_date: string | null;
  coverage: string | null;
  deductible: string | null;
  agent_name: string | null;
  agent_phone: string | null;
  notes: string | null;
  archived: boolean;
}

const policyOf = (row: PolicyRow): InsurancePolicy => ({
  id: toNumber(row.id),
  name: row.name,
  kind: row.kind,
  provider: row.provider,
  monthlyPremium: round2(toNumber(row.monthly_premium)),
  renewalMonth: row.renewal_month,
  insured: row.insured,
  beneficiary: row.beneficiary,
  policyNumber: row.policy_number,
  paymentAccount: row.payment_account,
  matchPattern: row.match_pattern,
  startDate: row.start_date,
  endDate: row.end_date,
  coverage: row.coverage == null ? null : round2(toNumber(row.coverage)),
  deductible: row.deductible == null ? null : round2(toNumber(row.deductible)),
  agentName: row.agent_name,
  agentPhone: row.agent_phone,
  notes: row.notes,
  archived: row.archived,
});

const POLICY_COLS = `id::text AS id, name, kind, provider, monthly_premium::text AS monthly_premium,
  renewal_month, insured, beneficiary, policy_number, payment_account, match_pattern,
  start_date::text AS start_date, end_date::text AS end_date, coverage::text AS coverage,
  deductible::text AS deductible, agent_name, agent_phone, notes, archived`;

export async function listInsurancePolicies(
  client: SqlClient,
  workspaceId: string,
): Promise<InsurancePolicy[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<PolicyRow>(
      `SELECT ${POLICY_COLS} FROM insurance_policies WHERE workspace_id = $1 ORDER BY archived, kind, name, id`,
      [workspaceId],
    );
    return rows.map(policyOf);
  });
}

const KIND_SET = new Set([
  "health",
  "life",
  "disability",
  "long_term_care",
  "home",
  "car",
  "travel",
  "other",
  "shaban",
  "mortgage_life",
]);
const strOrNull = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 500) : null;
const dateOrNull = (v: unknown): string | null =>
  typeof v === "string" && isISODate(v) ? v : null;
const dateField = (v: unknown): { ok: true; value: string | null } | { ok: false } => {
  if (v === undefined || v === null || v === "") return { ok: true, value: null };
  return typeof v === "string" && isISODate(v) ? { ok: true, value: v } : { ok: false };
};
const numberField = (v: unknown): { ok: true; value: number | null } | { ok: false } => {
  if (v === undefined || v === null || v === "") return { ok: true, value: null };
  const parsed =
    typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  return Number.isFinite(parsed)
    ? { ok: true, value: Math.round(parsed * 100) / 100 }
    : { ok: false };
};
const monthField = (v: unknown): { ok: true; value: string | null } | { ok: false } => {
  if (v === undefined || v === null || v === "") return { ok: true, value: null };
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
    ? { ok: true, value: v }
    : { ok: false };
};

export async function upsertInsurancePolicy(
  client: SqlClient,
  workspaceId: string,
  item: Record<string, unknown>,
): Promise<number | null> {
  const name = typeof item.name === "string" ? item.name.trim().slice(0, 120) : "";
  const kind = typeof item.kind === "string" && KIND_SET.has(item.kind) ? item.kind : "";
  const premium = numberField(item.monthlyPremium ?? item.monthly_premium);
  const startDate = dateField(item.startDate ?? item.start_date);
  const endDate = dateField(item.endDate ?? item.end_date);
  const renewalMonth = monthField(item.renewalMonth ?? item.renewal_month);
  const coverage = numberField(item.coverage);
  const deductible = numberField(item.deductible);
  if (
    !name ||
    !kind ||
    !premium.ok ||
    premium.value == null ||
    premium.value < 0 ||
    !startDate.ok ||
    !endDate.ok ||
    !renewalMonth.ok ||
    !coverage.ok ||
    !deductible.ok
  )
    return null;
  const values = [
    name,
    kind,
    strOrNull(item.provider),
    premium.value,
    renewalMonth.value,
    strOrNull(item.insured),
    strOrNull(item.beneficiary),
    strOrNull(item.policyNumber ?? item.policy_number),
    strOrNull(item.paymentAccount ?? item.payment_account),
    strOrNull(item.matchPattern ?? item.match_pattern),
    startDate.value,
    endDate.value,
    coverage.value,
    deductible.value,
    strOrNull(item.agentName ?? item.agent_name),
    strOrNull(item.agentPhone ?? item.agent_phone),
    strOrNull(item.notes),
    item.archived === true,
  ];
  return withWorkspace(client, workspaceId, async (tx) => {
    const rawId = item.id;
    if (rawId !== undefined && rawId !== null && rawId !== "") {
      const id = Number(rawId);
      if (!Number.isSafeInteger(id) || id <= 0) return null;
      const result = await tx.query(
        `UPDATE insurance_policies SET name = $3, kind = $4, provider = $5, monthly_premium = $6,
           renewal_month = $7, insured = $8, beneficiary = $9, policy_number = $10,
           payment_account = $11, match_pattern = $12, start_date = $13::date, end_date = $14::date,
           coverage = $15, deductible = $16, agent_name = $17, agent_phone = $18, notes = $19,
           archived = $20, updated_at = now()
         WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, id, ...values],
      );
      if ((result.rowCount ?? 0) === 0) return null;
      await tx.query(
        `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
         VALUES ($1, 'user', 'insurance.policy.update', 'insurance_policies', $2, $3)`,
        [workspaceId, String(id), JSON.stringify({ name, kind })],
      );
      return id;
    }
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO insurance_policies
         (workspace_id, name, kind, provider, monthly_premium, renewal_month, insured, beneficiary,
          policy_number, payment_account, match_pattern, start_date, end_date, coverage, deductible,
          agent_name, agent_phone, notes, archived, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::date,$13::date,$14,$15,$16,$17,$18,$19,now())
       RETURNING id::text AS id`,
      [workspaceId, ...values],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'insurance.policy.create', 'insurance_policies', $2, $3)`,
      [workspaceId, String(id), JSON.stringify({ name, kind })],
    );
    return id;
  });
}

export interface CreditScoreRow {
  id: number;
  date: string;
  bureau: string;
  score: number;
  note: string;
}

export async function listCreditScores(
  client: SqlClient,
  workspaceId: string,
): Promise<CreditScoreRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      date: string;
      bureau: string;
      score: string;
      note: string;
    }>(
      `SELECT id::text AS id, date::text AS date, bureau, score::text AS score, note
       FROM credit_scores WHERE workspace_id = $1 ORDER BY date DESC, id DESC`,
      [workspaceId],
    );
    return rows.map((r) => ({ ...r, id: toNumber(r.id), score: toNumber(r.score) }));
  });
}

export async function addCreditScore(
  client: SqlClient,
  workspaceId: string,
  input: { date?: unknown; score?: unknown; bureau?: unknown; note?: unknown },
): Promise<CreditScoreRow | null> {
  const date = dateOrNull(input.date);
  const rawScore = input.score;
  const score =
    typeof rawScore === "number"
      ? rawScore
      : typeof rawScore === "string" && rawScore.trim() !== ""
        ? Number(rawScore)
        : Number.NaN;
  if (!date || !Number.isInteger(score) || score < 0 || score > 1000) return null;
  const bureau = typeof input.bureau === "string" ? input.bureau.trim().slice(0, 60) : "";
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 200) : "";
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO credit_scores (workspace_id, date, bureau, score, note)
       VALUES ($1, $2::date, $3, $4, $5) RETURNING id::text AS id`,
      [workspaceId, date, bureau, score, note],
    );
    if (!row) return null;
    const created = { id: toNumber(row.id), date, bureau, score, note };
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'credit.score.create', 'credit_scores', $2, $3)`,
      [workspaceId, String(created.id), JSON.stringify(created)],
    );
    return created;
  });
}

export async function deleteCreditScore(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ id: string; score: string }>(
      "SELECT id::text AS id, score::text AS score FROM credit_scores WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query("DELETE FROM credit_scores WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json)
       VALUES ($1, 'user', 'credit.score.delete', 'credit_scores', $2, $3)`,
      [workspaceId, String(id), JSON.stringify(before)],
    );
    return true;
  });
}

export interface ExpenseShareRow {
  id: number;
  transactionId: number;
  person: string;
  amount: number;
  settledAt: string | null;
  description: string | null;
  date: string | null;
}

export async function listExpenseShares(
  client: SqlClient,
  workspaceId: string,
): Promise<ExpenseShareRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      transactionId: string;
      person: string;
      amount: string;
      settledAt: string | null;
      description: string | null;
      date: string | null;
    }>(
      `SELECT s.id::text AS id, s.transaction_id::text AS "transactionId", s.person, s.amount::text AS amount,
              to_char(s.settled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "settledAt",
              COALESCE(t.description, s.description) AS description,
              COALESCE(t.date::text, s.date::text) AS date
         FROM expense_shares s LEFT JOIN transactions t ON t.id = s.transaction_id AND t.workspace_id = s.workspace_id
        WHERE s.workspace_id = $1 ORDER BY s.settled_at IS NOT NULL, COALESCE(t.date, s.date) DESC, s.id DESC`,
      [workspaceId],
    );
    return rows.map((r) => ({
      ...r,
      id: toNumber(r.id),
      transactionId: toNumber(r.transactionId),
      amount: round2(toNumber(r.amount)),
    }));
  });
}

export async function settlePersonShares(
  client: SqlClient,
  workspaceId: string,
  person: string,
): Promise<number> {
  const clean = person.trim();
  if (!clean) return 0;
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE expense_shares SET settled_at = now() WHERE workspace_id = $1 AND settled_at IS NULL
        AND lower(trim(person)) = lower(trim($2))`,
      [workspaceId, clean],
    );
    const count = result.rowCount ?? 0;
    if (count > 0)
      await tx.query(
        `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
         VALUES ($1, 'user', 'share.settle', 'expense_shares', $2, $3)`,
        [workspaceId, clean, JSON.stringify({ person: clean, count })],
      );
    return count;
  });
}
