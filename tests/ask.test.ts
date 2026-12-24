import { describe, expect, it } from "vitest";
import { looksLikeQuestion, parseQuestion, periodLabel } from "@/lib/ask";
import he from "@/i18n/messages/he.json";
import en from "@/i18n/messages/en.json";
import ru from "@/i18n/messages/ru.json";
import fr from "@/i18n/messages/fr.json";

const today = new Date(2026, 10, 6); // 6 Nov 2026, a Friday
const cats = [
  { id: 1, names: ["Food", "אוכל", "Food"] },
  { id: 2, names: ["Restaurants", "מסעדות", "Restaurants"] },
  { id: 3, names: ["Groceries", "מצרכים", "Groceries"] },
  { id: 4, names: ["Subscriptions", "מנויים", "Subscriptions"] },
];
const descs = ["WOLT TEL AVIV", "וולט שליחויות", "שופרסל דיל", "NETFLIX.COM"];
const ask = (q: string) => parseQuestion(q, today, cats, descs);

describe("parseQuestion", () => {
  const cases: [string, Partial<ReturnType<typeof ask>>, { from: string; to: string }][] = [
    [
      "כמה הוצאתי על אוכל בחודש שעבר",
      { intent: "spent", categoryId: 1 },
      { from: "2026-10-01", to: "2026-10-31" },
    ],
    [
      "כמה שילמתי לוולט השנה",
      { intent: "spent", merchant: "וולט" },
      { from: "2026-01-01", to: "2026-11-06" },
    ],
    ["מה ההוצאה הכי גדולה החודש", { intent: "biggest" }, { from: "2026-11-01", to: "2026-11-06" }],
    ["כמה נכנס לי ברבעון הזה", { intent: "income" }, { from: "2026-10-01", to: "2026-11-06" }],
    ["כמה נשאר לי עד המשכורת", { intent: "untilPayday" }, { from: "2026-11-01", to: "2026-11-06" }],
    ["מה המנויים שלי", { intent: "subscriptions" }, { from: "2026-11-01", to: "2026-11-06" }],
    ["כמה אני חוסך בחודש", { intent: "savings" }, { from: "2026-11-01", to: "2026-11-06" }],
    [
      "כמה הוצאתי במסעדות היום",
      { intent: "spent", categoryId: 2 },
      { from: "2026-11-06", to: "2026-11-06" },
    ],
    ["כמה הוצאתי השבוע", { intent: "spent" }, { from: "2026-11-01", to: "2026-11-06" }],
    [
      "כמה הוצאתי על מצרכים שנה שעברה",
      { intent: "spent", categoryId: 3 },
      { from: "2025-01-01", to: "2025-12-31" },
    ],
    ["כמה הוצאתי באוגוסט", { intent: "spent" }, { from: "2026-08-01", to: "2026-08-31" }],
    ["כמה הוצאתי בדצמבר", { intent: "spent" }, { from: "2025-12-01", to: "2025-12-31" }],
    [
      "כמה הוצאתי על אוכל ב-3 חודשים האחרונים",
      { intent: "spent", categoryId: 1 },
      { from: "2026-09-01", to: "2026-11-06" },
    ],
    [
      "How much did I spend on restaurants last month?",
      { intent: "spent", categoryId: 2 },
      { from: "2026-10-01", to: "2026-10-31" },
    ],
    [
      "how much did I pay wolt this year",
      { intent: "spent", merchant: "wolt" },
      { from: "2026-01-01", to: "2026-11-06" },
    ],
    [
      "What was my biggest expense in October?",
      { intent: "biggest" },
      { from: "2026-10-01", to: "2026-10-31" },
    ],
    [
      "How much income this quarter",
      { intent: "income" },
      { from: "2026-10-01", to: "2026-11-06" },
    ],
    [
      "netflix last year",
      { intent: "spent", merchant: "netflix" },
      { from: "2025-01-01", to: "2025-12-31" },
    ],
    ["מה מזג האוויר", { intent: null }, { from: "2026-11-01", to: "2026-11-06" }],
  ];
  it.each(cases)("%s", (q, want, period) => {
    const got = ask(q);
    expect(got).toMatchObject(want);
    expect({ from: got.period.from, to: got.period.to }).toEqual(period);
  });
});

describe("category match", () => {
  it("takes the category of that name before one that only contains the word", () => {
    const seeded = [
      { id: 7, names: ["Food Delivery", "משלוחי אוכל"] },
      { id: 8, names: ["Food", "מזון"] },
    ];
    const match = (q: string) => parseQuestion(q, today, seeded, []).categoryId;
    expect(match("כמה הוצאתי על אוכל החודש")).toBe(8);
    expect(match("How much did I spend on food")).toBe(8);
    expect(match("How much did I spend on food delivery")).toBe(7);
    expect(match("כמה הוצאתי על משלוחי אוכל החודש")).toBe(7);
    expect(match("כמה הוצאתי על משלוחי החודש")).toBe(7);
  });
});

describe("month start day", () => {
  // Months start on the 10th, and 6 Nov is still the October household month.
  const askShifted = (q: string) => parseQuestion(q, today, cats, descs, 10).period;

  it("moves each named period to the household month", () => {
    expect(askShifted("כמה הוצאתי בחודש שעבר")).toMatchObject({
      from: "2026-09-10",
      to: "2026-10-09",
    });
    expect(askShifted("כמה הוצאתי החודש")).toMatchObject({ from: "2026-10-10", to: "2026-11-06" });
    expect(askShifted("כמה הוצאתי בספטמבר")).toMatchObject({
      from: "2026-09-10",
      to: "2026-10-09",
    });
    expect(askShifted("כמה הוצאתי השנה")).toMatchObject({ from: "2026-01-10", to: "2026-11-06" });
  });

  it("keeps day and week questions exact", () => {
    expect(askShifted("כמה הוצאתי היום")).toMatchObject({ from: "2026-11-06", to: "2026-11-06" });
  });

  it("uses the calendar month and year for named periods in early January", () => {
    const jan5 = new Date(2026, 0, 5);
    const askJan = (q: string) => parseQuestion(q, jan5, cats, descs, 10).period;
    expect(askJan("כמה הוצאתי בינואר")).toMatchObject({ from: "2026-01-10", to: "2026-02-09" });
    expect(askJan("כמה הוצאתי שנה שעברה")).toMatchObject({
      from: "2025-01-10",
      to: "2026-01-09",
    });
    expect(askJan("כמה הוצאתי השנה")).toMatchObject({ from: "2026-01-01", to: "2026-01-05" });
    expect(askJan("כמה הוצאתי החודש")).toMatchObject({ from: "2025-12-10", to: "2026-01-05" });
  });

  it("names November in the current calendar year when the budget month is still October", () => {
    expect(askShifted("כמה הוצאתי בנובמבר")).toMatchObject({
      from: "2026-11-10",
      to: "2026-12-09",
    });
  });
});

describe("periodLabel", () => {
  it("names the dates", () => {
    expect(periodLabel({ from: "2026-10-01", to: "2026-10-31" }, "he")).toBe("בין 1 ל-31 באוקטובר");
    expect(periodLabel({ from: "2025-12-01", to: "2026-01-31" }, "he")).toBe(
      "בין 1 בדצמבר 2025 ל-31 בינואר 2026",
    );
    expect(periodLabel({ from: "2026-10-01", to: "2026-10-31" }, "en")).toBe(
      "between Oct 1 and Oct 31",
    );
  });
});

describe("looksLikeQuestion", () => {
  it("spots questions only", () => {
    expect(looksLikeQuestion("כמה הוצאתי")).toBe(true);
    expect(looksLikeQuestion("wolt?")).toBe(true);
    expect(looksLikeQuestion("הגדרות")).toBe(false);
  });
});

describe("every suggested question is understood", () => {
  const messages = { he, en, ru, fr };
  const seeded = Object.keys(en.categoriesSeeded).map((name, i) => ({
    id: i + 1,
    names: [
      name,
      ...Object.values(messages).map(
        (m) => (m.categoriesSeeded as Record<string, string>)[name] ?? name,
      ),
    ],
  }));
  const food = seeded.find((c) => c.names[0] === "Food")?.id;
  const month = { from: "2026-11-01", to: "2026-11-06" };
  const want = [
    { intent: "spent", categoryId: food, period: { from: "2026-10-01", to: "2026-10-31" } },
    { intent: "spent", period: { from: "2026-01-01", to: "2026-11-06" } },
    { intent: "biggest", period: month },
    { intent: "income", period: { from: "2026-10-01", to: "2026-11-06" } },
    { intent: "untilPayday" },
    { intent: "subscriptions" },
  ];
  it.each(Object.entries(messages))("%s", (_locale, m) => {
    m.ask.examples.forEach((q, i) => {
      const got = parseQuestion(q, today, seeded, descs);
      expect(got, q).toMatchObject(want[i]);
      if (i === 1) expect(got.merchant, q).toMatch(/^(wolt|וולט)$/);
    });
  });
});

describe("something that is not in the data", () => {
  const unknown = (q: string) => parseQuestion(q, today, cats, ["NETFLIX.COM"]);

  it("asks about that payee, never the household total", () => {
    expect(unknown("כמה שילמתי לוולט השנה")).toMatchObject({ intent: "spent", merchant: "וולט" });
    expect(unknown("How much did I pay Wolt this year?")).toMatchObject({ merchant: "wolt" });
    expect(unknown("Сколько ушло на Wolt в августе?")).toMatchObject({
      merchant: "wolt",
      period: { from: "2026-08-01", to: "2026-08-31" },
    });
  });

  it("leaves open questions to the AI or the examples", () => {
    for (const q of [
      "איך אפשר להוריד את ההוצאות שלנו לפי הנתונים?",
      "How can we save more?",
      "На чём нам проще всего сэкономить?",
      "Which month was the most unusual and why?",
    ])
      expect(parseQuestion(q, today, cats, ["Candy land"]).intent, q).toBeNull();
  });

  it("still answers a plain total", () => {
    for (const q of [
      "כמה הוצאתי בסך הכל החודש",
      "How much did we spend in total?",
      "Сколько мы потратили в августе?",
      "Combien avons-nous dépensé en août ?",
    ])
      expect(unknown(q), q).toMatchObject({ intent: "spent" });
    expect(unknown("How much did we spend in total?").merchant).toBeUndefined();
  });

  it("meets a Russian category in another case", () => {
    const got = parseQuestion("Сколько ушло на одежду?", today, [{ id: 9, names: ["Одежда"] }], []);
    expect(got).toMatchObject({ intent: "spent", categoryId: 9 });
  });
});
