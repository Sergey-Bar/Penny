import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { periodLabel } from "@/lib/ask";
import { addDays } from "@/lib/balance-forecast";
import type { PipEvidence, PipLocale, PipRiskTier, PipToolResult } from "@/lib/pip";
import {
  accountsFact,
  budgetFact,
  cashFact,
  categoriesFact,
  currentBudgetPeriod,
  feesFact,
  forecastFact,
  goalsFact,
  incomeFact,
  insightsFact,
  insuranceFact,
  netWorthFact,
  pensionFact,
  plannedFact,
  recurringFact,
  rulesFact,
  spendingFact,
  syncFact,
  transactionSearchFact,
} from "./facts";
import { calculatorInputSchema, runCalculator, type CalculatorOutput } from "./calculators";
import { dayLabel } from "./labels";
import { KNOWLEDGE_VERSION, knowledgeCitation, searchKnowledge } from "./knowledge";
import { addMemory, deleteMemory, readMemory } from "./repository";
import { getAssetsPayload } from "@/server/markets/portfolio";
import { getMonthlyAverages } from "@/server/db/queries/fi";

export interface PipToolContext {
  workspaceId: number;
  profileId: number | null;
  locale: PipLocale;
  today: string;
}

interface PipToolDefinition<I = unknown, O = unknown> {
  name: string;
  description: string;
  riskTier: PipRiskTier;
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  run(
    context: PipToolContext,
    input: I,
  ): Promise<{ data: O; summary: string; sourceIds?: string[] }>;
}

const anyOutput = z.object({ asOf: z.string() }).passthrough();

function evidenceId(tool: string, data: unknown): string {
  return `ev:${tool}:${createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 16)}`;
}

function evidenceOf(
  tool: string,
  data: unknown,
  summary: string,
  sourceIds?: string[],
): PipEvidence {
  const record = data && typeof data === "object" ? (data as { asOf?: string }) : {};
  return {
    id: evidenceId(tool, data),
    kind: tool,
    label: summary,
    asOf: record.asOf,
    sourceIds,
  };
}

const PIP_TOOLS: PipToolDefinition<unknown, unknown>[] = [
  {
    name: "accounts.list",
    description: "Bank balances, card accounts and transaction accounts for the workspace.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = accountsFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `יתרת בנק ${data.totalBank.formatted}`
          : context.locale === "fr"
            ? `Solde bancaire ${data.totalBank.formatted}`
            : context.locale === "ru"
              ? `Баланс в банке ${data.totalBank.formatted}`
              : `Bank balance ${data.totalBank.formatted}`;
      return { data, summary };
    },
  },
  {
    name: "transactions.search",
    description: "Search completed transactions by period, merchant text, category or kind.",
    riskTier: "read",
    input: z.object({
      from: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      to: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      query: z.string().trim().min(1).max(120).optional(),
      category: z.string().trim().min(1).max(80).optional(),
      kind: z.enum(["expense", "income", "transfer"]).optional(),
      limit: z.number().int().min(1).max(50).default(15),
    }),
    output: anyOutput,
    async run(
      context,
      input: {
        from?: string;
        to?: string;
        query?: string;
        category?: string;
        kind?: "expense" | "income" | "transfer";
        limit: number;
      },
    ) {
      const data = transactionSearchFact(context.workspaceId, context.locale, input);
      const summary =
        context.locale === "he"
          ? `${data.total} תנועות מתאימות, מוצגות ${data.transactions.length}`
          : context.locale === "fr"
            ? `Opérations correspondantes : ${data.total}, affichées : ${data.transactions.length}`
            : context.locale === "ru"
              ? `Подходящих операций: ${data.total}, показано: ${data.transactions.length}`
              : `${data.total} matching transactions, showing ${data.transactions.length}`;
      return { data, summary };
    },
  },
  {
    name: "spending.summary",
    description: "Spending and income totals with category and merchant breakdown for a period.",
    riskTier: "read",
    input: z.object({
      from: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      to: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      days: z.number().int().min(1).max(730).optional(),
      category: z.string().trim().min(1).max(80).optional(),
      merchant: z.string().trim().min(1).max(80).optional(),
      compareToPrevious: z.boolean().default(false),
    }),
    output: anyOutput,
    async run(
      context,
      input: {
        from?: string;
        to?: string;
        days?: number;
        category?: string;
        merchant?: string;
        compareToPrevious: boolean;
      },
    ) {
      const base = currentBudgetPeriod(context.workspaceId, context.today);
      const end = input.to ?? base.to;
      // A period still running counts only up to today, so it compares like for like.
      const to =
        end > context.today && (input.from ?? base.from) <= context.today ? context.today : end;
      const from = input.from ?? (input.days ? addDays(to, -input.days + 1) : base.from);
      const label = periodLabel({ from, to }, context.locale);
      const span = Math.round(
        (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000,
      );
      // The budget month compares with the same days of the previous budget month; any other
      // range with the same number of days right before it.
      const prior =
        from === base.from ? currentBudgetPeriod(context.workspaceId, addDays(from, -1)) : null;
      const previousFrom = prior ? prior.from : addDays(from, -1 - span);
      const previousTo = prior
        ? [prior.to, addDays(prior.from, span)].sort()[0]
        : addDays(from, -1);
      const data = spendingFact(
        context.workspaceId,
        context.locale,
        from,
        to,
        label,
        input.category,
        input.merchant,
      );
      const previous = input.compareToPrevious
        ? spendingFact(
            context.workspaceId,
            context.locale,
            previousFrom,
            previousTo,
            "previous",
            input.category,
            input.merchant,
          )
        : null;
      const summary = data.scope
        ? context.locale === "he"
          ? `על ${data.scope} ${label} יצאו ${data.spent.formatted}`
          : context.locale === "fr"
            ? `${data.scope} (${label}) : ${data.spent.formatted} de dépenses`
            : context.locale === "ru"
              ? `${data.scope} (${label}): потрачено ${data.spent.formatted}`
              : `Spending on ${data.scope} was ${data.spent.formatted} ${label}`
        : context.locale === "he"
          ? `${label} יצאו ${data.spent.formatted} ונכנסו ${data.income.formatted}`
          : context.locale === "fr"
            ? `Période (${label}) : dépenses ${data.spent.formatted}, revenus ${data.income.formatted}`
            : context.locale === "ru"
              ? `За период (${label}): расходы ${data.spent.formatted}, доходы ${data.income.formatted}`
              : `Spending was ${data.spent.formatted} and income was ${data.income.formatted} ${label}`;
      return { data: { ...data, previous }, summary };
    },
  },
  {
    name: "income.summary",
    description: "Income streams, monthly history, stability and concentration.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = incomeFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `הכנסה חודשית ממוצעת ${data.averageMonthly.formatted}, יציבות ${Math.round(data.stability * 100)}%`
          : context.locale === "fr"
            ? `Revenu mensuel moyen ${data.averageMonthly.formatted}, stabilité ${Math.round(data.stability * 100)} %`
            : context.locale === "ru"
              ? `Средний доход в месяц ${data.averageMonthly.formatted}, стабильность ${Math.round(data.stability * 100)}%`
              : `Average monthly income ${data.averageMonthly.formatted}, stability ${Math.round(data.stability * 100)}%`;
      return { data, summary };
    },
  },
  {
    name: "budgets.status",
    description:
      "Budget lines, spending, remaining amount and pace for the current household month.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = budgetFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `תקציב ${data.planned.formatted}, הוצאות ${data.spent.formatted}, נותר ${data.remaining.formatted}`
          : context.locale === "fr"
            ? `Budget ${data.planned.formatted}, dépenses ${data.spent.formatted}, reste ${data.remaining.formatted}`
            : context.locale === "ru"
              ? `Бюджет ${data.planned.formatted}, потрачено ${data.spent.formatted}, осталось ${data.remaining.formatted}`
              : `Budget ${data.planned.formatted}, spent ${data.spent.formatted}, remaining ${data.remaining.formatted}`;
      return { data, summary };
    },
  },
  {
    name: "cash.toPayday",
    description: "Cash available until payday after card bills and bank debits.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = cashFact(context.workspaceId, context.locale);
      const summary =
        data.safeToSpend == null
          ? context.locale === "he"
            ? "אין יתרת בנק מסונכרנת"
            : context.locale === "fr"
              ? "Aucun solde bancaire synchronisé"
              : context.locale === "ru"
                ? "Нет синхронизированного баланса банка"
                : "No synced bank balance"
          : context.locale === "he"
            ? `${data.safeToSpend.formatted} פנויים עד ${dayLabel(data.until, context.locale)}, עוד ${data.daysLeft} ימים`
            : context.locale === "fr"
              ? `${data.safeToSpend.formatted} disponibles jusqu’au ${dayLabel(data.until, context.locale)}, dans ${data.daysLeft} j`
              : context.locale === "ru"
                ? `Можно потратить ${data.safeToSpend.formatted} до ${dayLabel(data.until, context.locale)}, осталось ${data.daysLeft} дн.`
                : `${data.safeToSpend.formatted} available until ${dayLabel(data.until, context.locale)}, ${data.daysLeft} days away`;
      return { data, summary };
    },
  },
  {
    name: "forecast.balance",
    description: "Balance forecast low point, first negative day and next payday.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = forecastFact(context.workspaceId, context.locale);
      const summary =
        data.low == null
          ? context.locale === "he"
            ? "אין מספיק נתונים לתחזית"
            : context.locale === "fr"
              ? "Pas assez de données pour une prévision"
              : context.locale === "ru"
                ? "Недостаточно данных для прогноза"
                : "Not enough data for a forecast"
          : context.locale === "he"
            ? `הנקודה הנמוכה ${data.low.amount.formatted} ב-${dayLabel(data.low.date, context.locale)}`
            : context.locale === "fr"
              ? `Point bas ${data.low.amount.formatted} le ${dayLabel(data.low.date, context.locale)}`
              : context.locale === "ru"
                ? `Минимум ${data.low.amount.formatted}, дата: ${dayLabel(data.low.date, context.locale)}`
                : `Low point ${data.low.amount.formatted} on ${dayLabel(data.low.date, context.locale)}`;
      return { data, summary };
    },
  },
  {
    name: "goals.list",
    description: "Goals, saved amount, target date and progress.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = goalsFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `${data.goals.length} יעדים, ${data.totalSaved.formatted} מתוך ${data.totalTarget.formatted}`
          : context.locale === "fr"
            ? `Objectifs : ${data.goals.length}, ${data.totalSaved.formatted} sur ${data.totalTarget.formatted}`
            : context.locale === "ru"
              ? `Целей: ${data.goals.length}, накоплено ${data.totalSaved.formatted} из ${data.totalTarget.formatted}`
              : `${data.goals.length} goals, ${data.totalSaved.formatted} of ${data.totalTarget.formatted}`;
      return { data, summary };
    },
  },
  {
    name: "recurring.list",
    description: "Active recurring charges and subscriptions with price changes.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = recurringFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `${data.items.length} תשלומים קבועים, ${data.monthlyTotal.formatted} בחודש`
          : context.locale === "fr"
            ? `Paiements récurrents : ${data.items.length}, ${data.monthlyTotal.formatted} par mois`
            : context.locale === "ru"
              ? `Регулярных платежей: ${data.items.length}, ${data.monthlyTotal.formatted} в месяц`
              : `${data.items.length} recurring charges, ${data.monthlyTotal.formatted} a month`;
      return { data, summary };
    },
  },
  {
    name: "fees.summary",
    description: "Bank, card, tax and fund fees with a yearly estimate.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = feesFact(
        context.workspaceId,
        context.locale,
        await getAssetsPayload(context.workspaceId),
      );
      const summary =
        context.locale === "he"
          ? `עמלות ב-12 החודשים האחרונים ${data.last12Months.formatted}`
          : context.locale === "fr"
            ? `Frais des 12 derniers mois : ${data.last12Months.formatted}`
            : context.locale === "ru"
              ? `Комиссии за последние 12 месяцев: ${data.last12Months.formatted}`
              : `Fees in the last 12 months ${data.last12Months.formatted}`;
      return { data, summary };
    },
  },
  {
    name: "netWorth.summary",
    description: "Assets, liabilities, net worth, liquidity and composition.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = netWorthFact(
        context.workspaceId,
        context.locale,
        await getAssetsPayload(context.workspaceId),
      );
      const summary =
        context.locale === "he"
          ? `שווי נקי ${data.netWorth.formatted}, נזילות ${Math.round((1 - data.illiquidShare) * 100)}%`
          : context.locale === "fr"
            ? `Patrimoine net ${data.netWorth.formatted}, liquidité ${Math.round((1 - data.illiquidShare) * 100)} %`
            : context.locale === "ru"
              ? `Чистый капитал ${data.netWorth.formatted}, ликвидность ${Math.round((1 - data.illiquidShare) * 100)}%`
              : `Net worth ${data.netWorth.formatted}, liquidity ${Math.round((1 - data.illiquidShare) * 100)}%`;
      return { data, summary };
    },
  },
  {
    name: "pension.summary",
    description: "Pension, provident and study-fund products, value, deposits and fees.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = pensionFact(
        context.workspaceId,
        context.locale,
        await getAssetsPayload(context.workspaceId),
      );
      const summary =
        context.locale === "he"
          ? `חסכון פנסיוני ${data.value.formatted}, הפקדות ${data.monthlyDeposits.formatted} בחודש`
          : context.locale === "fr"
            ? `Épargne retraite ${data.value.formatted}, versements ${data.monthlyDeposits.formatted} par mois`
            : context.locale === "ru"
              ? `Пенсионные накопления ${data.value.formatted}, взносы ${data.monthlyDeposits.formatted} в месяц`
              : `Pension savings ${data.value.formatted}, deposits ${data.monthlyDeposits.formatted} a month`;
      return { data, summary };
    },
  },
  {
    name: "insurance.summary",
    description: "Insurance policies, premiums, duplicates, renewals and missing cover.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = insuranceFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `${data.policies.length} פוליסות, ${data.monthlyPremium.formatted} בחודש`
          : context.locale === "fr"
            ? `Contrats d’assurance : ${data.policies.length}, ${data.monthlyPremium.formatted} par mois`
            : context.locale === "ru"
              ? `Полисов: ${data.policies.length}, ${data.monthlyPremium.formatted} в месяц`
              : `${data.policies.length} policies, ${data.monthlyPremium.formatted} a month`;
      return { data, summary };
    },
  },
  {
    name: "planned.list",
    description: "Known upcoming purchases and commitments.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = plannedFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `${data.plannedCount} הוצאות מתוכננות, ${data.upcoming.formatted} קרובות`
          : context.locale === "fr"
            ? `Dépenses prévues : ${data.plannedCount}, ${data.upcoming.formatted} à venir`
            : context.locale === "ru"
              ? `Запланировано платежей: ${data.plannedCount}, предстоит ${data.upcoming.formatted}`
              : `${data.plannedCount} planned items, ${data.upcoming.formatted} upcoming`;
      return { data, summary };
    },
  },
  {
    name: "insights.summary",
    description: "Monthly spend, anomalies, installments and top categories.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = insightsFact(context.workspaceId, context.locale);
      const summary =
        context.locale === "he"
          ? `החודש יצאו ${data.monthTotal.formatted}, ${data.anomalies.length} חריגות`
          : context.locale === "fr"
            ? `${data.monthTotal.formatted} dépensés ce mois-ci, anomalies : ${data.anomalies.length}`
            : context.locale === "ru"
              ? `Потрачено в этом месяце ${data.monthTotal.formatted}, аномалий: ${data.anomalies.length}`
              : `${data.monthTotal.formatted} spent this month, ${data.anomalies.length} anomalies`;
      return { data, summary };
    },
  },
  {
    name: "sync.status",
    description: "Last sync time, credential health and errors.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = syncFact(context.workspaceId);
      const summary =
        context.locale === "he"
          ? `${data.credentials.length} חיבורים, ${data.credentials.filter((c) => c.status === "error").length} שגיאות`
          : context.locale === "fr"
            ? `Connexions : ${data.credentials.length}, erreurs : ${data.credentials.filter((c) => c.status === "error").length}`
            : context.locale === "ru"
              ? `Подключений: ${data.credentials.length}, ошибок: ${data.credentials.filter((c) => c.status === "error").length}`
              : `${data.credentials.length} connections, ${data.credentials.filter((c) => c.status === "error").length} errors`;
      return { data, summary };
    },
  },
  {
    name: "categories.list",
    description: "Categories in the workspace.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = categoriesFact(context.workspaceId);
      return {
        data,
        summary:
          context.locale === "he"
            ? `${data.categories.length} קטגוריות`
            : context.locale === "fr"
              ? `Catégories : ${data.categories.length}`
              : context.locale === "ru"
                ? `Категорий: ${data.categories.length}`
                : `${data.categories.length} categories`,
      };
    },
  },
  {
    name: "rules.list",
    description: "Automation rules in the workspace.",
    riskTier: "read",
    input: z.object({}),
    output: anyOutput,
    async run(context) {
      const data = rulesFact(context.workspaceId);
      return {
        data,
        summary:
          context.locale === "he"
            ? `${data.rules.length} כללים`
            : context.locale === "fr"
              ? `Règles : ${data.rules.length}`
              : context.locale === "ru"
                ? `Правил: ${data.rules.length}`
                : `${data.rules.length} rules`,
      };
    },
  },
  {
    name: "knowledge.search",
    description: "Search the versioned Penny knowledge seed and return cited entries.",
    riskTier: "read",
    input: z.object({
      query: z.string().trim().min(1).max(160),
      limit: z.number().int().min(1).max(8).default(4),
    }),
    output: z.object({
      asOf: z.string(),
      version: z.number(),
      entries: z.array(z.record(z.string(), z.unknown())),
      citations: z.array(z.string()),
    }),
    async run(context, input: { query: string; limit: number }) {
      const entries = searchKnowledge(input.query, context.locale, input.limit);
      const citations = entries.map(knowledgeCitation);
      const data = {
        asOf: new Date().toISOString(),
        version: KNOWLEDGE_VERSION,
        entries: entries.map((e) => ({
          id: e.id,
          topic: e.topic,
          audience: e.audience,
          title:
            context.locale === "he"
              ? e.title.he
              : context.locale === "fr"
                ? (e.title.fr ?? e.title.en)
                : e.title.en,
          body:
            context.locale === "he"
              ? e.body.he
              : context.locale === "fr"
                ? (e.body.fr ?? e.body.en)
                : e.body.en,
          source: e.source,
          reviewedAt: e.reviewedAt,
          taxYear: e.taxYear,
          href: e.href,
          citation: knowledgeCitation(e),
        })),
        citations,
      };
      const summary =
        context.locale === "he"
          ? `${entries.length} מקורות ידע נמצאו`
          : context.locale === "fr"
            ? `Sources trouvées : ${entries.length}`
            : context.locale === "ru"
              ? `Найдено источников: ${entries.length}`
              : `${entries.length} knowledge sources found`;
      return { data, summary, sourceIds: citations };
    },
  },
  {
    name: "calculator.run",
    description:
      "Run a deterministic calculator: gross_net, emergency_fund, compound, loan_payoff, mortgage_payment, retirement_gap or savings_goal. retirement_gap with both currentSavings and monthlySaving at 0 uses the household's liquid net worth and average monthly surplus.",
    riskTier: "read",
    input: calculatorInputSchema,
    output: z.object({ asOf: z.string() }).passthrough(),
    async run(context, input: Parameters<typeof runCalculator>[0]) {
      // Retirement with no savings and no monthly saving given: use the household's, as the FI page does.
      if (input.name === "retirement_gap" && !input.currentSavings && !input.monthlySaving) {
        const wealth = await getAssetsPayload(context.workspaceId);
        const averages = getMonthlyAverages(context.workspaceId);
        input = {
          ...input,
          currentSavings: Math.max(0, wealth.totals.liquidNetWorth),
          monthlySaving: Math.max(0, averages.monthlyIncome - averages.monthlyExpenses),
        };
      }
      const output: CalculatorOutput = runCalculator(input, context.locale);
      const data = { asOf: new Date().toISOString(), ...output };
      const summary =
        context.locale === "he"
          ? `הופעל מחשבון ${input.name}`
          : context.locale === "fr"
            ? `Calculateur ${input.name} utilisé`
            : context.locale === "ru"
              ? `Выполнен расчёт: ${input.name}`
              : `Calculator ${input.name} was run`;
      return { data, summary, sourceIds: [`calculator:${input.name}@v1`] };
    },
  },
  {
    name: "memory.read",
    description: "Read explicit Pip memory: goals, preferences, constraints and decisions.",
    riskTier: "memory",
    input: z.object({
      kind: z.enum(["goal", "preference", "constraint", "decision", "life-event"]).optional(),
    }),
    output: z.object({
      asOf: z.string(),
      memories: z.array(z.record(z.string(), z.unknown())),
    }),
    async run(
      context,
      input: { kind?: "goal" | "preference" | "constraint" | "decision" | "life-event" },
    ) {
      const memories = readMemory(context.workspaceId, context.profileId, input.kind);
      const data = { asOf: new Date().toISOString(), memories };
      return {
        data,
        summary:
          context.locale === "he"
            ? `${memories.length} זיכרונות`
            : context.locale === "fr"
              ? `Éléments en mémoire : ${memories.length}`
              : context.locale === "ru"
                ? `Записей в памяти: ${memories.length}`
                : `${memories.length} memories`,
      };
    },
  },
  {
    name: "memory.write",
    description: "Save one explicit memory item that the user asked Pip to remember.",
    riskTier: "memory",
    input: z.object({
      kind: z.enum(["goal", "preference", "constraint", "decision", "life-event"]),
      key: z.string().trim().min(1).max(80),
      value: z.unknown(),
      confidence: z.number().min(0).max(1).default(1),
      expiresAt: z.string().datetime().nullable().optional(),
    }),
    output: z.object({ asOf: z.string(), memory: z.record(z.string(), z.unknown()) }),
    async run(
      context,
      input: {
        kind: "goal" | "preference" | "constraint" | "decision" | "life-event";
        key: string;
        value: unknown;
        confidence: number;
        expiresAt?: string | null;
      },
    ) {
      const memory = addMemory({
        workspaceId: context.workspaceId,
        profileId: context.profileId,
        kind: input.kind,
        key: input.key,
        value: input.value,
        source: "user",
        confidence: input.confidence,
        expiresAt: input.expiresAt ?? null,
      });
      const data = { asOf: new Date().toISOString(), memory };
      return {
        data,
        summary:
          context.locale === "he"
            ? "נשמר בזיכרון"
            : context.locale === "fr"
              ? "Enregistré en mémoire"
              : context.locale === "ru"
                ? "Сохранено в памяти"
                : "Saved to memory",
      };
    },
  },
  {
    name: "memory.delete",
    description: "Delete one explicit memory item.",
    riskTier: "memory",
    input: z.object({ id: z.number().int().positive() }),
    output: z.object({ asOf: z.string(), deleted: z.boolean() }),
    async run(context, input: { id: number }) {
      const deleted = deleteMemory(context.workspaceId, context.profileId, input.id);
      return {
        data: { asOf: new Date().toISOString(), deleted },
        summary:
          context.locale === "he"
            ? "הזיכרון נמחק"
            : context.locale === "fr"
              ? "Supprimé de la mémoire"
              : context.locale === "ru"
                ? "Удалено из памяти"
                : "Memory deleted",
      };
    },
  },
];

export const PIP_TOOL_MAP = new Map(PIP_TOOLS.map((tool) => [tool.name, tool]));

export async function runTool(
  name: string,
  context: PipToolContext,
  input: unknown,
): Promise<PipToolResult> {
  const tool = PIP_TOOL_MAP.get(name);
  if (!tool) throw Object.assign(new Error(`Unknown tools: ${name}`), { code: "unknown_tool" });
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) {
    throw Object.assign(new Error("Invalid tool arguments"), {
      code: "bad_tool_arguments",
      details: parsed.error.issues.map((issue) => issue.message),
    });
  }
  const result = await tool.run(context, parsed.data);
  const output = tool.output.safeParse(result.data);
  if (!output.success) {
    throw Object.assign(new Error("Tool output failed its schema"), {
      code: "bad_tool_output",
    });
  }
  const evidence = evidenceOf(name, result.data, result.summary, result.sourceIds);
  return {
    tool: name,
    riskTier: tool.riskTier,
    asOf: (result.data as { asOf?: string }).asOf ?? new Date().toISOString(),
    evidence,
    summary: result.summary,
    data: result.data,
  };
}

export function availableToolNames(): string[] {
  return PIP_TOOLS.map((tool) => tool.name);
}
