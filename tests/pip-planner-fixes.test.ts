import { describe, expect, it } from "vitest";
import { planTools } from "@/server/pip/planner";

const today = "2026-11-27"; // a Friday

function plan(question: string, categoryNames: string[] = ["Groceries", "Restaurants"]) {
  return planTools({
    workspaceId: 1,
    question,
    locale: /[\u0590-\u05FF]/.test(question) ? "he" : "en",
    today,
    history: [],
    categoryNames,
  });
}
const tool = (question: string, name: string, categories?: string[]) =>
  plan(question, categories).find((t) => t.name === name);
const calc = (question: string) => tool(question, "calculator.run")?.args;

describe("Pip planner merchant extraction", () => {
  it("does not read the ל inside a word or in למה as a merchant prefix", () => {
    const spend = tool("כמה הוצאתי על מסעדות החודש", "spending.summary");
    expect(spend?.args).not.toHaveProperty("merchant");
    const why = tool("למה ההוצאות עלו החודש", "spending.summary");
    expect(why?.args).not.toHaveProperty("merchant");
  });

  it("drops a merchant that is only the matched category", () => {
    const spend = tool("כמה הוצאתי על מסעדות החודש", "spending.summary", ["מסעדות"]);
    expect(spend?.args).toMatchObject({ category: "מסעדות" });
    expect(spend?.args).not.toHaveProperty("merchant");
  });

  it("does not read 'with my card' as a merchant", () => {
    const spend = tool("How much did I spend with my card?", "spending.summary");
    expect(spend?.args).not.toHaveProperty("merchant");
  });

  it("still finds a real merchant and drops a trailing period word", () => {
    expect(tool("כמה שילמתי לשופרסל החודש", "spending.summary")?.args).toMatchObject({
      merchant: "שופרסל",
    });
    expect(
      tool("How much did I spend at Wolt this month?", "spending.summary")?.args,
    ).toMatchObject({ merchant: "Wolt" });
  });
});

describe("Pip planner amounts and calculators", () => {
  it("scales Hebrew and English magnitude words", () => {
    expect(calc("משכנתא של 1.2 מיליון")).toMatchObject({
      name: "mortgage_payment",
      amount: 1_200_000,
    });
    expect(calc("כמה נטו מ-25 אלף ברוטו")).toMatchObject({ name: "gross_net", gross: 25_000 });
    expect(calc("loan of 25k at 7%")).toMatchObject({ name: "loan_payoff", amount: 25_000 });
    expect(calc("mortgage 1.5m")).toMatchObject({ amount: 1_500_000 });
  });

  it("does not send a net worth question to the salary calculator", () => {
    expect(calc("net worth since 2024")).toBeUndefined();
    expect(calc("net 1,500")).toMatchObject({ name: "gross_net", gross: 1500 });
  });

  it("leaves retirement savings to the tool instead of passing zeros", () => {
    const args = calc("retirement with 10,000");
    expect(args).toMatchObject({ name: "retirement_gap", monthlySpend: 10_000 });
    expect(args).not.toHaveProperty("currentSavings");
    expect(args).not.toHaveProperty("monthlySaving");
  });

  it("splits a starting amount from a monthly deposit", () => {
    expect(calc("save 1,000 monthly for 10 years at 6%")).toMatchObject({
      name: "compound",
      initial: 0,
      monthly: 1000,
    });
    expect(calc("save 10,000 and then 500 a month for 20 years")).toMatchObject({
      initial: 10_000,
      monthly: 500,
      years: 20,
    });
    expect(calc('חיסכון של 2,000 ש"ח בחודש ל-15 שנה')).toMatchObject({
      initial: 0,
      monthly: 2000,
      years: 15,
    });
    expect(calc("save 5,000 for 10 years")).toMatchObject({ initial: 5000, monthly: 0 });
  });
});

describe("Pip planner week periods", () => {
  it("plans this week from Sunday to today and last week as Sunday to Saturday", () => {
    expect(tool("How much did I spend this week?", "spending.summary")?.args).toMatchObject({
      from: "2026-11-22",
      to: today,
    });
    expect(tool("כמה הוצאתי השבוע", "spending.summary")?.args).toMatchObject({
      from: "2026-11-22",
      to: today,
    });
    expect(tool("כמה הוצאתי בשבוע שעבר", "spending.summary")?.args).toMatchObject({
      from: "2026-11-15",
      to: "2026-11-21",
    });
  });
});
