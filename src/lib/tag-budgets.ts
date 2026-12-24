/**
 * Tag budgets: a budget per tag across categories, tag analysis for a period, a merge that keeps
 * history, and the 50/30/20 view when the household classifies tags as needs, wants and savings.
 */
type TagClass = "need" | "want" | "saving";

export interface TagBudget {
  tag: string;
  monthlyAmount: number;
  /** Optional class, used by the 50/30/20 comparison. */
  class?: TagClass | null;
}

export interface TagRow {
  amount: number;
  kind: "expense" | "income" | "transfer";
  tags: string[];
  categoryName?: string | null;
  date?: string;
}

export interface TagTotal {
  tag: string;
  spent: number;
  refunded: number;
  net: number;
  share: number;
  transactions: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** Expense spending per tag. A refund (a negative expense) reduces the tag's net, never goes below 0. */
export function tagTotals(rows: TagRow[]): TagTotal[] {
  const map = new Map<string, TagTotal>();
  let total = 0;
  for (const row of rows) {
    if (row.kind !== "expense") continue;
    const spent = row.amount > 0 ? row.amount : 0;
    const refunded = row.amount < 0 ? -row.amount : 0;
    total += spent - refunded;
    for (const raw of new Set(row.tags.map((tag) => tag.trim()).filter(Boolean))) {
      const tag = raw.slice(0, 40);
      const found = map.get(tag) ?? {
        tag,
        spent: 0,
        refunded: 0,
        net: 0,
        share: 0,
        transactions: 0,
      };
      found.spent += spent;
      found.refunded += refunded;
      found.transactions++;
      map.set(tag, found);
    }
  }
  return [...map.values()]
    .map((row) => ({
      ...row,
      spent: round2(row.spent),
      refunded: round2(row.refunded),
      net: round2(Math.max(0, row.spent - row.refunded)),
      share: total > 0 ? round2((Math.max(0, row.spent - row.refunded) / total) * 100) : 0,
    }))
    .sort((a, b) => b.net - a.net || a.tag.localeCompare(b.tag));
}

/** One tag's budget progress, with the remaining amount and the percent used. */
export function tagBudgetProgress(
  budget: TagBudget,
  rows: TagRow[],
): { tag: string; budget: number; spent: number; remaining: number; usedPct: number } {
  const total = tagTotals(rows).find((row) => row.tag === budget.tag);
  const spent = total?.net ?? 0;
  const amount = positive(budget.monthlyAmount);
  return {
    tag: budget.tag,
    budget: round2(amount),
    spent,
    remaining: round2(amount - spent),
    usedPct: amount > 0 ? round2((spent / amount) * 100) : 0,
  };
}

/** Validate a tag budget list: unique tags, non-negative amounts, no more than 50 rows. */
export function parseTagBudgets(raw: unknown): TagBudget[] | string {
  if (!Array.isArray(raw)) return "tag budgets must be a list";
  if (raw.length > 50) return "too many tag budgets";
  const seen = new Set<string>();
  const out: TagBudget[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return "invalid tag budget";
    const body = entry as Record<string, unknown>;
    const tag = typeof body.tag === "string" ? body.tag.trim().slice(0, 40) : "";
    const rawAmount = body.monthlyAmount;
    const amount =
      typeof rawAmount === "number"
        ? rawAmount
        : typeof rawAmount === "string" && rawAmount.trim() !== ""
          ? Number(rawAmount)
          : Number.NaN;
    if (!tag) return "a tag budget needs a tag";
    if (seen.has(tag)) return `duplicate tag: ${tag}`;
    if (!Number.isFinite(amount) || amount < 0 || amount > 1e9) return `invalid amount for ${tag}`;
    const cls = body.class;
    if (cls != null && cls !== "need" && cls !== "want" && cls !== "saving")
      return `invalid class for ${tag}`;
    seen.add(tag);
    out.push({ tag, monthlyAmount: round2(amount), class: (cls as TagClass) ?? null });
  }
  return out;
}

/**
 * Merge one tag into another and keep history: every historical row is re-tagged by the caller in a
 * transaction; this function returns the mapping and the budget to keep.
 */
export function mergeTags(
  budgets: TagBudget[],
  from: string,
  into: string,
): { mapping: Record<string, string>; budgets: TagBudget[]; warnings: string[] } {
  const source = budgets.find((budget) => budget.tag === from);
  const target = budgets.find((budget) => budget.tag === into);
  if (!target && source) {
    return {
      mapping: { [from]: into },
      budgets: budgets.map((budget) => (budget.tag === from ? { ...budget, tag: into } : budget)),
      warnings: ["The target tag has no budget; the source budget was renamed."],
    };
  }
  return {
    mapping: { [from]: into },
    budgets: budgets.filter((budget) => budget.tag !== from),
    warnings: source
      ? [`The ${from} budget was removed; its allocation is not added to ${into}.`]
      : [],
  };
}

export interface FiftyThirtyTwenty {
  income: number;
  need: number;
  want: number;
  saving: number;
  unclassified: number;
  pct: { need: number; want: number; saving: number };
  target: { need: number; want: number; saving: number };
  deviation: { need: number; want: number; saving: number };
}

/** Compare spending with the 50/30/20 rule of thumb, using the tag classes the household set. */
export function fiftyThirtyTwenty(
  rows: TagRow[],
  batches: TagBudget[],
  income: number,
): FiftyThirtyTwenty {
  const classOf = new Map(batches.map((budget) => [budget.tag, budget.class ?? null]));
  const spent: Record<TagClass | "unclassified", number> = {
    need: 0,
    want: 0,
    saving: 0,
    unclassified: 0,
  };
  const seen = new Set<TagRow>();
  for (const row of rows) {
    if (row.kind !== "expense" || row.amount === 0 || seen.has(row)) continue;
    seen.add(row);
    const classes = new Set(
      row.tags.map((tag) => classOf.get(tag)).filter((value): value is TagClass => Boolean(value)),
    );
    if (classes.size === 1) {
      const cls = [...classes][0];
      spent[cls] += row.amount;
    } else spent.unclassified += row.amount;
  }
  for (const key of Object.keys(spent) as (TagClass | "unclassified")[]) {
    spent[key] = Math.max(0, spent[key]);
  }
  const total = spent.need + spent.want + spent.saving + spent.unclassified;
  const base = positive(income);
  const pct = (value: number) => (total > 0 ? round2((value / total) * 100) : 0);
  const target = { need: base * 0.5, want: base * 0.3, saving: base * 0.2 };
  return {
    income: round2(base),
    ...{
      need: round2(spent.need),
      want: round2(spent.want),
      saving: round2(spent.saving),
      unclassified: round2(spent.unclassified),
    },
    pct: { need: pct(spent.need), want: pct(spent.want), saving: pct(spent.saving) },
    target,
    deviation: {
      need: round2(spent.need - target.need),
      want: round2(spent.want - target.want),
      saving: round2(spent.saving - target.saving),
    },
  };
}
