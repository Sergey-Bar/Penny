import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PipLocale } from "@/lib/pip";
import { closeDb, getDb } from "@/server/db";
import { answerForTelegram } from "@/server/bot/ask";
import { runPipAgent } from "@/server/pip/agent";
import { planTools } from "@/server/pip/planner";
import { createThread } from "@/server/pip/repository";
import { categoriesFact, currentBudgetPeriod, previousBudgetPeriod } from "@/server/pip/facts";
import { runTool } from "@/server/pip/tools";
import { israelToday } from "@/server/lib/date-utils";

const previousMode = process.env.PENNY_PIP_V2;
process.env.PENNY_PIP_V2 = "on";
const { GET } = await import("@/app/api/pip/briefing/route");

const today = israelToday();
const names = async () => (await categoriesFact(1)).categories.map((category) => category.name);

beforeAll(async () => {
  const db = getDb();
  const categoryId = (name: string) =>
    (
      db.prepare("SELECT id FROM categories WHERE workspace_id = 1 AND name = ?").get(name) as {
        id: number;
      }
    ).id;
  const add = db.prepare(
    `INSERT INTO transactions
      (workspace_id, account_number, date, processed_date, original_amount, original_currency,
       charged_amount, description, type, status, provider, sync_run_id, dedup_hash, kind, category_id)
     VALUES (1, '1234', ?, ?, ?, 'ILS', ?, ?, 'normal', 'completed', 'isracard', ?, ?, 'expense', ?)`,
  );
  const run = db
    .prepare(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
       VALUES (1, 'isracard', datetime('now'), datetime('now'), 'completed', '2026-01-01')`,
    )
    .run().lastInsertRowid;
  const lastMonth = (await previousBudgetPeriod(1, today)).from;
  for (const [name, amount] of [
    ["Groceries", -300],
    ["Pet Food", -70],
    ["Electricity", -500],
  ] as const)
    add.run(lastMonth, lastMonth, amount, amount, name.toLowerCase(), run, name, categoryId(name));
});

afterAll(() => {
  if (previousMode === undefined) delete process.env.PENNY_PIP_V2;
  else process.env.PENNY_PIP_V2 = previousMode;
  closeDb();
});

async function spendingArgs(question: string, history: { role: "user"; content: string }[] = []) {
  return planTools({
    workspaceId: 1,
    question,
    locale: "he",
    today,
    history,
    categoryNames: await names(),
  }).find((tool) => tool.name === "spending.summary")?.args;
}

async function ask(question: string, locale: PipLocale) {
  const thread = await createThread({ workspaceId: 1, profileId: null, locale });
  return runPipAgent({
    workspaceId: 1,
    profileId: null,
    locale,
    threadId: thread.id,
    question,
    requestId: `locales-${locale}`,
    history: [],
  });
}

describe("Pip in every app language", () => {
  it.each(["he", "en", "ru", "fr"])("GET /api/pip/briefing saves a %s briefing", async (locale) => {
    const response = await GET(
      new Request(`http://localhost/api/pip/briefing?locale=${locale}`, {
        headers: { "x-workspace-id": "1" },
      }),
    );
    expect(response.status).toBe(200);
  });

  it.each([
    ["he", "דיור וחשבונות"],
    ["en", "Home & Bills"],
    ["ru", "Жильё и счета"],
    ["fr", "Logement et factures"],
  ] as const)("names categories and dates for a %s reader", async (locale, bills) => {
    const { from, to } = await previousBudgetPeriod(1, today);
    const result = await runTool(
      "spending.summary",
      { workspaceId: 1, profileId: null, locale, today },
      { from, to },
    );
    const { categories } = result.data as { categories: { name: string }[] };
    expect(categories[0].name).toBe(bills);
    expect(result.summary).not.toMatch(/\d{4}-\d{2}/);
  });
});

describe("Pip Hebrew category questions", () => {
  it("answers a food question with food only, in Hebrew", async () => {
    const reply = await ask("כמה הוצאתי על אוכל בחודש שעבר?", "he");
    expect(reply.toolCalls[0].arguments).toMatchObject({ category: "Food" });
    expect(reply.content).toContain("על מזון בין");
    expect(reply.content).toContain("300");
    expect(reply.content).not.toMatch(/800|370|870|Food|\d{4}-\d{2}/);
  });

  it("gives the Telegram bot the same category", async () => {
    expect(await answerForTelegram(1, "כמה הוצאתי על אוכל בחודש שעבר?", false)).toContain("300");
  });

  it("matches translated names as whole words, with a Hebrew prefix", async () => {
    expect(await spendingArgs("כמה הוצאתי על מסעדות")).toMatchObject({ category: "Restaurants" });
    expect(await spendingArgs("כמה הוצאתי על משלוחי אוכל")).toMatchObject({
      category: "Food Delivery",
    });
    const electricity = await spendingArgs("כמה שילמתי לחשמל");
    expect(electricity).toMatchObject({ category: "Electricity" });
    expect(electricity).not.toHaveProperty("merchant");
    // "מים" is Water, but not inside these words; "משכורת" is income, not spending.
    expect(await spendingArgs("הוצאות על תשלומים ב-30 ימים")).not.toHaveProperty("category");
    expect(await spendingArgs("כמה הוצאתי מאז המשכורת")).not.toHaveProperty("category");
  });

  it("lets a follow-up change the category", async () => {
    const history = [{ role: "user" as const, content: "כמה הוצאתי על משלוחי אוכל?" }];
    expect(await spendingArgs("ומה עם חשמל?", history)).toMatchObject({ category: "Electricity" });
  });

  it("labels the running month up to today", async () => {
    const { from } = await currentBudgetPeriod(1, today);
    const result = await runTool(
      "spending.summary",
      { workspaceId: 1, profileId: null, locale: "en", today },
      {},
    );
    expect(result.data).toMatchObject({ period: { from, to: today } });
    expect(result.summary).not.toMatch(/\d{4}-\d{2}/);
  });
});
