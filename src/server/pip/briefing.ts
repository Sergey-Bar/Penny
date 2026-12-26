import "server-only";

import type { PipBriefing, PipBriefingItem, PipLocale } from "@/lib/pip";
import {
  budgetFact,
  cashFact,
  feesFact,
  insuranceFact,
  insightsFact,
  needsAttentionFact,
  pensionFact,
  plannedFact,
  recurringFact,
  syncFact,
} from "./facts";

function evidence(key: string, label: string, asOf: string) {
  return [{ id: `briefing:${key}:${asOf.slice(0, 10)}`, kind: "briefing", label, asOf }];
}

export async function buildBriefing(input: {
  workspaceId: number;
  locale: PipLocale;
  today: string;
}): Promise<PipBriefing> {
  const { workspaceId, locale, today } = input;
  const items: PipBriefingItem[] = [];
  const he = locale === "he";
  const cash = await cashFact(workspaceId, locale);
  if (cash.safeToSpend && cash.safeToSpend.amount < 0)
    items.push({
      key: "cash_negative",
      tone: "act",
      title: he
        ? "הכסף הפנוי שלילי"
        : locale === "fr"
          ? "Le montant disponible est négatif"
          : locale === "ru"
            ? "Доступных денег не хватает"
            : "Available cash is negative",
      body: he
        ? `עד ${cash.until} צפויה חריגה של ${cash.safeToSpend.formatted}. שווה לבדוק אילו חיובים אפשר לדחות.`
        : locale === "fr"
          ? `D’ici le ${cash.until}, il manquera ${cash.safeToSpend.formatted}. Vérifiez quels débits peuvent être reportés.`
          : locale === "ru"
            ? `К ${cash.until} ожидается нехватка: ${cash.safeToSpend.formatted}. Проверьте, какие списания можно отложить.`
            : `By ${cash.until} there is a ${cash.safeToSpend.formatted} shortfall. Check which charges can be deferred.`,
      evidence: evidence("cash", cash.safeToSpend.formatted, cash.asOf),
      action: {
        href: "/planned",
        label: he
          ? "לבדוק חיובים"
          : locale === "fr"
            ? "Vérifier les débits"
            : locale === "ru"
              ? "Проверить списания"
              : "Review charges",
      },
    });
  else if (cash.safeToSpend && cash.billsDue.amount > cash.safeToSpend.amount)
    items.push({
      key: "bills_over_safe",
      tone: "act",
      title: he
        ? "חיובי כרטיס לפני המשכורת"
        : locale === "fr"
          ? "Factures de carte avant le jour de paie"
          : locale === "ru"
            ? "Счета по картам до зарплаты"
            : "Card bills before payday",
      body: he
        ? `${cash.billsDue.formatted} בחיובים מול ${cash.safeToSpend.formatted} פנויים עד ${cash.until}.`
        : locale === "fr"
          ? `${cash.billsDue.formatted} de factures pour ${cash.safeToSpend.formatted} disponibles jusqu’au ${cash.until}.`
          : locale === "ru"
            ? `Счета: ${cash.billsDue.formatted}, доступно до ${cash.until}: ${cash.safeToSpend.formatted}.`
            : `${cash.billsDue.formatted} in bills against ${cash.safeToSpend.formatted} available until ${cash.until}.`,
      evidence: evidence("bills", cash.billsDue.formatted, cash.asOf),
      action: {
        href: "/",
        label: he
          ? "לתזרים"
          : locale === "fr"
            ? "Ouvrir les flux de trésorerie"
            : locale === "ru"
              ? "Открыть денежный поток"
              : "Open cash flow",
      },
    });
  const budget = await budgetFact(workspaceId, locale);
  if (budget.planned.amount > 0) {
    const ratio = budget.spent.amount / budget.planned.amount;
    const pace = budget.elapsedPercent / 100;
    if (ratio > 1)
      items.push({
        key: "budget_over",
        tone: "act",
        title: he
          ? "התקציב נחרוג"
          : locale === "fr"
            ? "Budget dépassé"
            : locale === "ru"
              ? "Бюджет превышен"
              : "Budget exceeded",
        body: he
          ? `הוצאות ${budget.spent.formatted} מול תקציב ${budget.planned.formatted}.`
          : locale === "fr"
            ? `${budget.spent.formatted} dépensés pour un budget de ${budget.planned.formatted}.`
            : locale === "ru"
              ? `Потрачено ${budget.spent.formatted} при бюджете ${budget.planned.formatted}.`
              : `${budget.spent.formatted} spent against a ${budget.planned.formatted} budget.`,
        evidence: evidence("budget", budget.spent.formatted, budget.asOf),
        action: {
          href: "/budget",
          label: he
            ? "לפתוח תקציב"
            : locale === "fr"
              ? "Ouvrir le budget"
              : locale === "ru"
                ? "Открыть бюджет"
                : "Open budget",
        },
      });
    else if (pace > 0.15 && ratio > pace + 0.15)
      items.push({
        key: "budget_pace",
        tone: "watch",
        title: he
          ? "קצב ההוצאות מהיר"
          : locale === "fr"
            ? "Rythme de dépenses élevé"
            : locale === "ru"
              ? "Высокий темп расходов"
              : "Spending pace is high",
        body: he
          ? `${Math.round(ratio * 100)}% מהתקציב נוצל ו-${budget.elapsedPercent}% מהחודש עבר.`
          : locale === "fr"
            ? `${Math.round(ratio * 100)} % du budget est utilisé et ${budget.elapsedPercent} % du mois est écoulé.`
            : locale === "ru"
              ? `Израсходовано ${Math.round(ratio * 100)}% бюджета, а прошло ${budget.elapsedPercent}% месяца.`
              : `${Math.round(ratio * 100)}% of the budget is used and ${budget.elapsedPercent}% of the month has passed.`,
        evidence: evidence("pace", budget.spent.formatted, budget.asOf),
        action: {
          href: "/budget",
          label: he
            ? "לבדוק קצב"
            : locale === "fr"
              ? "Vérifier le rythme"
              : locale === "ru"
                ? "Проверить темп"
                : "Check pace",
        },
      });
  }
  const recurring = await recurringFact(workspaceId, locale);
  const changed = recurring.items.filter((item) => item.priceChange);
  if (changed.length)
    items.push({
      key: "price_change",
      tone: "watch",
      title: he
        ? "מחיר של תשלום קבוע עלה"
        : locale === "fr"
          ? "Un paiement récurrent a augmenté"
          : locale === "ru"
            ? "Регулярный платёж подорожал"
            : "A recurring charge increased",
      body: he
        ? `${changed[0].merchant} עלה ל-${changed[0].monthly.formatted} בחודש.`
        : locale === "fr"
          ? `${changed[0].merchant} est passé à ${changed[0].monthly.formatted} par mois.`
          : locale === "ru"
            ? `${changed[0].merchant}: теперь ${changed[0].monthly.formatted} в месяц.`
            : `${changed[0].merchant} increased to ${changed[0].monthly.formatted} a month.`,
      evidence: evidence("recurring", changed[0].merchant, recurring.asOf),
      action: {
        href: "/recurring",
        label: he
          ? "לבדוק מנויים"
          : locale === "fr"
            ? "Vérifier les abonnements"
            : locale === "ru"
              ? "Проверить подписки"
              : "Review subscriptions",
      },
    });
  const fees = await feesFact(workspaceId, locale);
  if (fees.yearlyFundFee.amount > 0 && fees.fundFees.some((fund) => (fund.feePercent ?? 0) > 0.5))
    items.push({
      key: "fund_fees",
      tone: "watch",
      title: he
        ? "דמי ניהול בחסכון"
        : locale === "fr"
          ? "Frais de gestion de l’épargne"
          : locale === "ru"
            ? "Комиссии за управление сбережениями"
            : "Savings management fees",
      body: he
        ? `העלות השנתית המשוערת של דמי הניהול היא ${fees.yearlyFundFee.formatted}.`
        : locale === "fr"
          ? `Les frais de gestion annuels estimés sont de ${fees.yearlyFundFee.formatted}.`
          : locale === "ru"
            ? `Комиссии за управление, по оценке: ${fees.yearlyFundFee.formatted} в год.`
            : `Estimated annual management fees are ${fees.yearlyFundFee.formatted}.`,
      evidence: evidence("fees", fees.yearlyFundFee.formatted, fees.asOf),
      action: {
        href: "/investments",
        label: he
          ? "לבדוק דמי ניהול"
          : locale === "fr"
            ? "Vérifier les frais"
            : locale === "ru"
              ? "Проверить комиссии"
              : "Review fees",
      },
    });
  const insights = await insightsFact(workspaceId, locale);
  if (insights.anomalies.length)
    items.push({
      key: "anomaly",
      tone: "watch",
      title: he
        ? "הוצאה חריגה"
        : locale === "fr"
          ? "Dépense inhabituelle"
          : locale === "ru"
            ? "Необычные траты"
            : "Unusual spending",
      body: insights.anomalies[0].detail,
      evidence: evidence("anomaly", insights.anomalies[0].detail, insights.asOf),
      action: {
        href: "/insights",
        label: he
          ? "לפתוח תובנות"
          : locale === "fr"
            ? "Ouvrir les analyses"
            : locale === "ru"
              ? "Открыть аналитику"
              : "Open insights",
      },
    });
  const sync = await syncFact(workspaceId);
  const syncIssue = sync.credentials.find((c) => c.status === "error" || c.status === "stale");
  if (syncIssue)
    items.push({
      key: "sync",
      tone: "watch",
      title: he
        ? "הסנכרון דורש תשומת לב"
        : locale === "fr"
          ? "La synchronisation demande votre attention"
          : locale === "ru"
            ? "Синхронизация требует внимания"
            : "Sync needs attention",
      body: he
        ? `החיבור ל-${syncIssue.provider} ${syncIssue.status === "error" ? "נכשל" : "לא עודכן"}.`
        : locale === "fr"
          ? `La connexion ${syncIssue.provider} ${syncIssue.status === "error" ? "a échoué" : "n’est plus à jour"}.`
          : locale === "ru"
            ? `Подключение ${syncIssue.provider} ${syncIssue.status === "error" ? "завершилось ошибкой" : "давно не обновлялось"}.`
            : `The ${syncIssue.provider} connection ${syncIssue.status === "error" ? "failed" : "is stale"}.`,
      evidence: evidence("sync", syncIssue.provider, sync.asOf),
      action: {
        href: "/settings/connections",
        label: he
          ? "לבדוק חיבורים"
          : locale === "fr"
            ? "Vérifier les connexions"
            : locale === "ru"
              ? "Проверить подключения"
              : "Review connections",
      },
    });
  const attention = await needsAttentionFact(workspaceId);
  if (attention.uncategorized > 0)
    items.push({
      key: "uncategorized",
      tone: "watch",
      title: he
        ? "תנועות ללא קטגוריה"
        : locale === "fr"
          ? "Opérations sans catégorie"
          : locale === "ru"
            ? "Операции без категории"
            : "Uncategorized transactions",
      body: he
        ? `${attention.uncategorized} תנועות ממתינות לסיווג, ולכן התמונה החודשית חלקית.`
        : locale === "fr"
          ? `Opérations à classer : ${attention.uncategorized}. L’aperçu du mois est donc partiel.`
          : locale === "ru"
            ? `Ждут категории: ${attention.uncategorized}, поэтому картина месяца неполная.`
            : `${attention.uncategorized} transactions await a category, so the monthly picture is partial.`,
      evidence: evidence(
        "uncategorized",
        String(attention.uncategorized),
        new Date().toISOString(),
      ),
      action: {
        href: "/transactions?needsReview=1",
        label: he
          ? "לסווג"
          : locale === "fr"
            ? "Catégoriser"
            : locale === "ru"
              ? "Распределить"
              : "Categorize",
      },
    });
  const pension = await pensionFact(workspaceId, locale);
  if (pension.confidence === "low")
    items.push({
      key: "pension_missing",
      tone: "watch",
      title: he
        ? "חסרים נתוני פנסיה"
        : locale === "fr"
          ? "Données de retraite manquantes"
          : locale === "ru"
            ? "Нет данных о пенсии"
            : "Pension data is missing",
      body: he
        ? "לא נמצאו מוצרי פנסיה או חיסכון, ולכן אי אפשר לבדוק את התמונה הפנסיונית."
        : locale === "fr"
          ? "Aucun produit de retraite ou d’épargne n’a été trouvé ; votre situation de retraite ne peut donc pas être vérifiée."
          : locale === "ru"
            ? "Пенсионных и накопительных продуктов не найдено, поэтому оценить пенсию нельзя."
            : "No pension or savings products were found, so the retirement picture cannot be checked.",
      evidence: evidence("pension", pension.confidence, pension.asOf),
      action: {
        href: "/investments",
        label: he
          ? "להוסיף פנסיה"
          : locale === "fr"
            ? "Ajouter une retraite"
            : locale === "ru"
              ? "Добавить пенсию"
              : "Add pension",
      },
    });
  const insurance = await insuranceFact(workspaceId, locale);
  if (insurance.duplicateKinds.length || insurance.missingKinds.length)
    items.push({
      key: "insurance",
      tone: "watch",
      title: he
        ? "כיסוי ביטוחי לבדיקה"
        : locale === "fr"
          ? "Couverture d’assurance à revoir"
          : locale === "ru"
            ? "Проверьте страховое покрытие"
            : "Insurance cover to review",
      body: he
        ? insurance.duplicateKinds.length
          ? `נמצאו ${insurance.duplicateKinds.length} סוגי כיסוי כפולים.`
          : `לא נמצא כיסוי ל: ${insurance.missingKinds.slice(0, 3).join(", ")}.`
        : locale === "fr"
          ? insurance.duplicateKinds.length
            ? `Types de couverture en double : ${insurance.duplicateKinds.length}.`
            : `Aucune couverture trouvée pour : ${insurance.missingKinds.slice(0, 3).join(", ")}.`
          : locale === "ru"
            ? insurance.duplicateKinds.length
              ? `Дублирующихся видов страховки: ${insurance.duplicateKinds.length}.`
              : `Не найдена страховка: ${insurance.missingKinds.slice(0, 3).join(", ")}.`
            : insurance.duplicateKinds.length
              ? `${insurance.duplicateKinds.length} duplicate cover types were found.`
              : `No cover was found for: ${insurance.missingKinds.slice(0, 3).join(", ")}.`,
      evidence: evidence("insurance", insurance.monthlyPremium.formatted, insurance.asOf),
      action: {
        href: "/insurance",
        label: he
          ? "לבדוק ביטוח"
          : locale === "fr"
            ? "Vérifier l’assurance"
            : locale === "ru"
              ? "Проверить страховки"
              : "Review insurance",
      },
    });
  const planned = await plannedFact(workspaceId, locale);
  if (planned.overdue > 0)
    items.push({
      key: "planned_overdue",
      tone: "watch",
      title: he
        ? "הוצאה מתוכננת באיחור"
        : locale === "fr"
          ? "Une dépense prévue est en retard"
          : locale === "ru"
            ? "Запланированный платёж просрочен"
            : "A planned item is overdue",
      body: he
        ? `${planned.overdue} הוצאות מתוכננות עברו את התאריך.`
        : locale === "fr"
          ? `Dépenses prévues dont la date est passée : ${planned.overdue}.`
          : locale === "ru"
            ? `Запланированных платежей с прошедшей датой: ${planned.overdue}.`
            : `${planned.overdue} planned items are past their date.`,
      evidence: evidence("planned", String(planned.overdue), planned.asOf),
      action: {
        href: "/planned",
        label: he
          ? "לפתוח מתוכננות"
          : locale === "fr"
            ? "Ouvrir les dépenses prévues"
            : locale === "ru"
              ? "Открыть план"
              : "Open planned",
      },
    });
  if (items.length === 0)
    items.push({
      key: "steady",
      tone: "good",
      title: he
        ? "התמונה יציבה"
        : locale === "fr"
          ? "La situation est stable"
          : locale === "ru"
            ? "Всё стабильно"
            : "The picture is steady",
      body: he
        ? "לא נמצאו חריגות או חיובים דחופים. אפשר להמשיך כרגיל."
        : locale === "fr"
          ? "Aucune anomalie ni aucun débit urgent. Continuez comme d’habitude."
          : locale === "ru"
            ? "Аномалий и срочных списаний не найдено. Продолжайте как обычно."
            : "No anomalies or urgent charges were found. Continue as usual.",
      evidence: evidence("steady", "ok", new Date().toISOString()),
      action: {
        href: "/",
        label: he
          ? "לבית"
          : locale === "fr"
            ? "Ouvrir l’accueil"
            : locale === "ru"
              ? "На главную"
              : "Open home",
      },
    });
  const rank = { act: 0, watch: 1, good: 2 } as const;
  return {
    asOf: today,
    generatedAt: new Date().toISOString(),
    items: items.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, 3),
  };
}

export function briefingText(
  briefing: PipBriefing,
  locale: PipLocale,
  headersOnly = false,
): string {
  const he = locale === "he";
  const head = he
    ? "התדריך היומי של Pip (פיפ)"
    : locale === "fr"
      ? "Le point du jour de Pip"
      : locale === "ru"
        ? "Ежедневная сводка от Pip"
        : "Pip's daily briefing";
  if (headersOnly) return head;
  return [head, ...briefing.items.map((item) => `• ${item.title}: ${item.body}`)].join("\n");
}
