#!/usr/bin/env node
/**
 * Reference local connector for Penny's contract v1.
 *
 * It reads a small JSON file that the user exported from their own source, and prints the
 * connector output on stdout. It never connects to the network, never writes to Penny and never
 * receives a credential from Penny. Copy this file, change `readSource` and the descriptor, and
 * keep the output shape (docs/CONNECTOR-SDK.md).
 *
 * Usage:
 *   node connectors/reference-connector.mjs --json --file ./my-export.json
 */
import fs from "node:fs";

export const descriptor = {
  id: "reference",
  name: "Reference local file",
  version: "1.0.0",
  contract: 1,
  auth: "file",
  capabilities: ["accounts", "transactions"],
  mode: "read-only",
};

/** A stable demo output used by the tests and the docs; no real account data. */
export function buildDemoOutput(date = "2026-12-08") {
  const accounts = [
    {
      externalId: "ref-checking",
      name: "Reference checking",
      kind: "bank",
      currency: "ILS",
      balance: 12_345.67,
      asOf: date,
    },
  ];
  return {
    connector: descriptor,
    accounts,
    transactions: [
      {
        externalId: "ref-tx-1",
        accountExternalId: "ref-checking",
        date,
        amount: -42.5,
        currency: "ILS",
        description: "Reference coffee",
      },
      {
        externalId: "ref-tx-2",
        accountExternalId: "ref-checking",
        date,
        amount: 15_000,
        currency: "ILS",
        description: "Reference salary",
      },
    ],
    asOf: date,
  };
}

/** Turn the user's own export into contract rows. Replace this for a real source. */
export function readSource(raw) {
  if (!raw || typeof raw !== "object") throw new Error("source must be a JSON object");
  const date = typeof raw.asOf === "string" ? raw.asOf : new Date().toISOString().slice(0, 10);
  const accounts = (Array.isArray(raw.accounts) ? raw.accounts : []).map((account, index) => ({
    externalId: String(account.id ?? `account-${index + 1}`),
    name: String(account.name ?? `Account ${index + 1}`),
    kind: ["bank", "card", "broker", "crypto", "cash"].includes(account.kind)
      ? account.kind
      : "bank",
    currency: String(account.currency ?? "ILS").toUpperCase(),
    balance: account.balance == null ? null : Number(account.balance),
    asOf: typeof account.asOf === "string" ? account.asOf : date,
  }));
  const ids = new Set(accounts.map((account) => account.externalId));
  const transactions = (Array.isArray(raw.transactions) ? raw.transactions : []).map(
    (transaction, index) => {
      const accountExternalId = String(transaction.accountId ?? accounts[0]?.externalId ?? "");
      if (!ids.has(accountExternalId))
        throw new Error(`unknown account for transaction ${index + 1}`);
      return {
        externalId: String(transaction.id ?? `tx-${index + 1}`),
        accountExternalId,
        date: String(transaction.date ?? date),
        amount: Number(transaction.amount),
        currency: String(transaction.currency ?? "ILS").toUpperCase(),
        description: String(transaction.description ?? "Imported row"),
      };
    },
  );
  return { connector: descriptor, accounts, transactions, asOf: date };
}

function main(argv) {
  const fileIndex = argv.indexOf("--file");
  if (argv.includes("--demo")) {
    process.stdout.write(JSON.stringify(buildDemoOutput(), null, 2));
    return;
  }
  if (fileIndex < 0 || !argv[fileIndex + 1]) {
    process.stderr.write(
      "usage: node connectors/reference-connector.mjs --json --file <export.json>\n",
    );
    process.exit(2);
  }
  const raw = JSON.parse(fs.readFileSync(argv[fileIndex + 1], "utf8"));
  process.stdout.write(JSON.stringify(readSource(raw), null, 2));
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}
