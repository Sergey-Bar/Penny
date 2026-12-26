import "server-only";

import type { PipLocale } from "@/lib/pip";
import { addDays } from "@/lib/balance-forecast";
import { activeBudgetPeriodOf } from "@/lib/finance-period";
import { parsePlan } from "@/lib/plan";
import { SEED_CATEGORIES } from "@penny/core/seed-categories";
import { categoryLabel } from "./labels";

export interface PipToolPlan {
  name: string;
  args: Record<string, unknown>;
}

interface PlanInput {
  workspaceId: number;
  question: string;
  locale: PipLocale;
  today: string;
  history: { role: "user" | "assistant"; content: string }[];
  categoryNames: string[];
  currentPeriod?: { from: string; to: string; label: string };
  previousPeriod?: { from: string; to: string; label: string };
}

function has(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

function lastUser(history: PlanInput["history"]): string {
  return [...history].reverse().find((m) => m.role === "user")?.content ?? "";
}

function spendingPeriod(
  input: PlanInput,
  question: string,
): { from: string; to: string; label: string } {
  const fallbackPlan = parsePlan({});
  const currentActive = activeBudgetPeriodOf(fallbackPlan, input.today);
  const previousActive = activeBudgetPeriodOf(fallbackPlan, input.today, -1);
  const current = input.currentPeriod ?? {
    from: currentActive.period.from,
    to: currentActive.period.to,
    label: currentActive.label,
  };
  const previous = input.previousPeriod ?? {
    from: previousActive.period.from,
    to: previousActive.period.to,
    label: previousActive.label,
  };
  if (has(question, ["last month", "previous month", "חודש שעבר", "החודש שעבר"]))
    return { from: previous.from, to: previous.to, label: previous.label };
  // The Israeli week starts on Sunday.
  const sunday = addDays(input.today, -new Date(`${input.today}T12:00:00Z`).getUTCDay());
  if (has(question, ["last week", "previous week", "שבוע שעבר"]))
    return {
      from: addDays(sunday, -7),
      to: addDays(sunday, -1),
      label:
        input.locale === "he"
          ? "שבוע שעבר"
          : input.locale === "fr"
            ? "semaine dernière"
            : input.locale === "ru"
              ? "прошлая неделя"
              : "last week",
    };
  if (has(question, ["this week", "השבוע"]))
    return {
      from: sunday,
      to: input.today,
      label:
        input.locale === "he"
          ? "השבוע"
          : input.locale === "fr"
            ? "cette semaine"
            : input.locale === "ru"
              ? "эта неделя"
              : "this week",
    };
  if (has(question, ["last 3 months", "3 months", "three months", "3 חודשים", "שלושה חודשים"]))
    return {
      from: addDays(current.to, -90),
      to: current.to,
      label:
        input.locale === "he"
          ? "90 ימים"
          : input.locale === "fr"
            ? "90 jours"
            : input.locale === "ru"
              ? "90 дней"
              : "90 days",
    };
  if (has(question, ["last 30 days", "30 days", "30 ימים", "חודש אחרון"]))
    return {
      from: addDays(input.today, -29),
      to: input.today,
      label:
        input.locale === "he"
          ? "30 ימים"
          : input.locale === "fr"
            ? "30 jours"
            : input.locale === "ru"
              ? "30 дней"
              : "30 days",
    };
  if (has(question, ["this year", "year", "השנה", "שנה"]))
    return {
      from: `${input.today.slice(0, 4)}-01-01`,
      to: input.today,
      label: input.today.slice(0, 4),
    };
  return { from: current.from, to: current.to, label: current.label };
}

const INCOME_CATEGORIES = new Set([
  "Income Sources",
  "Rental Income",
  "Pension",
  ...SEED_CATEGORIES.filter((c) => c.kind === "income").map((c) => c.name),
]);

/** The stored (English) name of the category a question means, written in any form it is shown in. */
function findCategory(question: string, names: string[]): string | undefined {
  const lower = question.toLowerCase();
  const byName = names
    .filter((name) => name.length >= 2)
    .sort((a, b) => b.length - a.length)
    .find((name) => lower.includes(name.toLowerCase()));
  if (byName) return byName;
  // Translated names match whole words only, after up to two Hebrew prefix letters: "מים" (Water) is
  // also the end of "תשלומים". Income names are left out, so "מאז המשכורת" does not filter spending.
  return names
    .filter((name) => !INCOME_CATEGORIES.has(name))
    .flatMap((name) =>
      [
        categoryLabel(name, "he"),
        categoryLabel(name, "en"),
        // What people call Food, whose Hebrew name is "מזון".
        ...(name === "Food" ? ["אוכל"] : []),
      ].map((label) => ({ name, label: label.toLowerCase() })),
    )
    .sort((a, b) => b.label.length - a.label.length)
    .find(({ label }) =>
      new RegExp(
        `(?<![\\p{L}\\p{N}])[הלבשומכ]{0,2}${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
        "u",
      ).test(lower),
    )?.name;
}

const MONTHLY_WORDS = [
  "monthly",
  "a month",
  "per month",
  "every month",
  "בחודש",
  "לחודש",
  "כל חודש",
];

/** Amounts in the text, with "25 אלף", "1.2 מיליון", "25k" and "1.2m" scaled; percentages and durations skipped. */
function extractAmounts(text: string): { value: number; monthly: boolean }[] {
  const out: { value: number; monthly: boolean }[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(אלף|מיליון|מליון|thousand|million|k\b|m\b)?/gi;
  for (const match of text.matchAll(re)) {
    const rest = text.slice(match.index! + match[0].length);
    if (/^\s*(?:%|years?\b|yrs?\b|שנים|שנה)/i.test(rest)) continue;
    const unit = match[2]
      ? /^(?:מיליון|מליון|million|m)$/i.test(match[2])
        ? 1_000_000
        : 1_000
      : 1;
    const value = Number(match[1].replace(/,/g, "")) * unit;
    // "1,000 monthly" / "500 ש\"ח בחודש": the amount right before a monthly word is a deposit.
    const monthly = MONTHLY_WORDS.some((word) =>
      new RegExp(`^\\s*(?:₪|ש["״]?ח|shekels?|nis|ils)?\\s*${word}`, "i").test(rest),
    );
    if (Number.isFinite(value) && value > 0) out.push({ value, monthly });
  }
  return out;
}

function extractAmount(text: string): number | null {
  // A loan question contains several numbers: the principal, the term and the rate. Keep the
  // largest number that is not a percentage or a duration, so "25 שנה של 1,200,000" is 1,200,000.
  const values = extractAmounts(text).map((a) => a.value);
  return values.length ? Math.max(...values) : null;
}

function extractPercent(text: string): number | null {
  const match = text.match(/([\d]+(?:\.\d+)?)\s*%/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function extractYears(text: string): number | null {
  const match = text.match(/([\d]+(?:\.\d+)?)\s*(?:years?|שנים|שנה)/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function calculatorPlan(input: PlanInput, question: string): PipToolPlan | null {
  const amount = extractAmount(question);
  const percent = extractPercent(question);
  const years = extractYears(question);
  if (has(question, ["net salary", "gross", "neto", "ברוטו", "נטו", "שכר נטו"])) {
    if (!amount) return null;
    return {
      name: "calculator.run",
      args: { name: "gross_net", gross: amount, sex: "man", extraPoints: 0 },
    };
  }
  if (has(question, ["emergency", "חירום", "כרית ביטחון"])) {
    if (!amount) return null;
    return {
      name: "calculator.run",
      args: { name: "emergency_fund", monthlyExpenses: amount, months: 6 },
    };
  }
  if (has(question, ["mortgage", "משכנתא"])) {
    if (!amount) return null;
    return {
      name: "calculator.run",
      args: {
        name: "mortgage_payment",
        amount,
        annualRatePct: percent ?? 4.5,
        years: years ?? 25,
      },
    };
  }
  if (has(question, ["loan", "הלוואה", "אשראי"])) {
    if (!amount) return null;
    return {
      name: "calculator.run",
      args: {
        name: "loan_payoff",
        amount,
        annualRatePct: percent ?? 6,
        years: years ?? 5,
      },
    };
  }
  if (has(question, ["retire", "retirement", "פרישה", "לפרוש"])) {
    if (!amount && !has(question, ["monthly spend", "הוצאות חודשיות"])) return null;
    return {
      name: "calculator.run",
      args: {
        name: "retirement_gap",
        monthlySpend: amount ?? 12_000,
        // currentSavings and monthlySaving are left out: the tool fills them from the household's data.
        annualReturnPct: 5,
        withdrawalRatePct: 4,
      },
    };
  }
  if (has(question, ["save", "saving", "חסוך", "חיסכון", "compound", "ריבית דריבית"])) {
    if (has(question, ["target", "goal", "יעד", "מטרה"])) {
      if (!amount) return null;
      return {
        name: "calculator.run",
        args: {
          name: "savings_goal",
          target: amount,
          saved: 0,
          months: Math.max(1, Math.round((years ?? 3) * 12)),
          annualReturnPct: percent ?? 4,
        },
      };
    }
    // "10,000 and 500 a month": the amount before the monthly word is the deposit, the largest other one the start.
    const amounts = extractAmounts(question);
    const deposit =
      amounts.find((a) => a.monthly) ??
      (amounts.length === 1 && has(question, MONTHLY_WORDS) ? amounts[0] : undefined);
    const lumps = amounts.filter((a) => a !== deposit).map((a) => a.value);
    return {
      name: "calculator.run",
      args: {
        name: "compound",
        initial: lumps.length ? Math.max(...lumps) : 0,
        monthly: deposit?.value ?? 0,
        years: years ?? 10,
        annualReturnPct: percent ?? 6,
      },
    };
  }
  if (/\bnet\b(?!\s+worth)|נטו/.test(question) && amount)
    return {
      name: "calculator.run",
      args: { name: "gross_net", gross: amount, sex: "man", extraPoints: 0 },
    };
  return null;
}

export function planTools(input: PlanInput): PipToolPlan[] {
  const original = input.question.trim();
  const previous = lastUser(input.history);
  const followUp =
    original.length < 48 &&
    has(original.toLowerCase(), ["and", "what about", "same", "גם", "ומה עם", "אותו", "אחר כך"]);
  const question = `${original} ${followUp ? previous : ""}`.toLowerCase();
  const plans: PipToolPlan[] = [];
  const add = (name: string, args: Record<string, unknown> = {}) => {
    if (plans.length < 6 && !plans.some((p) => p.name === name)) plans.push({ name, args });
  };
  const period = spendingPeriod(input, question);
  // A follow-up's own category wins over the one in the previous question.
  const category =
    findCategory(original, input.categoryNames) ?? findCategory(question, input.categoryNames);
  // "ל" only as the prefix of a word ("לשופרסל"), not inside one ("על") or in "למה", "לי", "לחודש".
  const merchantMatch = original.match(
    /(?:\bat\s*|\b(?:with|merchant)\s*(?!(?:my|our|your|the|a|an|this|that)\b)|אצל\s*|(?:^|\s)ל-?(?!(?:מה|א|י|ך|ו|ה|נו|כם|הם|הן|פני|אחר|חודש|שנה|שבוע)(?:[\s?.,!]|$)))([A-Za-z\u0590-\u05FF][\w\u0590-\u05FF .&'-]{2,40})/,
  );
  const merchantText = merchantMatch?.[1]
    ?.split(/\s+(?:החודש|השבוע|השנה|בחודש|בשבוע|בשנה|this|last|in|during|since)(?:\s|$)/i)[0]
    .trim();
  // A "merchant" that is really the matched category ("לחשמל") would filter every row out.
  const merchant =
    merchantText && !(category && findCategory(merchantText, input.categoryNames) === category)
      ? merchantText
      : undefined;

  if (has(question, ["afford", "can i buy", "להרשות", "מרשה", "לקנות", "יכול להרשות"])) {
    add("cash.toPayday");
    add("budgets.status");
    add("planned.list");
  }
  if (
    has(question, [
      "why",
      "changed",
      "increase",
      "rise",
      "drop",
      "spike",
      "למה",
      "עלה",
      "גדל",
      "השתנה",
      "קפץ",
    ])
  ) {
    add("spending.summary", {
      from: period.from,
      to: period.to,
      compareToPrevious: true,
      ...(category ? { category } : {}),
      ...(merchant ? { merchant } : {}),
    });
  }
  if (
    has(question, [
      "spend",
      "spent",
      "expense",
      "expenses",
      "biggest",
      "הוצאתי",
      "הוצאה",
      "הוצאות",
      "שילמתי",
      "הכי גדול",
    ])
  ) {
    add("spending.summary", {
      from: period.from,
      to: period.to,
      ...(category ? { category } : {}),
      ...(merchant ? { merchant } : {}),
    });
  }
  if (
    has(question, [
      "payday",
      "before salary",
      "until salary",
      "עד המשכורת",
      "לפני משכורת",
      "עד התשלום",
    ])
  ) {
    add("cash.toPayday");
    add("planned.list");
  }
  if (
    has(question, [
      "subscription",
      "recurring",
      "bill",
      "מנוי",
      "מנויים",
      "הוראת קבע",
      "קבוע",
      "חשבון",
    ])
  ) {
    add("recurring.list");
    add("fees.summary");
  }
  if (has(question, ["fee", "fees", "management", "עמלה", "עמלות", "דמי ניהול"])) {
    add("fees.summary");
    add("recurring.list");
  }
  if (
    has(question, ["overdraft", "debt", "loan", "minus", "מינוס", "חוב", "הלוואה", "לצאת מהמינוס"])
  ) {
    add("cash.toPayday");
    add("budgets.status");
    add("insights.summary");
  }
  if (
    has(question, [
      "pension",
      "provident",
      "study fund",
      "gemel",
      "פנסיה",
      "גמל",
      "קרן השתלמות",
      "השתלמות",
    ])
  ) {
    add("pension.summary");
    add("fees.summary");
  }
  if (has(question, ["retire", "retirement", "פרישה", "לפרוש"])) {
    add("pension.summary");
    add("netWorth.summary");
    add("cash.toPayday");
  }
  if (has(question, ["insurance", "policy", "ביטוח", "פוליסה"])) {
    add("insurance.summary");
  }
  if (
    has(question, [
      "net worth",
      "assets",
      "investments",
      "portfolio",
      "שווי נקי",
      "השווי הנקי",
      "נכסים",
      "השקעות",
      "תיק",
    ])
  ) {
    add("netWorth.summary");
    add("pension.summary");
  }
  if (has(question, ["income", "salary", "earn", "client", "הכנסה", "משכורת", "שכר", "לקוחות"])) {
    add("income.summary");
    add("cash.toPayday");
  }
  if (has(question, ["planned", "due", "upcoming", "bill", "מתוכנ", "צפוי", "לשלם", "חיוב"])) {
    add("planned.list");
  }
  if (has(question, ["sync", "scrape", "connection", "סנכרון", "חיבור", "בנק"])) {
    add("sync.status");
  }
  if (has(question, ["category", "categories", "קטגוריה", "קטגוריות"])) {
    add("categories.list");
  }
  if (has(question, ["rule", "automation", "כלל", "כללים", "אוטומציה"])) {
    add("rules.list");
  }
  if (
    has(question, ["transaction", "charge", "payment", "עסקה", "עסקאות", "תנועה", "חיוב", "תשלום"])
  ) {
    add("transactions.search", {
      from: period.from,
      to: period.to,
      ...(category ? { category } : {}),
      ...(merchant ? { query: merchant } : {}),
    });
  }
  const startsWithKnowledge =
    /^(what is|what's|whats|what are|how does|how do|explain|guide|should i|ממה|מה זה|מהי|מהו|איך|למה כדאי|הסבר|מדריך)/i.test(
      original,
    );
  if (startsWithKnowledge && plans.length === 0) {
    add("knowledge.search", { query: original.slice(0, 160) });
  }
  const calc = calculatorPlan(input, question);
  if (calc) {
    plans.unshift(calc);
    if (plans.length > 6) plans.length = 6;
  }
  if (plans.length === 0) {
    add("accounts.list");
    add("spending.summary", { from: period.from, to: period.to });
    add("budgets.status");
    add("income.summary");
  }
  return plans;
}
