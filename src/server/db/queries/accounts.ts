import "server-only";

import {
  addRegistryAliases,
  findRegistryLabelCandidates,
  getImportAccountBalance,
  getRegistryAccount,
  getRegistryAccountByAliasNormalized,
  getRegistryAccountByLabel,
  insertRegistryAccount,
  listCardCyclesPg,
  listRegistryAccounts,
  listRegistryAccountsByNumber,
  listRegistryAccountsByNumberOrdered,
  markRegistryAccountSynced,
  mergeRegistryAccounts,
  updateRegistryAccountCardCycle,
  updateRegistryAccountOwnership,
  upsertImportAccountBalance,
  type RegistryAlias,
  type SqlClient,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import type { Account, AccountBalanceRow } from "@/lib/types";
import type { BalanceSource } from "./balance-upsert";

const CARD_PROVIDERS = new Set(["isracard", "cal", "max", "amex", "beyahadBishvilha", "behatsdaa"]);
const MANUAL_PROVIDERS = new Set(["cash", "manual"]);

const workspaceKey = (workspaceId: number): string => String(workspaceId);

export function accountKindForProvider(provider: string): "bank" | "card" | "other" {
  if (CARD_PROVIDERS.has(provider)) return "card";
  if (MANUAL_PROVIDERS.has(provider) || provider === "file") return "other";
  return "bank";
}

export function normalizeAccountAlias(value: string): string {
  return value
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\s"'׳״:*()]+/g, " ")
    .trim()
    .toLowerCase();
}

export function slugifyAccount(value: string): string {
  const slug = normalizeAccountAlias(value)
    .replace(/[^a-z0-9\u05d0-\u05ea]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "account";
}

function aliasPairs(aliases: string[]): RegistryAlias[] {
  const out: RegistryAlias[] = [];
  for (const alias of aliases) {
    const clean = alias.trim();
    const normalized = normalizeAccountAlias(clean);
    if (clean && normalized) out.push({ alias: clean, normalized });
  }
  return out;
}

export async function listAccounts(
  workspaceId: number,
  options: { includeArchived?: boolean } = {},
  client: SqlClient = requireV3Database(),
): Promise<Account[]> {
  return listRegistryAccounts(client, workspaceKey(workspaceId), options);
}

export async function getAccount(
  workspaceId: number,
  id: number,
  client: SqlClient = requireV3Database(),
): Promise<Account | null> {
  return getRegistryAccount(client, workspaceKey(workspaceId), id);
}

export async function getAccountByNumber(
  workspaceId: number,
  provider: string,
  number: string,
  currency?: string | null,
  client: SqlClient = requireV3Database(),
): Promise<Account | null> {
  const matches = await accountsByNumber(workspaceId, provider, number, currency, client);
  return matches.length === 1 ? matches[0] : null;
}

async function accountsByNumber(
  workspaceId: number,
  provider: string,
  number: string,
  currency?: string | null,
  client: SqlClient = requireV3Database(),
): Promise<Account[]> {
  return listRegistryAccountsByNumber(
    client,
    workspaceKey(workspaceId),
    provider,
    number,
    currency,
  );
}

export async function getAccountByAlias(
  workspaceId: number,
  alias: string,
  client: SqlClient = requireV3Database(),
): Promise<Account | null> {
  const normalized = normalizeAccountAlias(alias);
  if (!normalized) return null;
  return getRegistryAccountByAliasNormalized(client, workspaceKey(workspaceId), normalized);
}

export async function getAccountByLabel(
  workspaceId: number,
  label: string,
  client: SqlClient = requireV3Database(),
): Promise<Account | null> {
  const clean = label.trim();
  if (!clean) return null;
  return getRegistryAccountByLabel(client, workspaceKey(workspaceId), clean);
}

/**
 * Accounts whose label or alias matches, with the provider/currency/kind constraints applied
 * before the choice. A same-named account on another provider must not hide the eligible one.
 */
async function labelCandidates(
  workspaceId: number,
  label: string,
  filters: {
    provider: string | null;
    currency: string;
    kind: "bank" | "card" | "other" | null;
  },
  client: SqlClient,
): Promise<Account[]> {
  return findRegistryLabelCandidates(
    client,
    workspaceKey(workspaceId),
    label,
    normalizeAccountAlias(label),
    filters,
  );
}

export interface CreateAccountInput {
  provider?: string;
  kind?: "bank" | "card" | "other";
  number?: string;
  label: string;
  currency?: string;
  aliases?: string[];
  isManual?: boolean;
}

/** Same insert, with whether this call created the row (a repeated create reuses the account). */
export async function createAccountResult(
  workspaceId: number,
  input: CreateAccountInput,
  client: SqlClient = requireV3Database(),
): Promise<{ account: Account; created: boolean }> {
  const provider = (input.provider ?? "file").trim() || "file";
  const kind = input.kind ?? accountKindForProvider(provider);
  const label = input.label.trim() || input.number || "חשבון";
  const number = (input.number ?? "").trim() || slugifyAccount(label);
  const currency = (input.currency ?? "ILS").trim().toUpperCase() || "ILS";
  const existing = await getAccountByNumber(workspaceId, provider, number, currency, client);
  const aliases = [
    ...(input.aliases ?? []),
    label,
    number,
    `${label} (${number})`,
    `${provider} (${number})`,
  ];
  if (existing) {
    await addAliases(workspaceId, existing.id, aliases, client);
    return { account: existing, created: false };
  }
  const account = await insertRegistryAccount(client, workspaceKey(workspaceId), {
    provider,
    kind,
    number,
    label,
    currency,
    isManual: input.isManual === true,
  });
  await addAliases(workspaceId, account.id, aliases, client);
  return {
    account: (await getAccount(workspaceId, account.id, client)) ?? account,
    created: true,
  };
}

export async function addAliases(
  workspaceId: number,
  accountId: number,
  aliases: string[],
  client: SqlClient = requireV3Database(),
): Promise<void> {
  const pairs = aliasPairs(aliases);
  if (pairs.length === 0) return;
  await addRegistryAliases(client, workspaceKey(workspaceId), accountId, pairs);
}

export interface ResolveAccountInput {
  id?: number | null;
  provider?: string | null;
  kind?: "bank" | "card" | "other" | null;
  number?: string | null;
  label?: string | null;
  currency?: string | null;
  create?: boolean;
}

export interface ResolvedAccount {
  account: Account;
  created: boolean;
  /** More than one plausible match; the UI must ask before merging or saving. */
  ambiguous: boolean;
  candidates: Account[];
}

const similarity = (a: string, b: string): number => {
  const na = normalizeAccountAlias(a);
  const nb = normalizeAccountAlias(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const ta = new Set(na.split(" "));
  const tb = new Set(nb.split(" "));
  let shared = 0;
  for (const token of ta) if (tb.has(token)) shared++;
  return shared / (ta.size + tb.size - shared);
};

/**
 * Account resolution in the plan's order: explicit id, provider+number, number/alias, label,
 * then a fuzzy suggestion. A fuzzy or multi-match result is flagged ambiguous instead of merged
 * silently. A real provider (a bank/card sync) never falls back to another provider's account by
 * number alone: that would attach a card's transactions to a bank account with the same digits.
 */
export async function resolveAccount(
  workspaceId: number,
  input: ResolveAccountInput,
  client: SqlClient = requireV3Database(),
): Promise<ResolvedAccount | null> {
  if (input.id != null) {
    const account = await getAccount(workspaceId, input.id, client);
    return account ? { account, created: false, ambiguous: false, candidates: [account] } : null;
  }
  const provider = (input.provider ?? "").trim();
  const number = (input.number ?? "").trim();
  const currency = (input.currency ?? "").trim().toUpperCase();
  const kind = input.kind ?? null;
  const crossProviderLookup =
    !provider || provider === "file" || provider === "cash" || provider === "manual";
  if (provider && number) {
    // Without a currency every provider+number match is a candidate, so two currencies with the
    // same digits are reported as ambiguous instead of silently picking one.
    const exact = await accountsByNumber(workspaceId, provider, number, currency, client);
    if (exact.length > 0)
      return { account: exact[0], created: false, ambiguous: exact.length > 1, candidates: exact };
  }
  if (number && crossProviderLookup) {
    const matches = await listRegistryAccountsByNumberOrdered(
      client,
      workspaceKey(workspaceId),
      number,
      currency,
      provider,
    );
    const hinted = matches.filter(
      (account) => (!kind || account.kind === kind) && (!provider || account.provider === provider),
    );
    if (hinted.length === 1)
      return { account: hinted[0], created: false, ambiguous: false, candidates: hinted };
    if (matches.length === 1)
      return { account: matches[0], created: false, ambiguous: false, candidates: matches };
    if (matches.length > 1)
      return {
        account: hinted[0] ?? matches[0],
        created: false,
        ambiguous: true,
        candidates: hinted.length > 0 ? hinted : matches,
      };
    const byAlias = await getAccountByAlias(workspaceId, number, client);
    if (byAlias && (!currency || byAlias.currency === currency))
      return { account: byAlias, created: false, ambiguous: false, candidates: [byAlias] };
  }
  const label = (input.label ?? "").trim();
  if (label) {
    // A real bank/card provider resolves labels within its own accounts; "file"/"cash"/no
    // provider may still match a bank account by label, as before. Filter inside the query:
    // another provider's same-named account must not hide the eligible one.
    const candidates = await labelCandidates(
      workspaceId,
      label,
      {
        provider: crossProviderLookup || !provider ? null : provider,
        currency,
        kind,
      },
      client,
    );
    if (candidates.length === 1)
      return { account: candidates[0], created: false, ambiguous: false, candidates };
    if (candidates.length > 1)
      return { account: candidates[0], created: false, ambiguous: true, candidates };
  }
  const reference = crossProviderLookup ? label || number : "";
  if (reference) {
    const candidates = (await listAccounts(workspaceId, {}, client))
      .map((account) => ({
        account,
        score: Math.max(
          similarity(reference, account.label),
          similarity(reference, account.number),
        ),
      }))
      .filter(
        (c) =>
          c.score >= 0.85 &&
          (!currency || c.account.currency === currency) &&
          (!kind || c.account.kind === kind) &&
          (!provider || c.account.provider === provider),
      )
      .sort((a, b) => b.score - a.score)
      .map((c) => c.account);
    if (candidates.length > 0)
      return {
        account: candidates[0],
        created: false,
        ambiguous: true,
        candidates,
      };
  }
  if (input.create === false) return null;
  const result = await createAccountResult(
    workspaceId,
    {
      provider: provider || "file",
      kind: input.kind ?? accountKindForProvider(provider || "file"),
      number: number || undefined,
      label: label || number || "חשבון חדש",
      currency: input.currency ?? "ILS",
    },
    client,
  );
  return { account: result.account, created: result.created, ambiguous: false, candidates: [] };
}

export interface MergeResult {
  ok: boolean;
  reason?: "not-found" | "same-account" | "kind-mismatch";
  moved?: number;
}

/** Merges one account into another only when the caller explicitly asks; aliases are kept. */
export async function mergeAccounts(
  workspaceId: number,
  sourceId: number,
  targetId: number,
  client: SqlClient = requireV3Database(),
): Promise<MergeResult> {
  if (sourceId === targetId) return { ok: false, reason: "same-account" };
  const source = await getAccount(workspaceId, sourceId, client);
  const target = await getAccount(workspaceId, targetId, client);
  if (!source || !target) return { ok: false, reason: "not-found" };
  if (source.currency !== target.currency) return { ok: false, reason: "kind-mismatch" };
  const aliases = aliasPairs([
    source.label,
    source.number,
    `${source.provider} (${source.number})`,
  ]);
  return mergeRegistryAccounts(client, workspaceKey(workspaceId), sourceId, targetId, aliases);
}

export type { BalanceSource };

export interface UpsertBalanceInput {
  workspaceId: number;
  accountId: number | null;
  provider: string;
  accountNumber: string;
  balance: number;
  source: BalanceSource;
  asOf: string;
}

/** One balance per account, through the shared balance-write rule. */
export async function upsertAccountBalance(
  input: UpsertBalanceInput,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await upsertImportAccountBalance(client, workspaceKey(input.workspaceId), {
    accountId: input.accountId,
    provider: input.provider,
    accountNumber: input.accountNumber,
    balance: input.balance,
    source: input.source,
    asOf: input.asOf,
  });
}

export async function getAccountBalance(
  workspaceId: number,
  accountId: number,
  client: SqlClient = requireV3Database(),
): Promise<AccountBalanceRow | null> {
  const row = await getImportAccountBalance(client, workspaceKey(workspaceId), accountId);
  return row ? { ...row, source: row.source as BalanceSource } : null;
}

/** Set once, when a balance row is adopted by a card/bank sync. */
export async function markAccountSynced(
  workspaceId: number,
  accountId: number,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await markRegistryAccountSynced(client, workspaceKey(workspaceId), accountId);
}

/** Sets the household share and origin on an existing account (bank, card or manual). */
/** Stored billing cycle per card account number; cards without one keep the learned/legacy fallback. */
export async function listCardCycles(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<Map<string, { chargeDay: number; postingDays: number }>> {
  return listCardCyclesPg(client, workspaceKey(workspaceId));
}

export async function updateAccountCardCycle(
  workspaceId: number,
  id: number,
  chargeDay: number | null,
  postingDays: number,
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  if (chargeDay != null && (!Number.isInteger(chargeDay) || chargeDay < 1 || chargeDay > 28))
    return false;
  if (!Number.isInteger(postingDays) || postingDays < 0 || postingDays > 30) return false;
  return updateRegistryAccountCardCycle(
    client,
    workspaceKey(workspaceId),
    id,
    chargeDay,
    postingDays,
  );
}

export async function updateAccountOwnership(
  workspaceId: number,
  id: number,
  sharePct: number,
  origin: "self" | "joint" | "gift" | "inherited" | "other",
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  const share = Math.min(100, Math.max(0, Number.isFinite(sharePct) ? sharePct : 100));
  return updateRegistryAccountOwnership(client, workspaceKey(workspaceId), id, share, origin);
}
