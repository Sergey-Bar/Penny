/**
 * The local connector contract, version 1. A connector is a small local program that reads one
 * source the user already owns and prints this JSON. Penny validates it before anything is stored.
 *
 * There is no marketplace. A connector runs on the user's machine, holds its own credentials, and
 * has no write capability: it can only report accounts and transactions.
 */

import { isCalendarDate } from "./dates";

export const CONNECTOR_CONTRACT_VERSION = 1;

type ConnectorAuth = "none" | "api_key" | "oauth" | "file";
type ConnectorAccountKind = "bank" | "card" | "broker" | "crypto" | "cash";
type ConnectorCapability = "accounts" | "transactions";

export interface ConnectorDescriptor {
  id: string;
  name: string;
  version: string;
  contract: 1;
  auth: ConnectorAuth;
  capabilities: ConnectorCapability[];
  /** Never anything but read-only in contract 1. */
  mode: "read-only";
}

interface ConnectorAccount {
  externalId: string;
  name: string;
  kind: ConnectorAccountKind;
  currency: string;
  balance: number | null;
  asOf: string | null;
}

interface ConnectorTransaction {
  externalId: string;
  accountExternalId: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
  pending?: boolean;
}

export interface ConnectorOutput {
  connector: ConnectorDescriptor;
  accounts: ConnectorAccount[];
  transactions: ConnectorTransaction[];
  asOf: string;
}

const ID = /^[A-Za-z0-9_.:-]{1,80}$/;
const CURRENCY = /^[A-Z0-9]{2,8}$/;
const MAX_ACCOUNTS = 200;
const MAX_TRANSACTIONS = 50_000;
const round2 = (value: number) => Math.round(value * 100) / 100;
const numeric = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/** Validate a connector output; a bad row names the row and the field, never silently drops it. */
export function parseConnectorOutput(raw: unknown): ConnectorOutput | string {
  if (!raw || typeof raw !== "object") return "connector output: expected an object";
  const body = raw as Record<string, unknown>;
  const descriptor = parseDescriptor(body.connector);
  if (typeof descriptor === "string") return descriptor;
  if (!Array.isArray(body.accounts)) return "connector output: accounts must be a list";
  if (!Array.isArray(body.transactions)) return "connector output: transactions must be a list";
  if (body.accounts.length > MAX_ACCOUNTS) return "connector output: too many accounts";
  if (body.transactions.length > MAX_TRANSACTIONS) return "connector output: too many transactions";
  const accountIds = new Set<string>();
  const accounts: ConnectorAccount[] = [];
  for (const [index, entry] of body.accounts.entries()) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const externalId =
      typeof row.externalId === "string" && ID.test(row.externalId) ? row.externalId : null;
    if (!externalId) return `account ${index + 1}: externalId is required`;
    if (accountIds.has(externalId))
      return `account ${index + 1}: duplicate externalId ${externalId}`;
    accountIds.add(externalId);
    const currency = typeof row.currency === "string" ? row.currency.toUpperCase() : "";
    if (!CURRENCY.test(currency)) return `account ${index + 1}: currency is invalid`;
    const balance = row.balance == null ? null : numeric(row.balance);
    if (row.balance != null && (balance == null || balance < 0))
      return `account ${index + 1}: balance must be zero or more`;
    if (row.asOf != null && !isCalendarDate(row.asOf))
      return `account ${index + 1}: asOf must be YYYY-MM-DD`;
    const kind = row.kind;
    if (
      kind !== "bank" &&
      kind !== "card" &&
      kind !== "broker" &&
      kind !== "crypto" &&
      kind !== "cash"
    )
      return `account ${index + 1}: kind is invalid`;
    accounts.push({
      externalId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim().slice(0, 120)
          : externalId,
      kind,
      currency,
      balance: balance == null ? null : round2(balance),
      asOf: (row.asOf as string | null) ?? null,
    });
  }
  const seen = new Set<string>();
  const transactions: ConnectorTransaction[] = [];
  for (const [index, entry] of body.transactions.entries()) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const externalId =
      typeof row.externalId === "string" && ID.test(row.externalId) ? row.externalId : null;
    if (!externalId) return `transaction ${index + 1}: externalId is required`;
    if (seen.has(externalId)) return `transaction ${index + 1}: duplicate externalId ${externalId}`;
    seen.add(externalId);
    if (typeof row.accountExternalId !== "string" || !accountIds.has(row.accountExternalId))
      return `transaction ${index + 1}: unknown accountExternalId`;
    if (!isCalendarDate(row.date)) return `transaction ${index + 1}: date must be YYYY-MM-DD`;
    const amount = numeric(row.amount);
    if (amount == null || amount === 0) return `transaction ${index + 1}: amount must be non-zero`;
    const currency = typeof row.currency === "string" ? row.currency.toUpperCase() : "";
    if (!CURRENCY.test(currency)) return `transaction ${index + 1}: currency is invalid`;
    if (typeof row.description !== "string" || !row.description.trim())
      return `transaction ${index + 1}: description is required`;
    transactions.push({
      externalId,
      accountExternalId: row.accountExternalId,
      date: row.date,
      amount: round2(amount),
      currency,
      description: row.description.trim().slice(0, 200),
      pending: row.pending === true,
    });
  }
  if (!isCalendarDate(body.asOf)) return "connector output: asOf must be YYYY-MM-DD";
  return { connector: descriptor, accounts, transactions, asOf: body.asOf };
}

function parseDescriptor(raw: unknown): ConnectorDescriptor | string {
  if (!raw || typeof raw !== "object") return "connector output: connector is required";
  const body = raw as Record<string, unknown>;
  if (body.contract !== CONNECTOR_CONTRACT_VERSION)
    return `connector output: contract must be ${CONNECTOR_CONTRACT_VERSION}`;
  if (typeof body.id !== "string" || !ID.test(body.id)) return "connector output: id is invalid";
  if (typeof body.name !== "string" || !body.name.trim())
    return "connector output: name is required";
  if (typeof body.version !== "string" || !/^\d+\.\d+\.\d+$/.test(body.version))
    return "connector output: version must be semver";
  if (body.mode !== "read-only") return "connector output: mode must be read-only";
  if (
    body.auth !== "none" &&
    body.auth !== "api_key" &&
    body.auth !== "oauth" &&
    body.auth !== "file"
  )
    return "connector output: auth is invalid";
  if (!Array.isArray(body.capabilities) || body.capabilities.length === 0)
    return "connector output: capabilities are required";
  const capabilities = body.capabilities.filter(
    (value): value is ConnectorCapability => value === "accounts" || value === "transactions",
  );
  if (capabilities.length !== body.capabilities.length)
    return "connector output: unknown capability";
  return {
    id: body.id,
    name: body.name.trim().slice(0, 80),
    version: body.version,
    contract: 1,
    auth: body.auth,
    capabilities,
    mode: "read-only",
  };
}

/** The command the app shows for a local connector, and the scope line beside it. */
export function connectorRunLine(id: string): string {
  return `node connectors/${id}.mjs --json`;
}

export function connectorConsentText(descriptor: ConnectorDescriptor): string {
  return `${descriptor.name} runs locally, is ${descriptor.mode}, and can only report ${descriptor.capabilities.join(" and ")}. It cannot move money or change Penny.`;
}
