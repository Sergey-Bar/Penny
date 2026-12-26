import { isISODate, israelToday } from "@penny/core/dates";
import { withWorkspace, type SqlClient } from "../client";

const round = (value: number) => Math.round(value * 100) / 100;
const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);
const strictNumber = (raw: unknown): number | null => {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};
const isDate = isISODate;
const sqlTime = (column: string) =>
  `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

export type HouseholdFailure = "invalid" | "not-found" | "last-profile" | "forbidden";

export class HouseholdError extends Error {
  constructor(
    readonly code: HouseholdFailure,
    message?: string,
  ) {
    super(
      message ??
        (code === "not-found"
          ? "Not found"
          : code === "last-profile"
            ? "Cannot delete the only profile"
            : code === "forbidden"
              ? "Forbidden"
              : "Invalid household request"),
    );
    this.name = "HouseholdError";
  }
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
  actor = "user",
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      workspaceId,
      actor.slice(0, 80),
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

// ---- Profiles --------------------------------------------------------------

export interface ProfilePip {
  color: string;
  skin: string;
  name: string;
}

export interface ProfileAvatar {
  avatarEmoji?: string | null;
  avatarColor?: string | null;
  avatarPet?: ProfilePip | null;
  avatarPhoto?: string | null;
}

export interface Profile {
  id: number;
  workspaceId: number;
  name: string;
  avatarEmoji: string | null;
  avatarColor: string | null;
  avatarPet: ProfilePip | null;
  avatarPhoto: string | null;
  workspaceIsDemo: boolean;
  createdAt: string;
}

interface ProfileRow {
  id: string;
  workspaceId: string;
  name: string;
  avatarEmoji: string | null;
  avatarColor: string | null;
  avatarPhoto: string | null;
  workspaceIsDemo: boolean;
  createdAt: string;
}

const PROFILE_COLUMNS = `p.id::text AS id, p.workspace_id::text AS "workspaceId", p.name,
  p.avatar_emoji AS "avatarEmoji", p.avatar_color AS "avatarColor",
  p.avatar_photo AS "avatarPhoto",
  (SELECT w.is_demo FROM workspaces w WHERE w.id = p.workspace_id) AS "workspaceIsDemo",
  ${sqlTime("p.created_at")} AS "createdAt"`;

function profileOf(row: ProfileRow): Profile {
  return {
    id: toNumber(row.id),
    workspaceId: toNumber(row.workspaceId),
    name: row.name,
    avatarEmoji: row.avatarEmoji,
    avatarColor: row.avatarColor,
    avatarPet: null,
    avatarPhoto: row.avatarPhoto,
    workspaceIsDemo: row.workspaceIsDemo === true,
    createdAt: row.createdAt,
  };
}

function cleanProfileName(name: string): string {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed) throw new HouseholdError("invalid", "Profile name is required");
  if (trimmed.length > 60) throw new HouseholdError("invalid", "Profile name too long");
  return trimmed;
}

async function getProfileIn(
  tx: SqlClient,
  workspaceId: string,
  id: number,
): Promise<Profile | null> {
  const row = await tx.get<ProfileRow>(
    `SELECT ${PROFILE_COLUMNS} FROM profiles p WHERE p.id = $1 AND p.workspace_id = $2`,
    [id, workspaceId],
  );
  return row ? profileOf(row) : null;
}

export async function listProfiles(client: SqlClient, workspaceId: string): Promise<Profile[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ProfileRow>(
      `SELECT ${PROFILE_COLUMNS} FROM profiles p WHERE p.workspace_id = $1 ORDER BY p.id`,
      [workspaceId],
    );
    return rows.map(profileOf);
  });
}

export async function getProfile(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<Profile | null> {
  return withWorkspace(client, workspaceId, (tx) => getProfileIn(tx, workspaceId, id));
}

export async function createProfile(
  client: SqlClient,
  workspaceId: string,
  name: string,
  avatar: ProfileAvatar = {},
): Promise<Profile> {
  const clean = cleanProfileName(name);
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO profiles (workspace_id, name, avatar_emoji, avatar_color, avatar_photo)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text AS id`,
      [
        workspaceId,
        clean,
        avatar.avatarEmoji ?? null,
        avatar.avatarColor ?? null,
        avatar.avatarPhoto ?? null,
      ],
    );
    if (!inserted) throw new HouseholdError("invalid", "Profile creation failed");
    const profile = await getProfileIn(tx, workspaceId, toNumber(inserted.id));
    if (!profile) throw new HouseholdError("not-found", "Profile not found");
    await audit(tx, workspaceId, "profile.create", "profiles", profile.id, null, profile);
    return profile;
  });
}

export async function updateProfile(
  client: SqlClient,
  workspaceId: string,
  id: number,
  name: string,
  avatar: ProfileAvatar = {},
): Promise<Profile> {
  const clean = cleanProfileName(name);
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await getProfileIn(tx, workspaceId, id);
    if (!existing) throw new HouseholdError("not-found", "Profile not found");
    await tx.query(
      `UPDATE profiles
         SET name = $1, avatar_emoji = $2, avatar_color = $3, avatar_photo = $4
       WHERE id = $5 AND workspace_id = $6`,
      [
        clean,
        avatar.avatarEmoji !== undefined ? avatar.avatarEmoji : existing.avatarEmoji,
        avatar.avatarColor !== undefined ? avatar.avatarColor : existing.avatarColor,
        avatar.avatarPhoto !== undefined ? avatar.avatarPhoto : existing.avatarPhoto,
        id,
        workspaceId,
      ],
    );
    const updated = await getProfileIn(tx, workspaceId, id);
    if (!updated) throw new HouseholdError("not-found", "Profile not found");
    await audit(tx, workspaceId, "profile.update", "profiles", id, existing, updated);
    return updated;
  });
}

export async function deleteProfile(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const existing = await getProfileIn(tx, workspaceId, id);
    if (!existing) throw new HouseholdError("not-found", "Profile not found");
    const count = await tx.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM profiles WHERE workspace_id = $1",
      [workspaceId],
    );
    if (toNumber(count?.n ?? 0) <= 1) {
      throw new HouseholdError("last-profile", "Cannot delete the only profile");
    }
    await tx.query("DELETE FROM synced_preferences WHERE workspace_id = $1 AND profile = $2", [
      workspaceId,
      `p${id}`,
    ]);
    await tx.query("DELETE FROM profiles WHERE id = $1 AND workspace_id = $2", [id, workspaceId]);
    await audit(tx, workspaceId, "profile.delete", "profiles", id, existing, null);
  });
}

// ---- Household account shares ----------------------------------------------

export type AccountVisibility = "private" | "totals" | "shared";
const VISIBILITIES: readonly AccountVisibility[] = ["private", "totals", "shared"];

export interface AccountShare {
  accountId: number;
  ownerMemberId: string | null;
  visibility: AccountVisibility;
  updatedAt: string;
}

export interface HouseholdShareAccount {
  id: number;
  label: string;
  kind: string;
  currency: string;
  visibility: AccountVisibility;
  ownerMemberId: string | null;
}

export interface HouseholdShares {
  accounts: HouseholdShareAccount[];
}

interface ShareRow {
  accountId: string;
  ownerMemberId: string | null;
  visibility: AccountVisibility;
  updatedAt: string;
}

const SHARE_COLUMNS = `account_id::text AS "accountId", owner_member_id AS "ownerMemberId",
  visibility, ${sqlTime("updated_at")} AS "updatedAt"`;

function shareOf(row: ShareRow): AccountShare {
  return {
    accountId: toNumber(row.accountId),
    ownerMemberId: row.ownerMemberId,
    visibility: row.visibility,
    updatedAt: row.updatedAt,
  };
}

export async function listAccountShares(
  client: SqlClient,
  workspaceId: string,
): Promise<AccountShare[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ShareRow>(
      `SELECT ${SHARE_COLUMNS} FROM account_shares WHERE workspace_id = $1 ORDER BY account_id`,
      [workspaceId],
    );
    return rows.map(shareOf);
  });
}

export async function getHouseholdShares(
  client: SqlClient,
  workspaceId: string,
): Promise<HouseholdShares> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      label: string;
      kind: string;
      currency: string;
      visibility: AccountVisibility;
      ownerMemberId: string | null;
    }>(
      `SELECT a.id::text AS id, a.label, a.kind, a.currency,
              COALESCE(s.visibility, 'shared') AS visibility,
              s.owner_member_id AS "ownerMemberId"
         FROM accounts a
         LEFT JOIN account_shares s ON s.workspace_id = a.workspace_id AND s.account_id = a.id
        WHERE a.workspace_id = $1 AND NOT a.archived
        ORDER BY a.kind, a.label`,
      [workspaceId],
    );
    return {
      accounts: rows.map((row) => ({
        id: toNumber(row.id),
        label: row.label,
        kind: row.kind,
        currency: row.currency,
        visibility: row.visibility,
        ownerMemberId: row.ownerMemberId,
      })),
    };
  });
}

export async function setAccountShare(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
  visibility: AccountVisibility,
  ownerMemberId?: string | null,
): Promise<AccountShare | null> {
  if (!VISIBILITIES.includes(visibility)) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const account = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM accounts WHERE workspace_id = $1 AND id = $2",
      [workspaceId, accountId],
    );
    if (!account) return null;
    const previousRow = await tx.get<ShareRow>(
      `SELECT ${SHARE_COLUMNS} FROM account_shares WHERE workspace_id = $1 AND account_id = $2`,
      [workspaceId, accountId],
    );
    const previous = previousRow ? shareOf(previousRow) : null;
    const nextOwner =
      ownerMemberId === undefined
        ? (previous?.ownerMemberId ?? null)
        : typeof ownerMemberId === "string" && ownerMemberId.trim()
          ? ownerMemberId.trim().slice(0, 80)
          : null;
    await tx.query(
      `INSERT INTO account_shares (workspace_id, account_id, owner_member_id, visibility, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (workspace_id, account_id) DO UPDATE SET
         owner_member_id = EXCLUDED.owner_member_id,
         visibility = EXCLUDED.visibility,
         updated_at = now()`,
      [workspaceId, accountId, nextOwner, visibility],
    );
    const row = await tx.get<ShareRow>(
      `SELECT ${SHARE_COLUMNS} FROM account_shares WHERE workspace_id = $1 AND account_id = $2`,
      [workspaceId, accountId],
    );
    if (!row) return null;
    const share = shareOf(row);
    await audit(
      tx,
      workspaceId,
      "household.account_share",
      "account_shares",
      accountId,
      previous ? { visibility: previous.visibility, ownerMemberId: previous.ownerMemberId } : null,
      { visibility: share.visibility, ownerMemberId: share.ownerMemberId },
    );
    return share;
  });
}

export async function accountExists(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM accounts WHERE workspace_id = $1 AND id = $2",
      [workspaceId, accountId],
    );
    return Boolean(row);
  });
}

export async function memberIdForUser(
  client: SqlClient,
  userId: number,
  workspaceId: string,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ memberId: string | null }>(
      `SELECT member_id AS "memberId"
         FROM workspace_member_links
        WHERE user_id = $1 AND workspace_id = $2`,
      [userId, workspaceId],
    );
    const memberId = typeof row?.memberId === "string" ? row.memberId.trim() : "";
    return memberId || null;
  });
}

export interface AccountPrivacy {
  hidden: string[];
  totalsOnly: string[];
}

export async function accountPrivacy(
  client: SqlClient,
  workspaceId: string,
  viewerMemberId: string | null,
  isAdmin: boolean,
): Promise<AccountPrivacy> {
  if (isAdmin || !viewerMemberId) return { hidden: [], totalsOnly: [] };
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ number: string; visibility: AccountVisibility }>(
      `SELECT a.number, s.visibility
         FROM account_shares s
         JOIN accounts a
           ON a.id = s.account_id AND a.workspace_id = s.workspace_id
        WHERE s.workspace_id = $1
          AND s.visibility IN ('private', 'totals')
          AND (s.owner_member_id IS NULL OR s.owner_member_id <> $2)
        ORDER BY s.account_id`,
      [workspaceId, viewerMemberId],
    );
    const privacy: AccountPrivacy = { hidden: [], totalsOnly: [] };
    for (const row of rows) {
      if (!row.number) continue;
      if (row.visibility === "private") privacy.hidden.push(row.number);
      else privacy.totalsOnly.push(row.number);
    }
    return privacy;
  });
}

// ---- Person loans ----------------------------------------------------------

export type PersonLoanDirection = "lent" | "borrowed";
export type PersonLoanEventKind = "repayment" | "forgiveness";

export interface PersonLoanEvent {
  id: number;
  loanId: number;
  date: string;
  amount: number;
  kind: PersonLoanEventKind;
  transactionId: number | null;
  note: string | null;
}

export interface PersonLoan {
  id: number;
  person: string;
  direction: PersonLoanDirection;
  principal: number;
  currency: string;
  startDate: string;
  note: string | null;
  events: PersonLoanEvent[];
}

export interface PersonLoanInput {
  person: string;
  direction: PersonLoanDirection;
  principal: number;
  currency: string;
  startDate: string;
  note: string | null;
}

export interface PersonLoanEventInput {
  loanId: number;
  date: string;
  amount: number;
  kind: PersonLoanEventKind;
  transactionId: number | null;
  note: string | null;
}

export interface PersonLoanTotals {
  lent: number;
  borrowed: number;
  net: number;
}

function personLoanBalance(
  loan: Pick<PersonLoan, "principal"> & { events: Pick<PersonLoanEvent, "amount" | "kind">[] },
) {
  let repaid = 0;
  let forgiven = 0;
  for (const event of loan.events) {
    if (event.kind === "repayment") repaid += event.amount;
    else forgiven += event.amount;
  }
  const covered = repaid + forgiven;
  return {
    repaid: round(repaid),
    forgiven: round(forgiven),
    outstanding: round(Math.max(0, loan.principal - covered)),
    overpaid: round(Math.max(0, covered - loan.principal)),
  };
}

export function personLoanTotals(loans: PersonLoan[]): PersonLoanTotals {
  let lent = 0;
  let borrowed = 0;
  for (const loan of loans) {
    const { outstanding } = personLoanBalance(loan);
    if (loan.direction === "lent") lent += outstanding;
    else borrowed += outstanding;
  }
  return { lent: round(lent), borrowed: round(borrowed), net: round(lent - borrowed) };
}

async function listPersonLoansIn(tx: SqlClient, workspaceId: string): Promise<PersonLoan[]> {
  const loanRows = await tx.all<{
    id: string;
    person: string;
    direction: PersonLoanDirection;
    principal: string;
    currency: string;
    startDate: string;
    note: string | null;
  }>(
    `SELECT id::text AS id, person, direction, principal::text AS principal, currency,
            start_date::date::text AS "startDate", note
       FROM person_loans WHERE workspace_id = $1 ORDER BY start_date DESC, id DESC`,
    [workspaceId],
  );
  if (loanRows.length === 0) return [];
  const eventRows = await tx.all<{
    id: string;
    loanId: string;
    date: string;
    amount: string;
    kind: PersonLoanEventKind;
    transactionId: string | null;
    note: string | null;
  }>(
    `SELECT id::text AS id, loan_id::text AS "loanId", date::date::text AS date,
            amount::text AS amount, kind, transaction_id::text AS "transactionId", note
       FROM person_loan_events WHERE workspace_id = $1 ORDER BY date, id`,
    [workspaceId],
  );
  const byLoan = new Map<number, PersonLoanEvent[]>();
  for (const row of eventRows) {
    const event: PersonLoanEvent = {
      id: toNumber(row.id),
      loanId: toNumber(row.loanId),
      date: row.date,
      amount: toNumber(row.amount),
      kind: row.kind,
      transactionId: row.transactionId == null ? null : toNumber(row.transactionId),
      note: row.note,
    };
    const list = byLoan.get(event.loanId) ?? [];
    list.push(event);
    byLoan.set(event.loanId, list);
  }
  return loanRows.map((row) => {
    const id = toNumber(row.id);
    return {
      id,
      person: row.person,
      direction: row.direction,
      principal: toNumber(row.principal),
      currency: row.currency,
      startDate: row.startDate,
      note: row.note,
      events: byLoan.get(id) ?? [],
    };
  });
}

export async function listPersonLoans(
  client: SqlClient,
  workspaceId: string,
): Promise<PersonLoan[]> {
  return withWorkspace(client, workspaceId, (tx) => listPersonLoansIn(tx, workspaceId));
}

export async function getPersonLoans(
  client: SqlClient,
  workspaceId: string,
): Promise<{ loans: PersonLoan[]; totals: PersonLoanTotals }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const loans = await listPersonLoansIn(tx, workspaceId);
    return { loans, totals: personLoanTotals(loans) };
  });
}

export async function createPersonLoan(
  client: SqlClient,
  workspaceId: string,
  input: PersonLoanInput,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO person_loans (workspace_id, person, direction, principal, currency, start_date, note)
       VALUES ($1, $2, $3, $4, $5, $6::date, $7) RETURNING id::text AS id`,
      [
        workspaceId,
        input.person,
        input.direction,
        input.principal,
        input.currency,
        input.startDate,
        input.note,
      ],
    );
    if (!inserted) throw new HouseholdError("invalid", "Loan creation failed");
    const id = toNumber(inserted.id);
    const loan = (await listPersonLoansIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    await audit(tx, workspaceId, "household.loan.create", "person_loans", id, null, loan);
    return id;
  });
}

export async function updatePersonLoan(
  client: SqlClient,
  workspaceId: string,
  id: number,
  input: PersonLoanInput,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = (await listPersonLoansIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    if (!before) return false;
    const result = await tx.query(
      `UPDATE person_loans
          SET person = $1, direction = $2, principal = $3, currency = $4, start_date = $5::date, note = $6
        WHERE id = $7 AND workspace_id = $8`,
      [
        input.person,
        input.direction,
        input.principal,
        input.currency,
        input.startDate,
        input.note,
        id,
        workspaceId,
      ],
    );
    if ((result.rowCount ?? 0) <= 0) return false;
    const after = (await listPersonLoansIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    await audit(tx, workspaceId, "household.loan.update", "person_loans", id, before, after);
    return true;
  });
}

export async function deletePersonLoan(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = (await listPersonLoansIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    if (!before) return false;
    await tx.query("DELETE FROM person_loan_events WHERE loan_id = $1 AND workspace_id = $2", [
      id,
      workspaceId,
    ]);
    const result = await tx.query("DELETE FROM person_loans WHERE id = $1 AND workspace_id = $2", [
      id,
      workspaceId,
    ]);
    if ((result.rowCount ?? 0) <= 0) return false;
    await audit(tx, workspaceId, "household.loan.delete", "person_loans", id, before, null);
    return true;
  });
}

export async function addPersonLoanEvent(
  client: SqlClient,
  workspaceId: string,
  input: PersonLoanEventInput,
): Promise<number | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const loan = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM person_loans WHERE id = $1 AND workspace_id = $2",
      [input.loanId, workspaceId],
    );
    if (!loan) return null;
    if (input.transactionId != null) {
      const txn = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM transactions WHERE id = $1 AND workspace_id = $2",
        [input.transactionId, workspaceId],
      );
      if (!txn) return null;
    }
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO person_loan_events
         (workspace_id, loan_id, date, amount, kind, transaction_id, note)
       VALUES ($1, $2, $3::date, $4, $5, $6, $7) RETURNING id::text AS id`,
      [
        workspaceId,
        input.loanId,
        input.date,
        input.amount,
        input.kind,
        input.transactionId,
        input.note,
      ],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    await audit(tx, workspaceId, "household.loan_event.create", "person_loan_events", id, null, {
      id,
      loanId: input.loanId,
      date: input.date,
      amount: input.amount,
      kind: input.kind,
      transactionId: input.transactionId,
      note: input.note,
    });
    return id;
  });
}

export async function deletePersonLoanEvent(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{
      id: string;
      loanId: string;
      date: string;
      amount: string;
      kind: PersonLoanEventKind;
      transactionId: string | null;
      note: string | null;
    }>(
      `SELECT id::text AS id, loan_id::text AS "loanId", date::date::text AS date,
              amount::text AS amount, kind, transaction_id::text AS "transactionId", note
         FROM person_loan_events WHERE id = $1 AND workspace_id = $2`,
      [id, workspaceId],
    );
    if (!before) return false;
    const result = await tx.query(
      "DELETE FROM person_loan_events WHERE id = $1 AND workspace_id = $2",
      [id, workspaceId],
    );
    if ((result.rowCount ?? 0) <= 0) return false;
    await audit(
      tx,
      workspaceId,
      "household.loan_event.delete",
      "person_loan_events",
      id,
      {
        id: toNumber(before.id),
        loanId: toNumber(before.loanId),
        date: before.date,
        amount: toNumber(before.amount),
        kind: before.kind,
        transactionId: before.transactionId == null ? null : toNumber(before.transactionId),
        note: before.note,
      },
      null,
    );
    return true;
  });
}

// ---- Resource snapshots ----------------------------------------------------

const LOCKED_TYPES = new Set([
  "pension",
  "provident",
  "study_fund",
  "real_estate",
  "vehicle",
  "business",
]);

export interface ResourceSnapshotItem {
  assetId: number;
  name: string;
  type: string;
  isLiability: boolean;
  value: number;
  ownershipSharePct: number;
  origin: string;
  valueAsOf: string | null;
}

export interface ResourceSnapshot {
  id: number;
  label: string | null;
  takenAt: string;
  netWorth: number;
  liquidValue: number;
  lockedValue: number;
  householdShare: number;
  items: ResourceSnapshotItem[];
}

interface SnapshotRow {
  id: string;
  label: string | null;
  takenAt: string;
  netWorth: string;
  liquidValue: string;
  lockedValue: string;
  householdShare: string;
  detail_json: unknown;
}

function snapshotItems(raw: unknown): ResourceSnapshotItem[] {
  if (Array.isArray(raw)) return raw as ResourceSnapshotItem[];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ResourceSnapshotItem[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function snapshotOf(row: SnapshotRow): ResourceSnapshot {
  return {
    id: toNumber(row.id),
    label: row.label,
    takenAt: row.takenAt,
    netWorth: toNumber(row.netWorth),
    liquidValue: toNumber(row.liquidValue),
    lockedValue: toNumber(row.lockedValue),
    householdShare: toNumber(row.householdShare),
    items: snapshotItems(row.detail_json),
  };
}

async function listResourceSnapshotsIn(
  tx: SqlClient,
  workspaceId: string,
): Promise<ResourceSnapshot[]> {
  const rows = await tx.all<SnapshotRow>(
    `SELECT id::text AS id, label, ${sqlTime("taken_at")} AS "takenAt",
            net_worth::text AS "netWorth", liquid_value::text AS "liquidValue",
            locked_value::text AS "lockedValue", household_share::text AS "householdShare",
            detail_json
       FROM resource_snapshots WHERE workspace_id = $1 ORDER BY taken_at DESC, id DESC`,
    [workspaceId],
  );
  return rows.map(snapshotOf);
}

export async function listResourceSnapshots(
  client: SqlClient,
  workspaceId: string,
): Promise<ResourceSnapshot[]> {
  return withWorkspace(client, workspaceId, (tx) => listResourceSnapshotsIn(tx, workspaceId));
}

export async function takeResourceSnapshot(
  client: SqlClient,
  workspaceId: string,
  label: string | null = null,
): Promise<ResourceSnapshot> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const assets = await tx.all<{
      id: string;
      name: string;
      type: string;
      manualValue: string | null;
      isLiability: boolean;
      ownershipSharePct: string;
      origin: string | null;
    }>(
      `SELECT id::text AS id, name, type, manual_value::text AS "manualValue",
              is_liability AS "isLiability", ownership_share_pct::text AS "ownershipSharePct",
              origin
         FROM assets WHERE workspace_id = $1 ORDER BY is_liability, name`,
      [workspaceId],
    );
    const points = await tx.all<{ assetId: string; date: string; valueIls: string }>(
      `SELECT s.asset_id::text AS "assetId", s.date::date::text AS date,
              s.value_ils::text AS "valueIls"
         FROM asset_snapshots s JOIN assets a ON a.id = s.asset_id
        WHERE a.workspace_id = $1 ORDER BY s.date`,
      [workspaceId],
    );
    const latest = new Map<number, { date: string; valueIls: number }>();
    for (const point of points) {
      latest.set(toNumber(point.assetId), {
        date: point.date,
        valueIls: toNumber(point.valueIls),
      });
    }
    const items: ResourceSnapshotItem[] = assets.map((asset) => {
      const assetId = toNumber(asset.id);
      const last = latest.get(assetId);
      const value = last?.valueIls ?? (asset.manualValue == null ? 0 : toNumber(asset.manualValue));
      return {
        assetId,
        name: asset.name,
        type: asset.type,
        isLiability: asset.isLiability === true,
        value: round(value),
        ownershipSharePct:
          asset.ownershipSharePct == null ? 100 : toNumber(asset.ownershipSharePct),
        origin: asset.origin ?? "self",
        valueAsOf: last?.date ?? null,
      };
    });
    let netWorth = 0;
    let liquidValue = 0;
    let lockedValue = 0;
    let householdShare = 0;
    for (const item of items) {
      const signed = item.isLiability ? -item.value : item.value;
      netWorth += signed;
      householdShare += (signed * item.ownershipSharePct) / 100;
      if (!item.isLiability) {
        if (item.type === "cash" || item.type === "deposit" || item.type === "bond") {
          liquidValue += item.value;
        } else if (LOCKED_TYPES.has(item.type) || item.type === "metal" || item.type === "crypto") {
          lockedValue += item.value;
        } else {
          liquidValue += item.value;
        }
      }
    }
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO resource_snapshots
         (workspace_id, label, net_worth, liquid_value, locked_value, household_share, detail_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id::text AS id`,
      [
        workspaceId,
        typeof label === "string" && label.trim() ? label.trim().slice(0, 120) : null,
        round(netWorth),
        round(liquidValue),
        round(lockedValue),
        round(householdShare),
        JSON.stringify(items),
      ],
    );
    if (!inserted) throw new HouseholdError("invalid", "Snapshot creation failed");
    const id = toNumber(inserted.id);
    const snapshot = (await listResourceSnapshotsIn(tx, workspaceId)).find((row) => row.id === id);
    if (!snapshot) throw new HouseholdError("not-found", "Snapshot not found");
    await audit(
      tx,
      workspaceId,
      "household.snapshot.take",
      "resource_snapshots",
      id,
      null,
      snapshot,
    );
    return snapshot;
  });
}

// ---- Split preview and apply -----------------------------------------------

export interface SplitSelection {
  accountIds: number[];
  assetIds?: number[];
  goalIds?: number[];
}

export interface SplitPreview {
  accounts: { total: number; moving: number; staying: number };
  transactions: { total: number; moving: number; staying: number };
  assets: { total: number; moving: number; staying: number };
  goals: { total: number; moving: number; staying: number };
  membersRemoved: { userId: number; name: string }[];
  warnings: string[];
}

export interface SplitResult {
  workspaceId: number;
  workspaceName: string;
  moved: SplitPreview;
}

function ids(values: number[] | undefined): number[] {
  return [...new Set((values ?? []).filter((value) => Number.isInteger(value) && value > 0))];
}

async function accountsIn(
  tx: SqlClient,
  workspaceId: string,
): Promise<{ id: number; number: string }[]> {
  const rows = await tx.all<{ id: string; number: string }>(
    `SELECT id::text AS id, number FROM accounts WHERE workspace_id = $1 ORDER BY kind, label`,
    [workspaceId],
  );
  return rows.map((row) => ({ id: toNumber(row.id), number: row.number }));
}

async function accountNumbersForIn(
  tx: SqlClient,
  workspaceId: string,
  selection: SplitSelection,
): Promise<string[]> {
  const selected = new Set(ids(selection.accountIds));
  return (await accountsIn(tx, workspaceId))
    .filter((account) => selected.has(account.id))
    .map((account) => account.number);
}

async function previewSplitIn(
  tx: SqlClient,
  workspaceId: string,
  selection: SplitSelection,
): Promise<SplitPreview> {
  const numbers = await accountNumbersForIn(tx, workspaceId, selection);
  const selectedAccounts = new Set(ids(selection.accountIds));
  const selectedAssets = ids(selection.assetIds);
  const selectedGoals = ids(selection.goalIds);
  const accounts = await accountsIn(tx, workspaceId);
  const movingTransactions =
    numbers.length > 0
      ? toNumber(
          (
            await tx.get<{ n: string }>(
              `SELECT COUNT(*)::text AS n FROM transactions
                WHERE workspace_id = $1 AND deleted_at IS NULL AND account_number = ANY($2::text[])`,
              [workspaceId, numbers],
            )
          )?.n ?? 0,
        )
      : 0;
  const totalTransactions = toNumber(
    (
      await tx.get<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM transactions
          WHERE workspace_id = $1 AND deleted_at IS NULL`,
        [workspaceId],
      )
    )?.n ?? 0,
  );
  const totalAssets = toNumber(
    (
      await tx.get<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM assets WHERE workspace_id = $1`,
        [workspaceId],
      )
    )?.n ?? 0,
  );
  const movingAssets = toNumber(
    (
      await tx.get<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM assets
          WHERE workspace_id = $1 AND id = ANY($2::bigint[])`,
        [workspaceId, selectedAssets],
      )
    )?.n ?? 0,
  );
  const totalGoals = toNumber(
    (
      await tx.get<{ n: string }>(`SELECT COUNT(*)::text AS n FROM goals WHERE workspace_id = $1`, [
        workspaceId,
      ])
    )?.n ?? 0,
  );
  const movingGoals = toNumber(
    (
      await tx.get<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM goals
          WHERE workspace_id = $1 AND id = ANY($2::bigint[])`,
        [workspaceId, selectedGoals],
      )
    )?.n ?? 0,
  );
  const members = await tx.all<{ id: string; name: string }>(
    `SELECT u.id::text AS id, u.name
       FROM workspace_members m JOIN app_users u ON u.id = m.user_id
      WHERE m.workspace_id = $1 ORDER BY u.id`,
    [workspaceId],
  );
  const warnings: string[] = [];
  if (numbers.length === 0) {
    warnings.push("No account is selected; only assets and goals would move.");
  }
  if (members.length === 0) {
    warnings.push("There is no second member to remove from this workspace.");
  }
  return {
    accounts: {
      total: accounts.length,
      moving: accounts.filter((account) => selectedAccounts.has(account.id)).length,
      staying: accounts.filter((account) => !selectedAccounts.has(account.id)).length,
    },
    transactions: {
      total: totalTransactions,
      moving: movingTransactions,
      staying: totalTransactions - movingTransactions,
    },
    assets: {
      total: totalAssets,
      moving: movingAssets,
      staying: totalAssets - movingAssets,
    },
    goals: {
      total: totalGoals,
      moving: movingGoals,
      staying: totalGoals - movingGoals,
    },
    membersRemoved: members.map((member) => ({ userId: toNumber(member.id), name: member.name })),
    warnings,
  };
}

export async function previewSplit(
  client: SqlClient,
  workspaceId: string,
  selection: SplitSelection,
): Promise<SplitPreview> {
  return withWorkspace(client, workspaceId, (tx) => previewSplitIn(tx, workspaceId, selection));
}

async function createTargetWorkspace(
  tx: SqlClient,
  name: string,
): Promise<{ id: number; name: string }> {
  const clean = name.trim();
  if (!clean) throw new HouseholdError("invalid", "Workspace name is required");
  if (clean.length > 60) throw new HouseholdError("invalid", "Workspace name too long");
  const base =
    clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "workspace";
  let slug = base;
  let counter = 2;
  for (;;) {
    const exists = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM workspaces WHERE slug = $1",
      [slug],
    );
    if (!exists) break;
    slug = `${base}-${counter++}`;
  }
  const row = await tx.get<{ id: string; name: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id, name",
    [clean, slug],
  );
  if (!row) throw new HouseholdError("invalid", "Workspace creation failed");
  return { id: toNumber(row.id), name: row.name };
}

export async function applySplit(
  client: SqlClient,
  workspaceId: string,
  selection: SplitSelection,
  name: string,
  actor: string,
): Promise<SplitResult> {
  const moved = await withWorkspace(client, workspaceId, async (tx) => {
    const preview = await previewSplitIn(tx, workspaceId, selection);
    const numbers = await accountNumbersForIn(tx, workspaceId, selection);
    const selectedAccounts = new Set(ids(selection.accountIds));
    const accounts = (await accountsIn(tx, workspaceId))
      .filter((account) => selectedAccounts.has(account.id))
      .map((account) => account.id);
    const selectedAssets = ids(selection.assetIds);
    const selectedGoals = ids(selection.goalIds);
    const target = await createTargetWorkspace(tx, name.trim() || "My share");
    const targetId = String(target.id);
    if (numbers.length > 0) {
      await tx.query(
        `UPDATE transactions SET workspace_id = $1
          WHERE workspace_id = $2 AND account_number = ANY($3::text[])`,
        [targetId, workspaceId, numbers],
      );
      await tx.query(
        `UPDATE accounts SET workspace_id = $1
          WHERE workspace_id = $2 AND number = ANY($3::text[])`,
        [targetId, workspaceId, numbers],
      );
      if (accounts.length > 0) {
        await tx.query(
          `UPDATE account_shares SET workspace_id = $1
            WHERE workspace_id = $2 AND account_id = ANY($3::bigint[])`,
          [targetId, workspaceId, accounts],
        );
      }
    }
    if (selectedAssets.length > 0) {
      await tx.query(
        `UPDATE assets SET workspace_id = $1
          WHERE workspace_id = $2 AND id = ANY($3::bigint[])`,
        [targetId, workspaceId, selectedAssets],
      );
    }
    if (selectedGoals.length > 0) {
      await tx.query(
        `UPDATE goals SET workspace_id = $1
          WHERE workspace_id = $2 AND id = ANY($3::bigint[])`,
        [targetId, workspaceId, selectedGoals],
      );
    }
    const removed = await tx.all<{ user_id: string }>(
      "SELECT user_id::text AS user_id FROM workspace_members WHERE workspace_id = $1",
      [workspaceId],
    );
    if (removed.length > 0) {
      const userIds = removed.map((row) => toNumber(row.user_id));
      await tx.query("DELETE FROM user_sessions WHERE user_id = ANY($1::bigint[])", [userIds]);
      await tx.query(
        `DELETE FROM workspace_member_links
          WHERE workspace_id = $1 AND user_id = ANY($2::bigint[])`,
        [workspaceId, userIds],
      );
      await tx.query("DELETE FROM workspace_members WHERE workspace_id = $1", [workspaceId]);
    }
    await audit(
      tx,
      workspaceId,
      "workspace.split",
      "workspaces",
      workspaceId,
      null,
      { targetWorkspaceId: target.id, selection, preview },
      actor,
    );
    return { targetId, targetName: target.name, preview };
  });
  await withWorkspace(client, String(moved.targetId), async (tx) => {
    await audit(
      tx,
      String(moved.targetId),
      "workspace.split_in",
      "workspaces",
      moved.targetId,
      null,
      { fromWorkspaceId: toNumber(workspaceId), selection, preview: moved.preview },
      actor,
    );
  });
  return {
    workspaceId: toNumber(moved.targetId),
    workspaceName: moved.targetName,
    moved: moved.preview,
  };
}

// ---- Managed persons -------------------------------------------------------

export type GuardianRole = "viewer" | "editor" | "guardian";
export type PoaStatus = "none" | "pending" | "active" | "expired";

export interface ManagedPerson {
  id: number;
  workspaceId: number;
  personName: string;
  guardianUserId: number | null;
  guardianRole: GuardianRole;
  poaDate: string | null;
  poaStatus: PoaStatus;
  reviewDate: string | null;
  notes: string | null;
  createdAt: string;
}

export interface ManagedPersonInput {
  personName: string;
  guardianUserId: number | null;
  guardianRole: GuardianRole;
  poaDate?: string | null;
  poaStatus?: PoaStatus;
  reviewDate?: string | null;
  notes?: string | null;
}

export interface ManagedPersonPatch {
  guardianRole?: GuardianRole;
  poaDate?: string | null;
  poaStatus?: PoaStatus;
  reviewDate?: string | null;
  notes?: string | null;
}

export interface ManagedReminder {
  due: boolean;
  reason: "none" | "pending" | "review" | "expired";
  daysLeft: number | null;
}

export interface ManagedPeriodReport {
  from: string;
  to: string;
  income: number;
  expenses: number;
  openingBalance: number;
  closingBalance: number;
  entries: { date: string; description: string; amount: number }[];
  csv: string;
}

const GUARDIAN_ROLES: readonly GuardianRole[] = ["viewer", "editor", "guardian"];
const POA_STATUSES: readonly PoaStatus[] = ["none", "pending", "active", "expired"];

interface ManagedRow {
  id: string;
  workspaceId: string;
  personName: string;
  guardianUserId: string | null;
  guardianRole: GuardianRole;
  poaDate: string | null;
  poaStatus: PoaStatus;
  reviewDate: string | null;
  notes: string | null;
  createdAt: string;
}

const MANAGED_COLUMNS = `id::text AS id, workspace_id::text AS "workspaceId",
  person_name AS "personName", guardian_user_id::text AS "guardianUserId",
  guardian_role AS "guardianRole", poa_date::date::text AS "poaDate",
  poa_status AS "poaStatus", review_date::date::text AS "reviewDate", notes,
  ${sqlTime("created_at")} AS "createdAt"`;

function managedOf(row: ManagedRow): ManagedPerson {
  return {
    id: toNumber(row.id),
    workspaceId: toNumber(row.workspaceId),
    personName: row.personName,
    guardianUserId: row.guardianUserId == null ? null : toNumber(row.guardianUserId),
    guardianRole: row.guardianRole,
    poaDate: row.poaDate,
    poaStatus: row.poaStatus,
    reviewDate: row.reviewDate,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

async function managedPersonsInWorkspace(
  tx: SqlClient,
  workspaceId: string,
  guardianUserId: number | null,
): Promise<ManagedPerson[]> {
  const rows = await tx.all<ManagedRow>(
    guardianUserId == null
      ? `SELECT ${MANAGED_COLUMNS} FROM managed_persons
          WHERE workspace_id = $1 ORDER BY created_at DESC, id DESC`
      : `SELECT ${MANAGED_COLUMNS} FROM managed_persons
          WHERE workspace_id = $1 AND guardian_user_id = $2
          ORDER BY created_at DESC, id DESC`,
    guardianUserId == null ? [workspaceId] : [workspaceId, guardianUserId],
  );
  return rows.map(managedOf);
}

async function workspaceIds(client: SqlClient): Promise<string[]> {
  const rows = await client.all<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id",
  );
  return rows.map((row) => row.id);
}

export async function listManagedPersons(
  client: SqlClient,
  workspaceId: string,
): Promise<ManagedPerson[]> {
  return withWorkspace(client, workspaceId, (tx) =>
    managedPersonsInWorkspace(tx, workspaceId, null),
  );
}

/** Managed persons live in their own workspaces; list them the way the legacy table query did. */
export async function listManagedPersonsForGuardian(
  client: SqlClient,
  guardianUserId: number | null,
): Promise<ManagedPerson[]> {
  const all: ManagedPerson[] = [];
  for (const workspaceId of await workspaceIds(client)) {
    const rows = await withWorkspace(client, workspaceId, (tx) =>
      managedPersonsInWorkspace(tx, workspaceId, guardianUserId),
    );
    all.push(...rows);
  }
  all.sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return b.id - a.id;
  });
  return all;
}

export async function getManagedPerson(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<ManagedPerson | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<ManagedRow>(
      `SELECT ${MANAGED_COLUMNS} FROM managed_persons WHERE id = $1 AND workspace_id = $2`,
      [id, workspaceId],
    );
    return row ? managedOf(row) : null;
  });
}

export async function getManagedPersonById(
  client: SqlClient,
  id: number,
): Promise<ManagedPerson | null> {
  for (const workspaceId of await workspaceIds(client)) {
    const person = await getManagedPerson(client, workspaceId, id);
    if (person) return person;
  }
  return null;
}

async function insertManagedPerson(
  tx: SqlClient,
  targetId: string,
  input: {
    name: string;
    guardianUserId: number | null;
    role: GuardianRole;
    poaDate: string | null;
    poaStatus: PoaStatus;
    reviewDate: string | null;
    notes: string | null;
  },
): Promise<ManagedPerson> {
  const inserted = await tx.get<{ id: string }>(
    `INSERT INTO managed_persons
       (workspace_id, person_name, guardian_user_id, guardian_role, poa_date, poa_status, review_date, notes)
     VALUES ($1, $2, $3, $4, $5::date, $6, $7::date, $8) RETURNING id::text AS id`,
    [
      targetId,
      input.name,
      input.guardianUserId,
      input.role,
      input.poaDate,
      input.poaStatus,
      input.reviewDate,
      input.notes,
    ],
  );
  if (!inserted) throw new HouseholdError("invalid", "Managed person creation failed");
  const row = await tx.get<ManagedRow>(
    `SELECT ${MANAGED_COLUMNS} FROM managed_persons WHERE id = $1 AND workspace_id = $2`,
    [toNumber(inserted.id), targetId],
  );
  if (!row) throw new HouseholdError("not-found", "Managed person not found");
  const person = managedOf(row);
  await audit(tx, targetId, "managed.create", "managed_persons", person.id, null, {
    personName: person.personName,
    guardianRole: person.guardianRole,
    poaStatus: person.poaStatus,
  });
  return person;
}

function managedInputOf(input: ManagedPersonInput) {
  const name = typeof input.personName === "string" ? input.personName.trim().slice(0, 80) : "";
  if (!name) throw new HouseholdError("invalid", "personName is required");
  return {
    name,
    guardianUserId: input.guardianUserId,
    role: (GUARDIAN_ROLES.includes(input.guardianRole) ? input.guardianRole : "guardian") as GuardianRole,
    poaStatus: (POA_STATUSES.includes(input.poaStatus ?? "pending")
      ? (input.poaStatus ?? "pending")
      : "pending") as PoaStatus,
    poaDate: isDate(input.poaDate) ? input.poaDate : null,
    reviewDate: isDate(input.reviewDate) ? input.reviewDate : null,
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
  };
}

export async function createManagedPerson(
  client: SqlClient,
  workspaceId: string,
  input: ManagedPersonInput,
): Promise<ManagedPerson> {
  const clean = managedInputOf(input);
  const target = await withWorkspace(client, workspaceId, (tx) =>
    createTargetWorkspace(tx, `Managed: ${clean.name}`.slice(0, 60)),
  );
  const targetId = String(target.id);
  return withWorkspace(client, targetId, (tx) => insertManagedPerson(tx, targetId, clean));
}

/** Creates the managed person and its own workspace without an owning household context. */
export async function createManagedPersonRecord(
  client: SqlClient,
  input: ManagedPersonInput,
): Promise<ManagedPerson> {
  const clean = managedInputOf(input);
  const target = await client.transaction((tx) =>
    createTargetWorkspace(tx, `Managed: ${clean.name}`.slice(0, 60)),
  );
  const targetId = String(target.id);
  return withWorkspace(client, targetId, (tx) => insertManagedPerson(tx, targetId, clean));
}

async function updateManagedPersonIn(
  tx: SqlClient,
  workspaceId: string,
  id: number,
  patch: ManagedPersonPatch,
): Promise<ManagedPerson | null> {
  const currentRow = await tx.get<ManagedRow>(
    `SELECT ${MANAGED_COLUMNS} FROM managed_persons WHERE id = $1 AND workspace_id = $2`,
    [id, workspaceId],
  );
  if (!currentRow) return null;
  const current = managedOf(currentRow);
  const guardianRole =
    patch.guardianRole && GUARDIAN_ROLES.includes(patch.guardianRole)
      ? patch.guardianRole
      : current.guardianRole;
  const poaStatus =
    patch.poaStatus && POA_STATUSES.includes(patch.poaStatus) ? patch.poaStatus : current.poaStatus;
  const poaDate =
    patch.poaDate !== undefined
      ? isDate(patch.poaDate)
        ? patch.poaDate
        : null
      : current.poaDate;
  const reviewDate =
    patch.reviewDate !== undefined
      ? isDate(patch.reviewDate)
        ? patch.reviewDate
        : null
      : current.reviewDate;
  const notes =
    patch.notes !== undefined
      ? typeof patch.notes === "string"
        ? patch.notes.trim().slice(0, 500) || null
        : null
      : current.notes;
  await tx.query(
    `UPDATE managed_persons
        SET guardian_role = $1, poa_date = $2::date, poa_status = $3,
            review_date = $4::date, notes = $5
      WHERE id = $6 AND workspace_id = $7`,
    [guardianRole, poaDate, poaStatus, reviewDate, notes, id, workspaceId],
  );
  const updatedRow = await tx.get<ManagedRow>(
    `SELECT ${MANAGED_COLUMNS} FROM managed_persons WHERE id = $1 AND workspace_id = $2`,
    [id, workspaceId],
  );
  if (!updatedRow) return null;
  const updated = managedOf(updatedRow);
  await audit(
    tx,
    workspaceId,
    "managed.update",
    "managed_persons",
    id,
    current,
    updated,
  );
  return updated;
}

export async function updateManagedPerson(
  client: SqlClient,
  workspaceId: string,
  id: number,
  patch: ManagedPersonPatch,
): Promise<ManagedPerson | null> {
  return withWorkspace(client, workspaceId, (tx) =>
    updateManagedPersonIn(tx, workspaceId, id, patch),
  );
}

export async function updateManagedPersonById(
  client: SqlClient,
  id: number,
  patch: ManagedPersonPatch,
): Promise<ManagedPerson | null> {
  for (const workspaceId of await workspaceIds(client)) {
    const updated = await updateManagedPerson(client, workspaceId, id, patch);
    if (updated) return updated;
  }
  return null;
}

export function managedPersonReminder(person: ManagedPerson, today: string): ManagedReminder {
  if (person.poaStatus === "pending") return { due: true, reason: "pending", daysLeft: null };
  if (person.poaStatus === "expired") return { due: true, reason: "expired", daysLeft: null };
  const target = person.reviewDate ?? person.poaDate;
  if (!target) return { due: false, reason: "none", daysLeft: null };
  const days = Math.round(
    (Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  return { due: days <= 60, reason: "review", daysLeft: days };
}

function buildManagedReport(input: {
  from: string;
  to: string;
  openingBalance: number;
  entries: { date: string; description: string; amount: number }[];
}): ManagedPeriodReport {
  const entries = input.entries
    .filter((entry) => entry.date >= input.from && entry.date <= input.to)
    .sort((a, b) => a.date.localeCompare(b.date));
  const income = round(
    entries.filter((entry) => entry.amount > 0).reduce((sum, entry) => sum + entry.amount, 0),
  );
  const expenses = round(
    Math.abs(
      entries.filter((entry) => entry.amount < 0).reduce((sum, entry) => sum + entry.amount, 0),
    ),
  );
  const closingBalance = round(input.openingBalance + income - expenses);
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const csv = [
    "date,description,amount",
    ...entries.map((entry) => [entry.date, escape(entry.description), entry.amount].join(",")),
    `summary,income,${income}`,
    `summary,expenses,${expenses}`,
    `summary,opening,${input.openingBalance}`,
    `summary,closing,${closingBalance}`,
  ].join("\n");
  return {
    from: input.from,
    to: input.to,
    income,
    expenses,
    openingBalance: input.openingBalance,
    closingBalance,
    entries,
    csv,
  };
}

export async function managedPersonReport(
  client: SqlClient,
  workspaceId: string,
  person: ManagedPerson,
  from: string,
  to: string,
  openingBalance = 0,
): Promise<ManagedPeriodReport> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ date: string; description: string; amount: string }>(
      `SELECT date::date::text AS date, description, charged_amount::text AS amount
         FROM transactions
        WHERE workspace_id = $1 AND deleted_at IS NULL AND status = 'completed'
          AND date >= $2::date AND date <= $3::date
        ORDER BY date, id`,
      [workspaceId, from, to],
    );
    return buildManagedReport({
      from,
      to,
      openingBalance,
      entries: rows.map((row) => ({
        date: row.date,
        description: row.description,
        amount: toNumber(row.amount),
      })),
    });
  });
}

// ---- Care costs ------------------------------------------------------------

export interface CareCost {
  id: number;
  person: string;
  date: string;
  category: string;
  amount: number;
  benefit: number;
  outOfPocket: number;
  notes: string | null;
}

export interface CareCostInput {
  person?: string;
  date?: string;
  category?: string;
  amount?: number;
  benefit?: number;
  notes?: string;
}

export interface CareSummary {
  total: number;
  benefit: number;
  outOfPocket: number;
  byCategory: { category: string; total: number; outOfPocket: number }[];
}

async function listCareCostsIn(tx: SqlClient, workspaceId: string): Promise<CareCost[]> {
  const rows = await tx.all<{
    id: string;
    person: string;
    date: string;
    category: string;
    amount: string;
    benefit: string;
    notes: string | null;
  }>(
    `SELECT id::text AS id, person, date::date::text AS date, category,
            amount::text AS amount, benefit::text AS benefit, notes
       FROM care_costs WHERE workspace_id = $1 ORDER BY date DESC, id DESC`,
    [workspaceId],
  );
  return rows.map((row) => {
    const amount = toNumber(row.amount);
    const benefit = toNumber(row.benefit);
    return {
      id: toNumber(row.id),
      person: row.person,
      date: row.date,
      category: row.category,
      amount,
      benefit,
      outOfPocket: round(Math.max(0, amount - benefit)),
      notes: row.notes,
    };
  });
}

export async function listCareCosts(client: SqlClient, workspaceId: string): Promise<CareCost[]> {
  return withWorkspace(client, workspaceId, (tx) => listCareCostsIn(tx, workspaceId));
}

export async function createCareCost(
  client: SqlClient,
  workspaceId: string,
  input: CareCostInput,
): Promise<CareCost | null> {
  const person = typeof input.person === "string" ? input.person.trim().slice(0, 120) : "";
  const amount = strictNumber(input.amount);
  const benefit = input.benefit == null ? 0 : strictNumber(input.benefit);
  if (
    !person ||
    !isDate(input.date) ||
    amount == null ||
    amount < 0 ||
    benefit == null ||
    benefit < 0
  )
    return null;
  const category =
    typeof input.category === "string" && input.category.trim()
      ? input.category.trim().slice(0, 60)
      : "other";
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO care_costs (workspace_id, person, date, category, amount, benefit, notes)
       VALUES ($1, $2, $3::date, $4, $5, $6, $7) RETURNING id::text AS id`,
      [
        workspaceId,
        person,
        input.date ?? "",
        category,
        round(amount),
        round(Math.min(benefit, amount)),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    const cost = (await listCareCostsIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    if (cost) {
      await audit(tx, workspaceId, "household.care_cost.create", "care_costs", id, null, cost);
    }
    return cost;
  });
}

export async function deleteCareCost(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = (await listCareCostsIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    if (!before) return false;
    const result = await tx.query("DELETE FROM care_costs WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    if ((result.rowCount ?? 0) <= 0) return false;
    await audit(tx, workspaceId, "household.care_cost.delete", "care_costs", id, before, null);
    return true;
  });
}

export async function careSummary(client: SqlClient, workspaceId: string): Promise<CareSummary> {
  return withWorkspace(client, workspaceId, async (tx) => {
    return summarizeCare(await listCareCostsIn(tx, workspaceId));
  });
}

function summarizeCare(rows: CareCost[]): CareSummary {
  const byCategory = new Map<string, { total: number; outOfPocket: number }>();
  let total = 0;
  let benefit = 0;
  for (const row of rows) {
    total += row.amount;
    benefit += row.benefit;
    const current = byCategory.get(row.category) ?? { total: 0, outOfPocket: 0 };
    current.total += row.amount;
    current.outOfPocket += row.outOfPocket;
    byCategory.set(row.category, current);
  }
  return {
    total: round(total),
    benefit: round(benefit),
    outOfPocket: round(Math.max(0, total - benefit)),
    byCategory: [...byCategory.entries()]
      .map(([category, value]) => ({
        category,
        total: round(value.total),
        outOfPocket: round(value.outOfPocket),
      }))
      .sort((a, b) => b.outOfPocket - a.outOfPocket),
  };
}

// ---- Child support ---------------------------------------------------------

export interface SupportSchedule {
  months: number;
  currentMonthly: number;
  expected: number;
  paid: number;
  arrears: number;
}

function monthsBetween(start: string, through: string): number {
  const [sy, sm] = start.split("-").map(Number);
  const [ty, tm] = through.split("-").map(Number);
  if (!sy || !sm || !ty || !tm) return 0;
  return Math.max(0, (ty - sy) * 12 + (tm - sm) + 1);
}

function indexedMonthly(base: number, annualPct: number, yearsElapsed: number): number {
  const value = Math.max(0, base) * (1 + Math.max(0, annualPct) / 100) ** Math.max(0, yearsElapsed);
  return Math.round(value * 100) / 100;
}

export function supportSchedule(input: {
  baseMonthly: number;
  annualIndexPct: number;
  startDate: string;
  throughDate: string;
  payments: { paidAt: string; amount: number }[];
}): SupportSchedule {
  const months = monthsBetween(input.startDate, input.throughDate);
  const startYear = Number(input.startDate.slice(0, 4));
  const throughYear = Number(input.throughDate.slice(0, 4));
  const years = Math.max(0, throughYear - startYear);
  let expected = 0;
  for (let index = 0; index < months; index++) {
    const date = new Date(`${input.startDate}T12:00:00`);
    date.setMonth(date.getMonth() + index);
    const elapsed = Math.max(0, date.getFullYear() - startYear);
    expected += indexedMonthly(input.baseMonthly, input.annualIndexPct, elapsed);
  }
  const paid = input.payments
    .filter((payment) => payment.paidAt <= input.throughDate)
    .reduce((sum, payment) => sum + Math.max(0, payment.amount), 0);
  return {
    months,
    currentMonthly: indexedMonthly(input.baseMonthly, input.annualIndexPct, years),
    expected: round(expected),
    paid: round(paid),
    arrears: round(Math.max(0, expected - paid)),
  };
}

export interface ChildSupportPayment {
  id: number;
  paidAt: string;
  amount: number;
  notes: string | null;
}

export interface ChildSupportArrangement {
  id: number;
  payer: string;
  recipient: string;
  startDate: string;
  baseMonthly: number;
  annualIndexPct: number;
  notes: string | null;
  payments: ChildSupportPayment[];
  schedule: SupportSchedule;
}

export interface ChildSupportInput {
  payer?: string;
  recipient?: string;
  startDate?: string;
  baseMonthly?: number;
  annualIndexPct?: number;
  notes?: string;
}

export interface ChildSupportPaymentInput {
  paidAt?: string;
  amount?: number;
  notes?: string;
}

async function listChildSupportIn(
  tx: SqlClient,
  workspaceId: string,
  throughDate: string,
): Promise<ChildSupportArrangement[]> {
  const rows = await tx.all<{
    id: string;
    payer: string;
    recipient: string;
    startDate: string;
    baseMonthly: string;
    annualIndexPct: string;
    notes: string | null;
  }>(
    `SELECT id::text AS id, payer, recipient, start_date::date::text AS "startDate",
            base_monthly::text AS "baseMonthly", annual_index_pct::text AS "annualIndexPct", notes
       FROM child_support WHERE workspace_id = $1 ORDER BY start_date DESC, id DESC`,
    [workspaceId],
  );
  const paymentRows = await tx.all<{
    id: string;
    supportId: string;
    paidAt: string;
    amount: string;
    notes: string | null;
  }>(
    `SELECT p.id::text AS id, p.support_id::text AS "supportId",
            p.paid_at::date::text AS "paidAt", p.amount::text AS amount, p.notes
       FROM child_support_payments p
       JOIN child_support c ON c.id = p.support_id AND c.workspace_id = $1
      ORDER BY p.paid_at DESC, p.id DESC`,
    [workspaceId],
  );
  const bySupport = new Map<number, ChildSupportPayment[]>();
  for (const row of paymentRows) {
    const payment: ChildSupportPayment = {
      id: toNumber(row.id),
      paidAt: row.paidAt,
      amount: toNumber(row.amount),
      notes: row.notes,
    };
    const supportId = toNumber(row.supportId);
    const list = bySupport.get(supportId) ?? [];
    list.push(payment);
    bySupport.set(supportId, list);
  }
  return rows.map((row) => {
    const id = toNumber(row.id);
    const payments = bySupport.get(id) ?? [];
    const baseMonthly = toNumber(row.baseMonthly);
    const annualIndexPct = toNumber(row.annualIndexPct);
    return {
      id,
      payer: row.payer,
      recipient: row.recipient,
      startDate: row.startDate,
      baseMonthly,
      annualIndexPct,
      notes: row.notes,
      payments,
      schedule: supportSchedule({
        baseMonthly,
        annualIndexPct,
        startDate: row.startDate,
        throughDate,
        payments,
      }),
    };
  });
}

export async function listChildSupport(
  client: SqlClient,
  workspaceId: string,
  throughDate = israelToday(),
): Promise<ChildSupportArrangement[]> {
  return withWorkspace(client, workspaceId, (tx) =>
    listChildSupportIn(tx, workspaceId, throughDate),
  );
}

export async function createChildSupport(
  client: SqlClient,
  workspaceId: string,
  input: ChildSupportInput,
): Promise<ChildSupportArrangement | null> {
  const payer = typeof input.payer === "string" ? input.payer.trim().slice(0, 120) : "";
  const recipient = typeof input.recipient === "string" ? input.recipient.trim().slice(0, 120) : "";
  const baseMonthly = strictNumber(input.baseMonthly);
  const annualIndexPct = input.annualIndexPct == null ? 0 : strictNumber(input.annualIndexPct);
  if (
    !payer ||
    !recipient ||
    !isDate(input.startDate) ||
    baseMonthly == null ||
    baseMonthly < 0 ||
    annualIndexPct == null ||
    annualIndexPct < 0
  )
    return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO child_support
         (workspace_id, payer, recipient, start_date, base_monthly, annual_index_pct, notes)
       VALUES ($1, $2, $3, $4::date, $5, $6, $7) RETURNING id::text AS id`,
      [
        workspaceId,
        payer,
        recipient,
        input.startDate ?? "",
        round(baseMonthly),
        round(annualIndexPct),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    const arrangement =
      (await listChildSupportIn(tx, workspaceId, israelToday())).find((row) => row.id === id) ??
      null;
    if (arrangement) {
      await audit(
        tx,
        workspaceId,
        "household.child_support.create",
        "child_support",
        id,
        null,
        arrangement,
      );
    }
    return arrangement;
  });
}

export async function deleteChildSupport(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before =
      (await listChildSupportIn(tx, workspaceId, israelToday())).find((row) => row.id === id) ??
      null;
    if (!before) return false;
    const result = await tx.query("DELETE FROM child_support WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    if ((result.rowCount ?? 0) <= 0) return false;
    await audit(
      tx,
      workspaceId,
      "household.child_support.delete",
      "child_support",
      id,
      before,
      null,
    );
    return true;
  });
}

export async function addChildSupportPayment(
  client: SqlClient,
  workspaceId: string,
  supportId: number,
  input: ChildSupportPaymentInput,
): Promise<boolean> {
  const amount = strictNumber(input.amount);
  if (!isDate(input.paidAt) || amount == null || amount < 0) return false;
  return withWorkspace(client, workspaceId, async (tx) => {
    const owned = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM child_support WHERE workspace_id = $1 AND id = $2",
      [workspaceId, supportId],
    );
    if (!owned) return false;
    const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO child_support_payments (support_id, paid_at, amount, notes)
       VALUES ($1, $2::date, $3, $4) RETURNING id::text AS id`,
      [supportId, input.paidAt ?? "", round(amount), notes],
    );
    if (!inserted) return false;
    await audit(
      tx,
      workspaceId,
      "household.child_support.payment",
      "child_support_payments",
      toNumber(inserted.id),
      null,
      { supportId, paidAt: input.paidAt, amount: round(amount), notes },
    );
    return true;
  });
}

// ---- External payments -----------------------------------------------------

export interface ExternalPayment {
  id: number;
  date: string;
  description: string;
  category: string;
  amount: number;
  paidBy: string;
  householdSharePct: number;
  householdShare: number;
  notes: string | null;
}

export interface ExternalPaymentInput {
  date?: string;
  description?: string;
  category?: string;
  amount?: number;
  paidBy?: string;
  householdSharePct?: number;
  notes?: string;
}

export interface ExternalPaymentSummary {
  total: number;
  householdShare: number;
  byCategory: { category: string; total: number; householdShare: number }[];
}

async function listExternalPaymentsIn(
  tx: SqlClient,
  workspaceId: string,
): Promise<ExternalPayment[]> {
  const rows = await tx.all<{
    id: string;
    date: string;
    description: string;
    category: string;
    amount: string;
    paidBy: string;
    householdSharePct: string;
    notes: string | null;
  }>(
    `SELECT id::text AS id, date::date::text AS date, description, category,
            amount::text AS amount, paid_by AS "paidBy",
            household_share_pct::text AS "householdSharePct", notes
       FROM external_payments WHERE workspace_id = $1 ORDER BY date DESC, id DESC`,
    [workspaceId],
  );
  return rows.map((row) => {
    const amount = toNumber(row.amount);
    const householdSharePct = toNumber(row.householdSharePct);
    return {
      id: toNumber(row.id),
      date: row.date,
      description: row.description,
      category: row.category,
      amount,
      paidBy: row.paidBy,
      householdSharePct,
      householdShare: round((amount * householdSharePct) / 100),
      notes: row.notes,
    };
  });
}

export async function listExternalPayments(
  client: SqlClient,
  workspaceId: string,
): Promise<ExternalPayment[]> {
  return withWorkspace(client, workspaceId, (tx) => listExternalPaymentsIn(tx, workspaceId));
}

export async function createExternalPayment(
  client: SqlClient,
  workspaceId: string,
  input: ExternalPaymentInput,
): Promise<ExternalPayment | null> {
  const description =
    typeof input.description === "string" ? input.description.trim().slice(0, 200) : "";
  const paidBy = typeof input.paidBy === "string" ? input.paidBy.trim().slice(0, 120) : "";
  const category =
    typeof input.category === "string" && input.category.trim()
      ? input.category.trim().slice(0, 60)
      : "other";
  const amount = strictNumber(input.amount);
  const share = input.householdSharePct == null ? 50 : strictNumber(input.householdSharePct);
  if (
    !description ||
    !paidBy ||
    !isDate(input.date) ||
    amount == null ||
    amount < 0 ||
    share == null ||
    share < 0 ||
    share > 100
  )
    return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO external_payments
         (workspace_id, date, description, category, amount, paid_by, household_share_pct, notes)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8) RETURNING id::text AS id`,
      [
        workspaceId,
        input.date ?? "",
        description,
        category,
        round(amount),
        paidBy,
        round(share),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ],
    );
    if (!inserted) return null;
    const id = toNumber(inserted.id);
    const payment =
      (await listExternalPaymentsIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    if (payment) {
      await audit(
        tx,
        workspaceId,
        "household.external_payment.create",
        "external_payments",
        id,
        null,
        payment,
      );
    }
    return payment;
  });
}

export async function deleteExternalPayment(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before =
      (await listExternalPaymentsIn(tx, workspaceId)).find((row) => row.id === id) ?? null;
    if (!before) return false;
    const result = await tx.query(
      "DELETE FROM external_payments WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if ((result.rowCount ?? 0) <= 0) return false;
    await audit(
      tx,
      workspaceId,
      "household.external_payment.delete",
      "external_payments",
      id,
      before,
      null,
    );
    return true;
  });
}

function summarizeExternalPayments(rows: ExternalPayment[]): ExternalPaymentSummary {
  const byCategory = new Map<string, { total: number; householdShare: number }>();
  let total = 0;
  let householdShare = 0;
  for (const row of rows) {
    total += row.amount;
    householdShare += row.householdShare;
    const current = byCategory.get(row.category) ?? { total: 0, householdShare: 0 };
    current.total += row.amount;
    current.householdShare += row.householdShare;
    byCategory.set(row.category, current);
  }
  return {
    total: round(total),
    householdShare: round(householdShare),
    byCategory: [...byCategory.entries()]
      .map(([category, value]) => ({
        category,
        total: round(value.total),
        householdShare: round(value.householdShare),
      }))
      .sort((a, b) => b.householdShare - a.householdShare),
  };
}

export async function externalPaymentSummary(
  client: SqlClient,
  workspaceId: string,
): Promise<ExternalPaymentSummary> {
  return withWorkspace(client, workspaceId, async (tx) =>
    summarizeExternalPayments(await listExternalPaymentsIn(tx, workspaceId)),
  );
}

// ---- Roommates view --------------------------------------------------------

export interface RoommateTransaction {
  id: number;
  date: string;
  description: string;
  chargedAmount: number;
}

export interface RoommateView {
  transactions: RoommateTransaction[];
  total: number;
  payments: ExternalPayment[];
  summary: ExternalPaymentSummary;
}

export async function getRoommates(client: SqlClient, workspaceId: string): Promise<RoommateView> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      date: string;
      description: string;
      chargedAmount: string;
    }>(
      `SELECT t.id::text AS id, t.date::date::text AS date, t.description,
              t.charged_amount::text AS "chargedAmount"
         FROM transactions t
        WHERE t.workspace_id = $1 AND t.deleted_at IS NULL
          AND EXISTS (
            SELECT 1 FROM transaction_tags tt
             WHERE tt.transaction_id = t.id AND tt.tag IN ('shared', 'משותף', 'partagé', 'partagée') AND tt.workspace_id = $1
          )
        ORDER BY t.date DESC, t.id DESC LIMIT 200`,
      [workspaceId],
    );
    const transactions = rows.map((row) => ({
      id: toNumber(row.id),
      date: row.date,
      description: row.description,
      chargedAmount: toNumber(row.chargedAmount),
    }));
    const payments = await listExternalPaymentsIn(tx, workspaceId);
    return {
      transactions,
      total: round(transactions.reduce((sum, row) => sum + Math.abs(row.chargedAmount), 0)),
      payments,
      summary: summarizeExternalPayments(payments),
    };
  });
}
