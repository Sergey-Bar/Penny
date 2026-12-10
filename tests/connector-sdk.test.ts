import { describe, expect, it } from "vitest";
import {
  CONNECTOR_CONTRACT_VERSION,
  connectorConsentText,
  connectorRunLine,
  parseConnectorOutput,
  type ConnectorDescriptor,
  type ConnectorOutput,
} from "@/lib/connector-contract";
import { buildDemoOutput, descriptor, readSource } from "../connectors/reference-connector.mjs";

describe("local connector contract", () => {
  it("accepts the reference connector output", () => {
    const parsed = parseConnectorOutput(buildDemoOutput());
    if (typeof parsed === "string") throw new Error(parsed);
    expect(parsed.connector).toMatchObject({
      id: "reference",
      contract: CONNECTOR_CONTRACT_VERSION,
      mode: "read-only",
    });
    expect(parsed.accounts).toHaveLength(1);
    expect(parsed.transactions).toHaveLength(2);
    expect(parsed.transactions[0]).toMatchObject({ amount: -42.5, currency: "ILS" });
  });

  it("rejects a write mode, a bad date, an unknown account and a duplicate id", () => {
    const base = buildDemoOutput() as ConnectorOutput;
    expect(
      parseConnectorOutput({
        ...base,
        connector: { ...base.connector, mode: "read-write" },
      }),
    ).toContain("read-only");
    expect(
      parseConnectorOutput({
        ...base,
        transactions: [{ ...base.transactions[0], date: "12/08/2026" }],
      }),
    ).toContain("date");
    expect(
      parseConnectorOutput({
        ...base,
        transactions: [{ ...base.transactions[0], accountExternalId: "missing" }],
      }),
    ).toContain("unknown account");
    expect(
      parseConnectorOutput({
        ...base,
        transactions: [base.transactions[0], base.transactions[0]],
      }),
    ).toContain("duplicate");
  });

  it("maps a user's own export without letting it write", () => {
    const output = readSource({
      asOf: "2026-12-08",
      accounts: [{ id: "a", name: "Bank", kind: "bank", currency: "ils", balance: 100 }],
      transactions: [
        { id: "t", accountId: "a", date: "2026-12-08", amount: -10, description: "X" },
      ],
    });
    expect(output.connector).toBe(descriptor);
    expect(output.connector.mode).toBe("read-only");
    expect(output.accounts[0]).toMatchObject({ externalId: "a", currency: "ILS" });
    expect(parseConnectorOutput(output)).not.toBeTypeOf("string");
    expect(() =>
      readSource({ accounts: [], transactions: [{ accountId: "missing", amount: 1 }] }),
    ).toThrow("unknown account");
    expect(connectorRunLine("reference")).toBe("node connectors/reference.mjs --json");
    expect(connectorConsentText(descriptor as ConnectorDescriptor)).toContain("runs locally");
  });
});
