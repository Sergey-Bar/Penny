/** "Ask your money": a small rule-based question parser for Hebrew, English, Russian and French. No AI. */

import { intlLocale } from "@/i18n/locales";
import { budgetMonthByKey, budgetMonthRange, shiftBudgetMonthKey } from "./finance-period";

type AskIntent = "spent" | "income" | "biggest" | "untilPayday" | "subscriptions" | "savings";

interface AskPeriod {
  /** Inclusive ISO dates. */
  from: string;
  to: string;
  /** True when the question named the period (otherwise a default was used). */
  explicit: boolean;
}

export interface ParsedQuestion {
  intent: AskIntent | null;
  categoryId?: number;
  merchant?: string;
  period: AskPeriod;
}

export interface AskCategory {
  id: number;
  /** Raw name plus its translations. */
  names: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** The first household month of the quarter holding `key`. */
const quarterStartKey = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return `${year}-${pad(Math.floor((month - 1) / 3) * 3 + 1)}`;
};

const HE_MONTHS = [
  "ינואר",
  "פברואר",
  "מרץ",
  "אפריל",
  "מאי",
  "יוני",
  "יולי",
  "אוגוסט",
  "ספטמבר",
  "אוקטובר",
  "נובמבר",
  "דצמבר",
];
const EN_MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

// Any case form: "в августе", "за август".
const RU_MONTHS =
  "январ феврал март апрел ма[йяе]$ июн июл август сентябр октябр ноябр декабр".split(" ");
const FR_MONTHS =
  "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(" ");

/** Lowercase, drop punctuation and Hebrew geresh/maqaf so "ב-3" reads as "ב 3". */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[?!.,:;"'’«»׳״()\-־–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A word plus forms without one or two Hebrew prefix letters ("לוולט" → "וולט") and without a plural ending. */
function variants(word: string): string[] {
  const forms = [word];
  if (/^[הלבשומכ]/.test(word) && word.length > 3) forms.push(word.slice(1));
  if (/^[הלבשומכ]{2}/.test(word) && word.length > 4) forms.push(word.slice(2));
  for (const w of [...forms]) {
    if (/(ים|ות)$/.test(w) && w.length > 4) forms.push(w.slice(0, -2));
    if (/[a-z]s$/.test(w) && w.length > 3) forms.push(w.slice(0, -1));
    // Russian case endings: "одежду" and "Одежда" meet at "одежд".
    if (/^[а-яё]{4,}$/.test(w)) forms.push(w.replace(/[аяоёеуюыиьй]{1,2}$/, ""));
  }
  return [...new Set(forms)];
}

/**
 * The period a question means, in household months that start on `startDay` (1 for calendar
 * months), so "last month" is the same range the budget screen uses.
 */
function parsePeriod(q: string, today: Date, startDay = 1): AskPeriod {
  const t = iso(today);
  const current = budgetMonthRange(startDay, t);
  const key = current.key;
  const year = today.getFullYear();
  const monthIndex = today.getMonth();
  const lastN = q.match(/(\d+)\s*(?:החודשים|חודשים|months|месяц|mois)/);
  if (lastN) {
    const n = Math.max(1, Math.min(36, Number(lastN[1])));
    return { from: budgetMonthRange(startDay, t, -(n - 1)).from, to: t, explicit: true };
  }
  if (/היום|today|сегодня|aujourd/.test(q)) return { from: t, to: t, explicit: true };
  if (/השבוע|this week|этой неделе|cette semaine/.test(q))
    return {
      from: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay())),
      to: t,
      explicit: true,
    };
  if (
    /חודש שעבר|החודש הקודם|last month|previous month|прошл\S* месяц|mois (?:dernier|passé|précédent)/.test(
      q,
    )
  ) {
    const previous = budgetMonthRange(startDay, t, -1);
    return { from: previous.from, to: previous.to, explicit: true };
  }
  if (/רבעון שעבר|הרבעון הקודם|last quarter|прошл\S* квартал|trimestre dernier/.test(q)) {
    const start = quarterStartKey(key);
    return {
      from: budgetMonthByKey(startDay, shiftBudgetMonthKey(start, -3)).from,
      to: budgetMonthByKey(startDay, shiftBudgetMonthKey(start, -1)).to,
      explicit: true,
    };
  }
  if (/רבעון|quarter|квартал|trimestre/.test(q))
    return { from: budgetMonthByKey(startDay, quarterStartKey(key)).from, to: t, explicit: true };
  if (
    /שנה שעברה|השנה הקודמת|last year|прошл\S* год|(?:année|an) (?:dernière|dernier|passée?)/.test(q)
  ) {
    return {
      from: budgetMonthByKey(startDay, `${year - 1}-01`).from,
      to: budgetMonthByKey(startDay, `${year - 1}-12`).to,
      explicit: true,
    };
  }
  if (/השנה|this year|year to date|этом году|этот год|cette année/.test(q)) {
    const start = budgetMonthByKey(startDay, `${year}-01`).from;
    return { from: start <= t ? start : `${year}-01-01`, to: t, explicit: true };
  }
  const words = q.split(" ");
  for (let i = 0; i < 12; i++) {
    const ru = new RegExp(`^${RU_MONTHS[i]}`);
    if (
      words.some((w) => variants(w).includes(HE_MONTHS[i]) || ru.test(w)) ||
      words.includes(EN_MONTHS[i]) ||
      words.includes(FR_MONTHS[i])
    ) {
      const named = `${i <= monthIndex ? year : year - 1}-${pad(i + 1)}`;
      const range = budgetMonthByKey(startDay, named);
      return { from: range.from, to: named === key ? t : range.to, explicit: true };
    }
  }
  if (/החודש|this month|этом месяце|этот месяц|ce mois/.test(q))
    return { from: current.from, to: t, explicit: true };
  return { from: current.from, to: t, explicit: false };
}

function parseIntent(q: string): AskIntent | null {
  if (/מנוי|subscription|подпис|abonnement/.test(q)) return "subscriptions";
  if (
    /משכורת|payday|paycheck|salary|зарплат|paie|salaire/.test(q) &&
    /נשאר|left|until|עד|остал|reste/.test(q)
  )
    return "untilPayday";
  if (/חוסכ|חוסך|חיסכון|חסכתי|saving|save|откладыва|сбереж|накоп|épargn/.test(q)) return "savings";
  if (/הכי גדול|הגדולה|הגדול ביותר|biggest|largest|сам\S* (крупн|больш)|plus (gros|grand)/.test(q))
    return "biggest";
  if (
    /נכנס|הכנסה|הכנסות|הרווחתי|קיבלתי|income|earn|came in|пришло|поступил|доход|заработ|получил|revenu|gagné|reçu|arrivé/.test(
      q,
    )
  )
    return "income";
  if (
    /הוצאתי|שילמתי|הוצאה|הוצאות|בזבזתי|spen[dt]|pay|paid|cost|ушл[оаи]|потрат|трат|расход|заплат|оплат|dépens|payé|coûté/.test(
      q,
    )
  )
    return "spent";
  return null;
}

/** "How can we save?" asks for advice; no total answers it. */
const ADVICE = /איך (אפשר|ניתן|לחסוך|נוכל|אוכל|כדאי)|how (can|to|should)|сэконом|économiser/;

// Words that never name a category or merchant.
const STOP = new Set(
  "כמה מה מתי איך אני לי שלי שלך על את זה הזה הזאת היה היו עד יותר הכי בחודש החודש חודש שעבר השנה שנה שעברה השבוע היום רבעון הרבעון הקודם האחרונים חודשים הוצאתי שילמתי הוצאה הוצאות נכנס הכנסה ההוצאה גדולה גדול נשאר how much what did i on at for in the this last my spend spent pay paid month year week today quarter months total altogether so far and why which was were we us our is are do does all everything בסך הכל הכול יצא עלה סה כ сколько я мы у меня нас мне нам на в во за с и это этом этот эта эту последние последних прошлом прошлый прошлую месяце месяц месяца месяцев месяцы году год года неделе неделю квартале квартал сегодня какой какая какие самый самая крупный крупная большой большая ушло ушла ушли потратил потратила потратили потрачено трат траты расход расхода расходы расходов было всего заплатил заплатила заплатили оплатил оплатила combien ai je j nous avons on a est il le la les l de du des d en au aux un une ce cette ces ci mois an année semaine trimestre derniers dernier dernière dernières passé passée aujourd hui dépensé dépense dépenses payé coûté quelle quel quels quelles sont ma mon mes nos plus gros grosse grande pour sur chez à et tout".split(
    " ",
  ),
);

const isMonth = (word: string) =>
  variants(word).some((v) => HE_MONTHS.includes(v)) ||
  EN_MONTHS.includes(word) ||
  FR_MONTHS.includes(word) ||
  RU_MONTHS.some((m) => new RegExp(`^${m}`).test(word));

/** The word when the question clearly uses it as a payee ("on Wolt", "שילמתי לוולט"), otherwise null. */
function namedMerchant(asked: string[], word: string): string | null {
  const before = asked[asked.indexOf(word) - 1] ?? "";
  if (/^(שילמתי|שילמנו)$/.test(before) && /^ל../.test(word)) return word.slice(1);
  return /^(על|on|at|to|pay|paid|на|в|chez|à|payé)$/.test(before) ? word : null;
}

/** Parse a question. `descriptions` are the workspace's transaction descriptions, used for merchant matching. */
export function parseQuestion(
  question: string,
  today: Date,
  categories: AskCategory[],
  descriptions: string[],
  startDay = 1,
): ParsedQuestion {
  const q = normalize(question);
  const period = parsePeriod(q, today, startDay);
  if (ADVICE.test(q)) return { intent: null, period };
  let intent = parseIntent(q);
  const words = q.split(" ").filter((w) => !STOP.has(w) && !/^\d+$/.test(w));
  const result: ParsedQuestion = { intent, period };
  if (intent && intent !== "spent" && intent !== "income" && intent !== "biggest") return result;

  const catForms = categories.map((c) => ({
    id: c.id,
    forms: new Set(
      c.names
        .flatMap((n) => [
          normalize(n),
          ...normalize(n)
            .split(" ")
            .filter((w) => w.length >= 3),
        ])
        .flatMap(variants),
    ),
  }));
  // A category's whole name comes before one that only shares a word with the question, and a longer name before a
  // shorter one: "food delivery" is Food Delivery, "food" is Food.
  const asked = q.split(" ");
  const names = categories
    // What people call Food when its translated name differs or is too short to decline by rule.
    .flatMap((c) =>
      [...c.names, ...(c.names.includes("Food") ? ["אוכל", "nourriture", "еду", "еды"] : [])].map(
        (n) => ({
          id: c.id,
          parts: normalize(n).split(" "),
        }),
      ),
    )
    .sort((a, b) => b.parts.length - a.parts.length);
  const whole = names.find(({ parts: [first, ...rest] }) =>
    asked.some(
      (w, i) =>
        first.length >= 3 &&
        (rest.length > 0 || words.includes(w)) &&
        variants(w).includes(first) &&
        rest.every((part, k) => asked[i + 1 + k] === part),
    ),
  );
  const partial = catForms.find((c) =>
    words.some((w) => variants(w).some((v) => v.length >= 3 && c.forms.has(v))),
  );
  const category = whole ?? partial;
  if (category) result.categoryId = category.id;
  if (result.categoryId == null) {
    const starts = descriptions.flatMap((d) => d.toLowerCase().split(/[^\p{L}\p{N}]+/u));
    outer: for (const w of words) {
      // Longest form first, so "לוולט" tries "לוולט" before "וולט".
      for (const v of variants(w)
        .filter((v) => v.length >= 3)
        .sort((a, b) => b.length - a.length)) {
        if (starts.some((word) => word.startsWith(v))) {
          result.merchant = v;
          break outer;
        }
      }
    }
  }
  if (!intent && (result.categoryId != null || result.merchant)) intent = "spent";
  // Something was named that is not in the data. The household total would be a wrong answer to that.
  if (intent === "spent" && result.categoryId == null && !result.merchant) {
    const unknown = words.filter((w) => !isMonth(w));
    const named = unknown.length === 1 ? namedMerchant(asked, unknown[0]) : null;
    if (named) result.merchant = named;
    else if (unknown.length > 0) intent = null;
  }
  return { ...result, intent };
}

/** "בין 1 ל-31 באוקטובר" / "between Oct 1 and Oct 31". */
export function periodLabel(p: { from: string; to: string }, locale: string): string {
  const d = (s: string) => new Date(`${s}T12:00:00`);
  const a = d(p.from);
  const b = d(p.to);
  const sameYear = a.getFullYear() === b.getFullYear();
  if (locale === "he") {
    const yr = (x: Date) => (sameYear ? "" : ` ${x.getFullYear()}`);
    if (p.from === p.to) return `ב-${a.getDate()} ב${HE_MONTHS[a.getMonth()]}`;
    if (sameYear && a.getMonth() === b.getMonth())
      return `בין ${a.getDate()} ל-${b.getDate()} ב${HE_MONTHS[a.getMonth()]}`;
    return `בין ${a.getDate()} ב${HE_MONTHS[a.getMonth()]}${yr(a)} ל-${b.getDate()} ב${HE_MONTHS[b.getMonth()]}${yr(b)}`;
  }
  const f = (x: Date) =>
    x.toLocaleDateString(intlLocale(locale), {
      month: "short",
      day: "numeric",
      ...(sameYear ? {} : { year: "numeric" }),
    });
  if (locale === "fr") return p.from === p.to ? `le ${f(a)}` : `du ${f(a)} au ${f(b)}`;
  if (locale === "ru") return p.from === p.to ? f(a) : `${f(a)} – ${f(b)}`;
  return p.from === p.to ? `on ${f(a)}` : `between ${f(a)} and ${f(b)}`;
}

/** Typed text that looks like a question rather than a page name. */
export function looksLikeQuestion(text: string): boolean {
  const s = text.trim();
  return (
    s.length > 3 &&
    (/[?？]$/.test(s) ||
      /^(כמה|מה|מתי|איך|האם|how|what|when|did|сколько|как|какой|какая|какие|когда|combien|quel|quelle|quels|quelles|quand|comment)\s/i.test(
        s,
      ))
  );
}

/** What POST /api/ask returns: one sentence first, then the numbers and up to 5 rows. */
export interface AskAnswer {
  source: "rules" | "ai" | "none";
  sentence: string;
  period?: string;
  numbers: { label: string; value: string }[];
  rows: { date: string; label: string; amount: string }[];
  link?: { href: string; label: string };
  examples?: string[];
}
