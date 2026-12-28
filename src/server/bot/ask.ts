import "server-only";

import { planTools } from "../pip/planner";
import { runTool } from "../pip/tools";
import { buildDeterministicAnswer } from "../pip/answers";
import { categoriesFact, currentBudgetPeriod, previousBudgetPeriod } from "../pip/facts";
import { israelToday } from "../lib/date-utils";
import { botDate, botMoney, botLocale, esc, txt, HIDDEN } from "./format";
import { getHideAmounts } from "./config";
import type { PipToolResult } from "@/lib/pip";

/** Every money string the tools formatted becomes ••• in the data and in the summaries built from it. */
function maskAmounts(results: PipToolResult[]): PipToolResult[] {
  const seen = new Set<string>();
  const mask = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(mask);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => {
        if (key !== "formatted" || typeof v !== "string") return [key, mask(v)];
        if (v) seen.add(v);
        return [key, HIDDEN];
      }),
    );
  };
  const masked = results.map((result) => ({ ...result, data: mask(result.data) }));
  const longestFirst = [...seen].sort((a, b) => b.length - a.length);
  return masked.map((result) => ({
    ...result,
    summary: longestFirst.reduce((s, f) => s.split(f).join(HIDDEN), result.summary),
  }));
}

export async function answerForTelegram(
  workspaceId: number,
  question: string,
  hide: boolean = getHideAmounts(),
): Promise<string> {
  const locale = botLocale();
  const today = israelToday();
  const [categories, currentPeriod, previousPeriod] = await Promise.all([
    categoriesFact(workspaceId),
    currentBudgetPeriod(workspaceId, today),
    previousBudgetPeriod(workspaceId, today),
  ]);
  const categoryNames = categories.categories.map((category) => category.name);
  const plans = planTools({
    workspaceId,
    question,
    locale,
    today,
    history: [],
    categoryNames,
    currentPeriod,
    previousPeriod,
  });
  const results: PipToolResult[] = [];
  for (const plan of plans.slice(0, 4)) {
    try {
      results.push(
        await runTool(
          plan.name,
          { workspaceId, profileId: null, locale, today: israelToday() },
          plan.args,
        ),
      );
    } catch {
      // One unavailable tool must not blank the answer.
    }
  }
  if (!results.length)
    return txt(
      locale,
      "לא הצלחתי לקרוא את הנתונים לשאלה הזו. נסו שאלה ממוקדת יותר, או פתחו את האפליקציה.",
      "I could not read the data for that. Try a more focused question, or open the app.",
      "Je n'ai pas pu lire les données pour cela. Essayez une question plus ciblée ou ouvrez l'application.",
    );
  const answer = buildDeterministicAnswer({
    locale,
    results: hide ? maskAmounts(results) : results,
  });
  const sources = results
    .slice(0, 3)
    .map((result) => `<i>${esc(result.tool)}</i>`)
    .join(" · ");
  return `${esc(answer)}${sources ? `\n${sources}` : ""}`;
}

export async function findForTelegram(
  workspaceId: number,
  text: string,
  hide: boolean,
): Promise<string> {
  const locale = botLocale();
  const result = await runTool(
    "transactions.search",
    { workspaceId, profileId: null, locale, today: israelToday() },
    { query: text.slice(0, 120), limit: 8 },
  );
  const data = result.data as {
    total?: number;
    transactions?: { date: string; description: string; amount: number; kind: string }[];
  };
  const rows = data.transactions ?? [];
  if (!rows.length)
    return txt(
      locale,
      `לא נמצאו תנועות ל־${esc(text)}.`,
      `No transactions found for ${esc(text)}.`,
      `Aucune transaction trouvée pour ${esc(text)}.`,
    );
  return [
    `<b>${txt(locale, "מצאתי", "Found", "Trouvé")}: ${data.total ?? rows.length}</b>`,
    ...rows.slice(0, 8).map((row) => {
      const amount = botMoney(Math.abs(row.amount), hide, locale);
      return `• ${botDate(row.date, locale)} · ${esc(row.description)} · ${row.kind === "income" ? "+" : "−"}${amount}`;
    }),
    `<i>${txt(locale, "אין ייצוא המוני בצ׳אט.", "No bulk export in chat.", "Pas d'exportation groupée dans le chat.")}</i>`,
  ].join("\n");
}
