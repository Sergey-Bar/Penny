/**
 * Household privacy, consent and transitions.
 *
 * A member sees their own rows, rows shared with the household and totals-only rows (the number
 * without the transactions). A separation plan is a dry run: it lists what moves, what stays and
 * what is copied, and the totals reconcile before anything is applied. A managed person keeps a
 * guardian role distinct from viewer and editor, and a period report for the reporting duty.
 */

export type Visibility = "private" | "totals" | "shared";
type ShareKind = "account" | "asset" | "goal";

export interface HouseholdItem {
  id: string;
  kind: ShareKind;
  name: string;
  /** The member who owns the row; "shared" for a jointly owned row. */
  ownerMemberId: string;
  /** Value in ILS, used for totals and reconciliation. */
  value: number;
  /** Default visibility when no consent row exists. */
  visibility?: Visibility;
  /** The origin: brought into the relationship, earned during it or jointly bought. */
  origin?: "before" | "during" | "joint" | "gift" | "inheritance";
}

export interface ConsentRow {
  memberId: string;
  itemId: string;
  visibility: Visibility;
  updatedAt: string;
}

export interface ConsentAudit {
  memberId: string;
  itemId: string;
  from: Visibility;
  to: Visibility;
  at: string;
}

/** One item as a specific viewer may see it. */
export interface VisibleItem extends HouseholdItem {
  visibility: Visibility;
  /** True when only the amount is visible (totals-only). */
  totalsOnly: boolean;
}

/** The default: an owner sees their own row, everyone else sees a shared row only. */
export function effectiveVisibility(
  item: HouseholdItem,
  viewerId: string,
  consents: ConsentRow[] = [],
): Visibility {
  const consent = consents.find((row) => row.itemId === item.id && row.memberId === viewerId);
  if (consent) return consent.visibility;
  if (item.visibility) return item.visibility;
  if (item.ownerMemberId === viewerId) return "shared";
  // Joint rows are shared by default; a personally owned row is private.
  return item.ownerMemberId === "shared" ? "shared" : "private";
}

/** Server-side filter: private rows disappear for other members, totals-only rows keep the value. */
export function visibleToMember(
  items: HouseholdItem[],
  viewerId: string,
  consents: ConsentRow[] = [],
): VisibleItem[] {
  return items.flatMap((item) => {
    const visibility = effectiveVisibility(item, viewerId, consents);
    if (visibility === "private" && item.ownerMemberId !== viewerId) return [];
    return [{ ...item, visibility, totalsOnly: visibility === "totals" }];
  });
}

/** The household total a member may see: shared values plus totals-only values, never private. */
export function householdTotal(
  items: HouseholdItem[],
  viewerId: string,
  consents: ConsentRow[] = [],
): { total: number; visible: number; privateHidden: number } {
  const visible = visibleToMember(items, viewerId, consents);
  const total = visible.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const hidden = items.filter(
    (item) =>
      effectiveVisibility(item, viewerId, consents) === "private" &&
      item.ownerMemberId !== viewerId,
  );
  return {
    total: Math.round(total * 100) / 100,
    visible: visible.length,
    privateHidden: hidden.length,
  };
}

/** Change a member's consent and return both the new row and the audit record. */
export function setConsent(input: {
  memberId: string;
  itemId: string;
  from: Visibility;
  to: Visibility;
  at: string;
}): { consent: ConsentRow; audit: ConsentAudit } {
  return {
    consent: {
      memberId: input.memberId,
      itemId: input.itemId,
      visibility: input.to,
      updatedAt: input.at,
    },
    audit: {
      memberId: input.memberId,
      itemId: input.itemId,
      from: input.from,
      to: input.to,
      at: input.at,
    },
  };
}

export interface SeparationPlan {
  moves: HouseholdItem[];
  stays: HouseholdItem[];
  copies: (HouseholdItem & { share: number })[];
  moveTotal: number;
  stayTotal: number;
  reconciliation: number;
  warnings: string[];
}

/**
 * Dry-run a separation: rows owned solely by the leaving member move, shared rows are copied with
 * the leaving member's half, and everyone else's rows stay. Nothing is written.
 */
export function planSeparation(input: {
  items: HouseholdItem[];
  leavingMemberId: string;
}): SeparationPlan {
  const moves: HouseholdItem[] = [];
  const stays: HouseholdItem[] = [];
  const copies: (HouseholdItem & { share: number })[] = [];
  for (const item of input.items) {
    if (item.ownerMemberId === input.leavingMemberId) moves.push(item);
    else if (item.ownerMemberId === "shared") {
      copies.push({ ...item, share: 0.5 });
      stays.push({ ...item, value: item.value * 0.5 });
    } else stays.push(item);
  }
  const sum = (rows: { value: number }[]) =>
    Math.round(rows.reduce((total, row) => total + Math.max(0, row.value), 0) * 100) / 100;
  const moveTotal = sum(moves) + sum(copies.map((copy) => ({ value: copy.value * copy.share })));
  const stayTotal = sum(stays);
  const all = sum(input.items);
  return {
    moves,
    stays,
    copies,
    moveTotal,
    stayTotal,
    reconciliation: Math.round((moveTotal + stayTotal - all) * 100) / 100,
    warnings:
      copies.length > 0 ? ["Shared rows are copied at 50%; review the share before applying."] : [],
  };
}

/** Assets and liabilities in a dated snapshot for resource balancing, with "no data" kept. */
export interface DatedAsset {
  id: string;
  name: string;
  value: number | null;
  asOf: string | null;
  kind: ShareKind;
}

export function resourceBalance(assets: DatedAsset[]): {
  known: number;
  missing: number;
  rows: (DatedAsset & { known: boolean })[];
  asOf: string | null;
} {
  const rows = assets.map((asset) => ({ ...asset, known: asset.value != null }));
  const dates = assets.map((asset) => asset.asOf).filter((date): date is string => Boolean(date));
  return {
    known: Math.round(rows.reduce((sum, row) => sum + (row.value ?? 0), 0) * 100) / 100,
    missing: rows.filter((row) => !row.known).length,
    rows,
    asOf: dates.length ? dates.sort().at(-1)! : null,
  };
}

export type GuardianRole = "viewer" | "editor" | "guardian";

export interface ManagedPerson {
  id: string;
  name: string;
  guardianName: string;
  role: GuardianRole;
  poaDate: string | null;
  poaStatus: "none" | "pending" | "active" | "expired";
  accounts: { id: string; name: string; balance: number }[];
  benefits: { id: string; name: string; monthly: number }[];
  careCosts: { id: string; name: string; monthly: number }[];
  /** The date the power of attorney must be reviewed. */
  reviewDate?: string | null;
}

/** What each role may do: a guardian manages and exports, an editor edits, a viewer reads. */
export function canManage(
  role: GuardianRole,
  action: "read" | "edit" | "export" | "manage",
): boolean {
  if (action === "read") return true;
  if (action === "edit") return role === "editor" || role === "guardian";
  return role === "guardian";
}

export interface PeriodReport {
  from: string;
  to: string;
  income: number;
  expenses: number;
  openingBalance: number;
  closingBalance: number;
  entries: { date: string; description: string; amount: number }[];
  csv: string;
}

/** A period report of income, expenses and balances for a managed person. */
export function managedPeriodReport(input: {
  person: ManagedPerson;
  from: string;
  to: string;
  openingBalance: number;
  entries: { date: string; description: string; amount: number }[];
}): PeriodReport {
  const entries = input.entries
    .filter((entry) => entry.date >= input.from && entry.date <= input.to)
    .sort((a, b) => a.date.localeCompare(b.date));
  const income =
    Math.round(
      entries.filter((entry) => entry.amount > 0).reduce((sum, entry) => sum + entry.amount, 0) *
        100,
    ) / 100;
  const expenses =
    Math.round(
      Math.abs(
        entries.filter((entry) => entry.amount < 0).reduce((sum, entry) => sum + entry.amount, 0),
      ) * 100,
    ) / 100;
  const closingBalance = Math.round((input.openingBalance + income - expenses) * 100) / 100;
  const escape = (value: string) => {
    const guarded = /^\s*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${guarded.replace(/"/g, '""')}"`;
  };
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

/** A power-of-attorney reminder: pending activation or a review inside 60 days. */
export function poaReminder(
  person: Pick<ManagedPerson, "poaDate" | "poaStatus" | "reviewDate">,
  today: string,
): { due: boolean; reason: "none" | "pending" | "review" | "expired"; daysLeft: number | null } {
  if (person.poaStatus === "pending") return { due: true, reason: "pending", daysLeft: null };
  if (person.poaStatus === "expired") return { due: true, reason: "expired", daysLeft: null };
  const target = person.reviewDate ?? person.poaDate;
  if (!target) return { due: false, reason: "none", daysLeft: null };
  const days = Math.round(
    (Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  return { due: days <= 60, reason: "review", daysLeft: days };
}
