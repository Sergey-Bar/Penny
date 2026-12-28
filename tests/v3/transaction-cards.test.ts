import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createAccount,
  createManualTransaction,
  listTransactionCards,
  listTransactions,
  renameTransactionCard,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("transaction cards in the PostgreSQL v3 runtime", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let bank: Awaited<ReturnType<typeof createAccount>>;
  let cardA: Awaited<ReturnType<typeof createAccount>>;
  let cardB: Awaited<ReturnType<typeof createAccount>>;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_cards");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    bank = await createAccount(client, "1", {
      label: "Checking",
      kind: "bank",
      number: "10001234",
      currency: "ILS",
    });
    cardA = await createAccount(client, "1", {
      label: "Visa",
      kind: "card",
      number: "4111111111111234",
      currency: "ILS",
    });
    cardB = await createAccount(client, "1", {
      label: "Mastercard",
      kind: "card",
      number: "5555",
      currency: "USD",
    });
    await createAccount(client, "1", {
      label: "Unused card",
      kind: "card",
      number: "9999",
      currency: "ILS",
    });
    await createManualTransaction(client, "1", {
      accountNumber: bank.number,
      date: "2026-02-01",
      description: "Bank row",
      amount: "10.00",
      kind: "expense",
    });
    await createManualTransaction(client, "1", {
      accountNumber: cardA.number,
      date: "2026-02-02",
      description: "Card A row",
      amount: "20.00",
      kind: "expense",
    });
    await createManualTransaction(client, "1", {
      accountNumber: cardB.number,
      date: "2026-02-03",
      description: "Card B row",
      amount: "30.00",
      kind: "expense",
    });
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    if (globalThis.__pennyV3Db) {
      await globalThis.__pennyV3Db.client.close();
      globalThis.__pennyV3Db = undefined;
    }
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("lists card accounts that have transactions with their last four digits", async () => {
    const result = await listTransactionCards(client, "1");
    expect(result.canEditCards).toBe(true);
    expect(result.cards).toEqual([
      {
        id: cardA.id,
        provider: "manual",
        currency: "ILS",
        last4: "1234",
        nickname: "",
      },
      {
        id: cardB.id,
        provider: "manual",
        currency: "USD",
        last4: "5555",
        nickname: "",
      },
    ]);
  });

  it("renames a card with optimistic concurrency and validates the nickname", async () => {
    await renameTransactionCard(client, "1", cardB.id, "  Travel Card  ", "");
    const listed = await listTransactionCards(client, "1");
    expect(listed.cards.find((card) => card.id === cardB.id)?.nickname).toBe("Travel Card");
    const stored = await client.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = '1' AND key = $1",
      [`transaction_card_name:${cardB.id}`],
    );
    expect(stored?.value).toBe("Travel Card");

    await expect(renameTransactionCard(client, "1", cardB.id, "Stale", "")).rejects.toMatchObject({
      name: "DomainError",
      code: "conflict",
      status: 409,
    });
    expect(
      (await listTransactionCards(client, "1")).cards.find((card) => card.id === cardB.id)
        ?.nickname,
    ).toBe("Travel Card");

    for (const invalid of ["x".repeat(41), "bad\u0007name", "123456789012"]) {
      await expect(renameTransactionCard(client, "1", cardA.id, invalid, "")).rejects.toMatchObject(
        {
          name: "DomainError",
          status: 400,
        },
      );
    }
    await expect(
      renameTransactionCard(client, "1", bank.id, "Not a card", ""),
    ).rejects.toMatchObject({ name: "DomainError", status: 404 });
  });

  it("filters transactions by card and includes the card on matching rows", async () => {
    const filtered = await listTransactions(client, "1", {
      cardId: cardA.id,
      includeCards: true,
    });
    expect(filtered.total).toBe(1);
    expect(filtered.transactions).toHaveLength(1);
    expect(filtered.transactions[0]).toMatchObject({
      description: "Card A row",
      card: {
        id: cardA.id,
        provider: "manual",
        currency: "ILS",
        last4: "1234",
        nickname: "",
      },
    });

    const all = await listTransactions(client, "1", { includeCards: true });
    const byDescription = new Map(all.transactions.map((row) => [row.description, row]));
    expect(byDescription.get("Card A row")?.card?.id).toBe(cardA.id);
    expect(byDescription.get("Card B row")?.card?.nickname).toBe("Travel Card");
    expect(byDescription.get("Bank row")?.card).toBeUndefined();
  });

  it("exposes cards and card filtering through GET /api/v3/transactions", async () => {
    const route = await import("@/app/api/v3/transactions/route");
    const headers = { "x-workspace-id": "1" };
    const listed = await callRoute(route.GET, "/api/v3/transactions?includeCards=1", {
      headers,
    });
    expect(listed.status).toBe(200);
    const listedBody = await readJson<{
      cards: { id: number; nickname: string }[];
      canEditCards: boolean;
      transactions: { description: string; card?: { id: number } }[];
    }>(listed);
    expect(listedBody.canEditCards).toBe(true);
    expect(listedBody.cards.map((card) => card.id)).toEqual([cardA.id, cardB.id]);
    expect(listedBody.transactions.find((row) => row.description === "Card A row")?.card?.id).toBe(
      cardA.id,
    );

    const filtered = await callRoute(
      route.GET,
      `/api/v3/transactions?cardId=${cardA.id}&includeCards=1`,
      { headers },
    );
    expect(filtered.status).toBe(200);
    const filteredBody = await readJson<{
      transactions: { description: string }[];
      total: number;
    }>(filtered);
    expect(filteredBody.total).toBe(1);
    expect(filteredBody.transactions.map((row) => row.description)).toEqual(["Card A row"]);

    const invalid = await callRoute(route.GET, "/api/v3/transactions?cardId=abc", { headers });
    expect(invalid.status).toBe(400);

    const unknown = await callRoute(
      route.GET,
      "/api/v3/transactions?cardId=999999&includeCards=1",
      { headers },
    );
    expect(unknown.status).toBe(200);
    expect(await readJson(unknown)).toMatchObject({
      transactions: [],
      total: 0,
      nextCursor: null,
      canEditCards: true,
    });
  });

  it("renames a card through PATCH /api/v3/accounts/[id]", async () => {
    const route = await import("@/app/api/v3/accounts/[id]/route");
    let requestNumber = 0;
    const headers = () => ({
      "content-type": "application/json",
      "x-workspace-id": "1",
      "idempotency-key": `card-rename-${++requestNumber}`,
    });
    const renamed = await callRoute(route.PATCH, `/api/v3/accounts/${cardA.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(cardA.id) },
      body: { nickname: "Everyday", previousNickname: "" },
    });
    expect(renamed.status).toBe(200);
    expect(await readJson(renamed)).toEqual({ success: true });

    const stale = await callRoute(route.PATCH, `/api/v3/accounts/${cardA.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(cardA.id) },
      body: { nickname: "Other", previousNickname: "" },
    });
    expect(stale.status).toBe(409);
    expect(await readJson(stale)).toMatchObject({ code: "conflict" });

    const extraKey = await callRoute(route.PATCH, `/api/v3/accounts/${cardA.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(cardA.id) },
      body: { nickname: "Other", previousNickname: "Everyday", extra: true },
    });
    expect(extraKey.status).toBe(400);

    const tooManyDigits = await callRoute(route.PATCH, `/api/v3/accounts/${cardA.id}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(cardA.id) },
      body: { nickname: "123456789012", previousNickname: "Everyday" },
    });
    expect(tooManyDigits.status).toBe(400);
  });
});
