import { describe, expect, it } from "vitest";
import {
  checkWriteCall,
  decideDraft,
  draftWrite,
  mcpWriteEnabled,
  mcpWriteTools,
  tokenActive,
  validateWriteArgs,
  writeConsentText,
  type MCPToken,
} from "@/lib/mcp-write";

const token: MCPToken = {
  hash: "x",
  label: "Phone",
  scopes: ["read"],
  workspaceIds: [1],
  createdAt: "2026-12-01",
};

describe("MCP write opt-in", () => {
  it("is off by default and lists no write tool", () => {
    expect(mcpWriteEnabled({})).toBe(false);
    expect(mcpWriteEnabled({ PENNY_MCP_WRITE: "0" })).toBe(false);
    expect(mcpWriteTools({})).toEqual([]);
    expect(mcpWriteEnabled({ PENNY_MCP_WRITE: "1" })).toBe(true);
    expect(mcpWriteTools({ PENNY_MCP_WRITE: "1" })).toHaveLength(5);
  });

  it("requires the write scope and the right workspace", () => {
    const call = {
      tool: "add_transaction" as const,
      workspaceId: 1,
      args: {
        date: "2026-12-08",
        amount: -50,
        description: "Coffee",
        accountId: 1,
      },
      scopes: ["write"],
    };
    const env = { PENNY_MCP_WRITE: "1" };
    expect(checkWriteCall(call, token, [1], env)).toContain("no write scope");
    expect(checkWriteCall(call, { ...token, scopes: ["write"] }, [2], env)).toContain(
      "not valid for this workspace",
    );
    expect(checkWriteCall(call, { ...token, scopes: ["write"] }, [1], {})).toContain("disabled");
    expect(tokenActive(token, "2026-12-08")).toBe(true);
    expect(tokenActive({ ...token, revokedAt: "2026-12-08" }, "2026-12-08")).toBe(false);
  });

  it("validates each tool's arguments", () => {
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-12-08",
        amount: -50,
        description: "Coffee",
        accountId: 1,
      }),
    ).toBeNull();
    expect(validateWriteArgs("add_transaction", { date: "soon" })).toContain("date");
    expect(validateWriteArgs("set_budget", { categoryId: 1, amount: -1 })).toContain(
      "zero or more",
    );
    expect(validateWriteArgs("create_goal", { name: "Trip", amount: 0 })).toContain("positive");
    expect(validateWriteArgs("add_holding", { symbol: "VTI", quantity: 0 })).toContain("positive");
    expect(validateWriteArgs("tag_transaction", { transactionId: 1, tags: [] })).toContain("tags");
  });

  it("rejects impossible dates, empty ids, booleans and non-string tags", () => {
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-02-30",
        amount: -50,
        description: "Coffee",
        accountId: 1,
      }),
    ).toContain("date");
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-12-08",
        amount: -50,
        description: "Coffee",
        accountId: "",
      }),
    ).toContain("accountId");
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-12-08",
        amount: true,
        description: "Coffee",
        accountId: 1,
      }),
    ).toContain("amount");
    expect(validateWriteArgs("set_budget", { categoryId: 1, amount: "" })).toContain("amount");
    expect(validateWriteArgs("set_budget", { categoryId: null, amount: 0 })).toContain(
      "categoryId",
    );
    expect(validateWriteArgs("tag_transaction", { transactionId: 1, tags: [{}] })).toContain(
      "tags",
    );
    expect(validateWriteArgs("add_holding", { symbol: "VTI", quantity: true })).toContain(
      "quantity",
    );
    expect(validateWriteArgs("create_goal", { name: "Trip", amount: " " })).toContain("positive");
    expect(
      validateWriteArgs("tag_transaction", { transactionId: 1, tags: ["food", " "] }),
    ).toContain("tags");
    expect(
      validateWriteArgs("tag_transaction", {
        transactionId: 1,
        tags: Array.from({ length: 21 }, (_, index) => `tag${index}`),
      }),
    ).toContain("tags");
    expect(
      validateWriteArgs("tag_transaction", {
        transactionId: 1,
        tags: ["x".repeat(41)],
      }),
    ).toContain("tags");
    expect(validateWriteArgs("set_budget", { categoryId: "1e20", amount: 1 })).toContain(
      "categoryId",
    );
  });

  it("keeps every write as a draft until a person decides", () => {
    const call = {
      tool: "add_transaction" as const,
      workspaceId: 1,
      args: { date: "2026-12-08", amount: -50, description: "Coffee", accountId: 1 },
      scopes: ["write"],
    };
    const { draft, audit } = draftWrite(call, "Phone", "2026-12-08T10:00:00Z");
    expect(draft.status).toBe("pending");
    expect(audit.action).toBe("draft");
    expect(audit.draftId).toBe(draft.id);
    const approved = decideDraft(draft, "approved", "Dana", "2026-12-08T10:05:00Z");
    expect(approved.draft).toMatchObject({ status: "approved", decidedBy: "Dana" });
    expect(approved.audit.action).toBe("approve");
    expect(() => decideDraft(approved.draft, "rejected", "Dana", "2026-12-08T10:06:00Z")).toThrow(
      "already decided",
    );
    expect(writeConsentText()).toContain("cannot move money");
  });
});
