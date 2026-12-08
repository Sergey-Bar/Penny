/**
 * Benefits catalog, matching and ranking. Pure and deterministic: no AI, no network, no household
 * data leaves the device. The catalog is the single source shared with the website builder.
 */
import type { Suggestion, SuggestionTxn } from "./suggestions";
import { insuranceOverlaps } from "./insurance";
import { fundFeeGap } from "./money-on-table";
import { shekels } from "./money";
import type { InsurancePolicy } from "./types";

const BENEFIT_CATEGORIES = ["bank", "trading", "everyday", "cashflow"] as const;
type BenefitCategory = (typeof BENEFIT_CATEGORIES)[number];

const BENEFIT_LOCALES = ["he", "en", "ru"] as const;
export type BenefitLocale = (typeof BENEFIT_LOCALES)[number];

const BENEFIT_OPPORTUNITY_TYPES = [
  "fees",
  "interest",
  "fx",
  "fxMarkup",
  "commissions",
  "fundFees",
  "insurance",
  "price",
  "leak",
  "idle",
] as const;
type BenefitOpportunityType = (typeof BENEFIT_OPPORTUNITY_TYPES)[number];

type BenefitConfidence = "high" | "medium" | "low";
type BenefitEligibility = "likely" | "checkTerms" | "unlikely";
type BenefitMatchKind = "partnerOffer" | "reviewOnly";

interface BenefitEligibilityRules {
  newCustomerOnly: boolean;
  minDeposit: number | null;
  minMonthlyTransfer: number | null;
  minActivityDays: number | null;
  requiresCode: string | null;
  earlyClosurePenalty: boolean;
}

interface BenefitTranslation {
  title: string;
  summary: string;
  valueLabel: string;
  steps: string[];
  terms: string;
  eligibilityNote: string;
}

interface BenefitMatchRules {
  opportunityTypes: BenefitOpportunityType[];
  categories: string[];
  /** The most this offer can save a household a year, used to cap estimates. */
  maxSaving: number;
  /** A conservative typical annual value, used only to pick between alternatives. */
  estimatedValue: number;
}

export interface BenefitOffer {
  id: string;
  category: BenefitCategory;
  partner: string;
  eligibility: BenefitEligibilityRules;
  ctaUrl: string;
  termsUrl: string;
  sourceUrl: string;
  validFrom: string;
  /** null means no published end date. */
  validUntil: string | null;
  lastVerified: string;
  affiliate: boolean;
  /** Display-only. Never used for inclusion, filtering or order. */
  compensation?: string | null;
  disclosure: Record<BenefitLocale, string>;
  translations: Record<BenefitLocale, BenefitTranslation>;
  match: BenefitMatchRules;
  sortValue: number;
}

export interface BenefitMatch {
  id: string;
  benefitId: string;
  opportunityType: BenefitOpportunityType;
  title: string;
  reason: string;
  evidence: string[];
  estimatedAnnualSaving: number;
  savingBasis: string;
  confidence: BenefitConfidence;
  eligibility: BenefitEligibility;
  kind: BenefitMatchKind;
  actionHref: string;
  dismissKey: string;
  /** True when the offer has not been verified for more than 90 days. */
  stale: boolean;
}

interface BenefitAsset {
  id: number;
  name: string;
  type: string;
  valueIls: number | null;
  monthlyDeposit: number | null;
  feeDeposit: number | null;
  feeBalance: number | null;
}

export type BenefitPolicy = Pick<
  InsurancePolicy,
  "name" | "kind" | "insured" | "monthlyPremium"
> & {
  archived?: boolean;
};

export interface MatchBenefitsInput {
  suggestions: Suggestion[];
  transactions: SuggestionTxn[];
  assets?: BenefitAsset[];
  policies?: BenefitPolicy[];
  today: string;
  catalog: BenefitOffer[];
  locale?: BenefitLocale;
  /** Personalized matching is on by default and can be turned off in Settings. */
  enabled?: boolean;
  /** Checking balance known from synced accounts, when available. */
  checking?: number;
  /** Liquid cash and deposits known from assets, when available. */
  liquid?: number;
  dismissed?: Iterable<string>;
}

const CATEGORY_ORDER: BenefitCategory[] = ["bank", "trading", "everyday", "cashflow"];
const CONFIDENCE_ORDER: Record<BenefitConfidence, number> = { high: 0, medium: 1, low: 2 };
const MIN_SAVING = 100;
const STALE_DAYS = 90;

const ACCOUNT_FEE = /דמי ניהול חשבון|עמלת חשבון|account fee|monthly account fee/i;
const CARD_FEE = /דמי כרטיס|card fee/i;
const COMMISSION = /עמלת קנייה|עמלת מכירה|עמלת מסחר|commission/i;
const GROCERY_CATEGORIES = new Set([
  "groceries",
  "supermarket",
  "supermarkets",
  "food",
  "grocery",
  "סופרמרקט",
  "מזון",
  "קניות מזון",
]);

const month = (date: string) => date.slice(0, 7);
const clean = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/[0-9]{4,}/g, "")
    .trim();

function daysBetween(a: string, b: string): number {
  return Math.abs((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

export function isExpired(offer: Pick<BenefitOffer, "validUntil">, today: string): boolean {
  return offer.validUntil != null && offer.validUntil < today;
}

export function isActive(
  offer: Pick<BenefitOffer, "validFrom" | "validUntil">,
  today: string,
): boolean {
  return offer.validFrom <= today && !isExpired(offer, today);
}

export function isStale(
  offer: Pick<BenefitOffer, "lastVerified">,
  today: string,
  maxDays = STALE_DAYS,
): boolean {
  return daysBetween(offer.lastVerified, today) > maxDays;
}

function categoryRank(category: BenefitCategory): number {
  return CATEGORY_ORDER.indexOf(category);
}

export function activeBenefitOffers(offers: BenefitOffer[], today: string): BenefitOffer[] {
  return offers
    .filter((offer) => isActive(offer, today))
    .sort(
      (a, b) => categoryRank(a.category) - categoryRank(b.category) || a.sortValue - b.sortValue,
    );
}

export function offerForMatch(
  match: BenefitMatch,
  offers: BenefitOffer[],
): BenefitOffer | undefined {
  return offers.find((offer) => offer.id === match.benefitId);
}

export function sortBenefitMatches(
  matches: BenefitMatch[],
  offers: BenefitOffer[],
): BenefitMatch[] {
  const byId = new Map(offers.map((offer) => [offer.id, offer]));
  return [...matches].sort((a, b) => {
    const saving = b.estimatedAnnualSaving - a.estimatedAnnualSaving;
    if (saving) return saving;
    const confidence = CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence];
    if (confidence) return confidence;
    const steps =
      (byId.get(a.benefitId)?.translations.he.steps.length ?? 0) -
      (byId.get(b.benefitId)?.translations.he.steps.length ?? 0);
    if (steps) return steps;
    const order =
      (byId.get(a.benefitId)?.sortValue ?? 9999) - (byId.get(b.benefitId)?.sortValue ?? 9999);
    if (order) return order;
    return a.id.localeCompare(b.id);
  });
}

/** Partner matches safe to surface under "For you": data-backed, eligible, fresh, one per offer. */
export function forYouMatches(
  matches: BenefitMatch[],
  offers: BenefitOffer[],
  today: string,
): BenefitMatch[] {
  const byId = new Map(offers.map((offer) => [offer.id, offer]));
  const seen = new Set<string>();
  return sortBenefitMatches(
    matches.filter((match) => {
      const offer = byId.get(match.benefitId);
      if (!offer || !isActive(offer, today)) return false;
      if (match.kind !== "partnerOffer" || match.stale) return false;
      if (match.eligibility === "unlikely") return false;
      if (seen.has(match.benefitId)) return false;
      seen.add(match.benefitId);
      return true;
    }),
    offers,
  );
}

/** Review-only findings for "Worth checking": no affiliate CTA and no partner recommendation. */
export function worthCheckingMatches(matches: BenefitMatch[]): BenefitMatch[] {
  return matches
    .filter((match) => match.kind === "reviewOnly" && match.estimatedAnnualSaving >= MIN_SAVING)
    .sort(
      (a, b) =>
        b.estimatedAnnualSaving - a.estimatedAnnualSaving ||
        CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence],
    );
}

const COPY = {
  he: {
    feesTitle: "עמלות בנק",
    feesReason: "הבנק גבה {amount} בעמלות בנק ב-12 החודשים האחרונים.",
    feesBasis: "לפי העמלות ששולמו בפועל, עד תקרת ההטבה ({cap}).",
    feesReviewBasis: "לפי העמלות ששולמו בפועל ב-12 החודשים האחרונים.",
    feeSplit: "פירוט: דמי ניהול חשבון {account}, דמי כרטיס {card}.",
    feeSplitAccount: "פירוט: דמי ניהול חשבון {amount}.",
    feeSplitCard: "פירוט: דמי כרטיס {amount}.",
    fxTitle: "עמלות המרה",
    fxReason: "שילמתם {amount} בעמלות המרה ב-12 החודשים האחרונים.",
    fxBasis: "לפי עמלות ההמרה בפועל, עד תקרת ההטבה ({cap}).",
    fxReviewBasis: "לפי עמלות ההמרה ששולמו בפועל ב-12 החודשים האחרונים.",
    fxMarkupTitle: "פער שער בכרטיס",
    fxMarkupReason: "שילמתם {amount} מעל שער השוק על חיובי מט״ח בכרטיס.",
    fxMarkupBasis: "לפי פער השער בפועל, עד תקרת ההטבה ({cap}).",
    fxMarkupReviewBasis: "לפי פער השער בפועל על חיובי מט״ח בכרטיס.",
    commissionsTitle: "עמלות מסחר",
    commissionsReason: "שילמתם {amount} בעמלות קנייה, מכירה או מסחר ב-12 החודשים האחרונים.",
    commissionsBasis: "לפי עמלות המסחר ששולמו בפועל, עד תקרת ההטבה ({cap}).",
    commissionsReviewBasis: "לפי עמלות המסחר ששולמו בפועל ב-12 החודשים האחרונים.",
    interestTitle: "ריבית יתרת חובה",
    interestReason: "ריבית המשיכה ביתרת חובה עלתה {amount} בשנה.",
    interestBasis: "לפי חיובי הריבית בפועל ב-12 החודשים האחרונים.",
    fundFeesTitle: "דמי ניהול בקרנות",
    fundFeesReason: "דמי הניהול בקרנות שלכם גבוהים מהממוצע ב-{amount} בשנה.",
    fundFeesBasis: "לפי היתרה, ההפקדות ודמי הניהול שהזנתם, מול מדד העמלות המקובל.",
    insuranceTitle: "כפילות בכיסוי ביטוחי",
    insuranceReason: "מצאנו כיסויים חופפים שעולים {amount} בשנה.",
    insuranceBasis: "לפי הפרמיה החודשית הנמוכה מבין הפוליסות החופפות.",
    priceTitle: "עליית מחיר בחיובים חוזרים",
    priceReason: "החיובים החוזרים עולים כעת {amount} יותר בשנה.",
    priceBasis: "לפי ההפרש בין המחיר הקודם למחיר הנוכחי, כפול 12.",
    leakTitle: "הוצאות קטנות חוזרות",
    leakReason: "יש {count} חיובים קטנים אצל {name}, בסך {amount} בשנה.",
    leakBasis: "לפי החיובים בפועל ב-30 הימים האחרונים, מוכפל ל-12 חודשים.",
    groceryTitle: "הנחה בסופר",
    groceryReason: "ההוצאה אצל {name} היא {amount} בשנה, וסוג ההוצאה מתאים לתווי קנייה בסופר.",
    groceryBasis: "לפי 7% מההוצאה השנתית בפועל אצל הסוחר, עד תקרת ההטבה ({cap}).",
    idleTitle: "מזומן לא פעיל",
    idleReason: "מונח בחשבון {amount} מעל כרית הביטחון, בלי תשואה.",
    idleBasis: "לפי תשואה שנתית של 4% על היתרה העודפת, כפי שחושב ביתר הסיכומים.",
    evidenceCharges: "{count} חיובים תואמים לאורך {months} חודשים.",
    evidenceOffer: "ההצעה נבדקה ב-{date}.",
    evidenceMonths: "מבוסס על {months} חודשי נתונים.",
    evidenceThin: "יש פחות משלושה חודשי נתונים, ולכן הביטחון נמוך.",
    evidenceFunds: "קרנות עם פער: {names}.",
    evidencePolicies: "פוליסות חופפות: {names}.",
    evidenceItems: "פריטים: {names}.",
  },
  en: {
    feesTitle: "Bank fees",
    feesReason: "The bank charged {amount} in bank fees over the last 12 months.",
    feesBasis: "Based on the fees actually paid, capped at the offer's {cap} maximum.",
    feesReviewBasis: "Based on the fees actually paid over the last 12 months.",
    feeSplit: "Breakdown: account fees {account}, card fees {card}.",
    feeSplitAccount: "Breakdown: account fees {amount}.",
    feeSplitCard: "Breakdown: card fees {amount}.",
    fxTitle: "Conversion fees",
    fxReason: "You paid {amount} in conversion fees over the last 12 months.",
    fxBasis: "Based on the conversion fees actually paid, capped at the offer's {cap} maximum.",
    fxReviewBasis: "Based on the conversion fees actually paid over the last 12 months.",
    fxMarkupTitle: "Card exchange-rate markup",
    fxMarkupReason: "You paid {amount} above the market rate on foreign-currency card charges.",
    fxMarkupBasis: "Based on the actual markup, capped at the offer's {cap} maximum.",
    fxMarkupReviewBasis: "Based on the actual markup on foreign-currency card charges.",
    commissionsTitle: "Trading commissions",
    commissionsReason:
      "You paid {amount} in buying, selling or trading commissions over the last 12 months.",
    commissionsBasis:
      "Based on the trading commissions actually paid, capped at the offer's {cap} maximum.",
    commissionsReviewBasis:
      "Based on the trading commissions actually paid over the last 12 months.",
    interestTitle: "Overdraft interest",
    interestReason: "Overdraft interest cost you {amount} a year.",
    interestBasis: "Based on the interest charges in the last 12 months.",
    fundFeesTitle: "Fund management fees",
    fundFeesReason: "Your fund management fees are {amount} a year above the benchmark.",
    fundFeesBasis:
      "Based on the balance, deposits and fees you entered, against the published benchmark.",
    insuranceTitle: "Overlapping insurance cover",
    insuranceReason: "We found overlapping cover that costs {amount} a year.",
    insuranceBasis: "Based on the lower monthly premium among the overlapping policies.",
    priceTitle: "Recurring charges went up",
    priceReason: "Recurring charges now cost {amount} more a year.",
    priceBasis: "Based on the difference between the old and new price, times 12.",
    leakTitle: "Small recurring charges",
    leakReason: "There are {count} small charges at {name}, totalling {amount} a year.",
    leakBasis: "Based on the charges in the last 30 days, scaled to 12 months.",
    groceryTitle: "Supermarket discount",
    groceryReason:
      "Spending at {name} is {amount} a year, and the category fits supermarket vouchers.",
    groceryBasis:
      "Based on 7% of the actual annual spend at the merchant, capped at the offer's {cap} maximum.",
    idleTitle: "Idle cash",
    idleReason: "{amount} sits in the account above the safety buffer, earning nothing.",
    idleBasis:
      "Based on a 4% annual return on the excess balance, the same rate the overview uses.",
    evidenceCharges: "{count} matching charges over {months} months.",
    evidenceOffer: "The offer was checked on {date}.",
    evidenceMonths: "Based on {months} months of data.",
    evidenceThin: "There is less than three months of data, so confidence is low.",
    evidenceFunds: "Funds with a gap: {names}.",
    evidencePolicies: "Overlapping policies: {names}.",
    evidenceItems: "Items: {names}.",
  },
  ru: {
    feesTitle: "Банковские комиссии",
    feesReason: "Банк списал {amount} банковских комиссий за последние 12 месяцев.",
    feesBasis: "По фактически уплаченным комиссиям, не выше максимума предложения ({cap}).",
    feesReviewBasis: "По фактически уплаченным комиссиям за последние 12 месяцев.",
    feeSplit: "Разбивка: комиссия за счёт {account}, комиссия за карту {card}.",
    feeSplitAccount: "Разбивка: комиссия за счёт {amount}.",
    feeSplitCard: "Разбивка: комиссия за карту {amount}.",
    fxTitle: "Комиссии за конвертацию",
    fxReason: "Вы заплатили {amount} за конвертацию за последние 12 месяцев.",
    fxBasis: "По фактическим комиссиям за конвертацию, не выше максимума предложения ({cap}).",
    fxReviewBasis: "По фактическим комиссиям за конвертацию за последние 12 месяцев.",
    fxMarkupTitle: "Наценка к курсу по карте",
    fxMarkupReason: "Вы заплатили {amount} сверх рыночного курса по валютным операциям карты.",
    fxMarkupBasis: "По фактической наценке, не выше максимума предложения ({cap}).",
    fxMarkupReviewBasis: "По фактической наценке по валютным операциям карты.",
    commissionsTitle: "Торговые комиссии",
    commissionsReason: "Вы заплатили {amount} торговых комиссий за последние 12 месяцев.",
    commissionsBasis: "По фактическим торговым комиссиям, не выше максимума предложения ({cap}).",
    commissionsReviewBasis: "По фактическим торговым комиссиям за последние 12 месяцев.",
    interestTitle: "Проценты по овердрафту",
    interestReason: "Проценты по овердрафту стоили вам {amount} в год.",
    interestBasis: "По фактическим начислениям процентов за последние 12 месяцев.",
    fundFeesTitle: "Комиссии за управление фондами",
    fundFeesReason: "Ваши комиссии за управление фондами на {amount} в год выше ориентира.",
    fundFeesBasis:
      "По остатку, взносам и комиссиям, которые вы указали, в сравнении с опубликованным ориентиром.",
    insuranceTitle: "Пересекающееся страховое покрытие",
    insuranceReason: "Мы нашли пересекающееся покрытие стоимостью {amount} в год.",
    insuranceBasis: "По меньшей месячной премии среди пересекающихся полисов.",
    priceTitle: "Регулярные платежи подорожали",
    priceReason: "Регулярные платежи теперь стоят на {amount} больше в год.",
    priceBasis: "По разнице между старой и новой ценой, умноженной на 12.",
    leakTitle: "Мелкие регулярные списания",
    leakReason: "Есть {count} мелких списаний у {name} на {amount} в год.",
    leakBasis: "По списаниям за последние 30 дней, пересчитанным на 12 месяцев.",
    groceryTitle: "Скидка в супермаркете",
    groceryReason:
      "Расходы у {name} составляют {amount} в год, и категория подходит для подарочных карт супермаркета.",
    groceryBasis:
      "По 7% от фактических годовых расходов у продавца, не выше максимума предложения ({cap}).",
    idleTitle: "Простаивающие деньги",
    idleReason: "{amount} лежит на счёте сверх резерва и не приносит дохода.",
    idleBasis: "По годовой доходности 4% на избыточный остаток, как в обзоре.",
    evidenceCharges: "{count} подходящих списаний за {months} месяцев.",
    evidenceOffer: "Предложение проверено {date}.",
    evidenceMonths: "На основе данных за {months} месяцев.",
    evidenceThin: "Данных меньше чем за три месяца, поэтому уверенность низкая.",
    evidenceFunds: "Фонды с разницей: {names}.",
    evidencePolicies: "Пересекающиеся полисы: {names}.",
    evidenceItems: "Позиции: {names}.",
  },
} as const;

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    values[key] === undefined ? `{${key}}` : String(values[key]),
  );
}

function shortDate(value: string, locale: BenefitLocale): string {
  return new Intl.DateTimeFormat(locale === "he" ? "he-IL" : locale === "ru" ? "ru-IL" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
}

function confidenceFor(amount: number, months: number): BenefitConfidence {
  if (months >= 6 && amount >= 300) return "high";
  if (months >= 3 && amount >= MIN_SAVING) return "medium";
  return "low";
}

function eligibilityFor(
  offer: BenefitOffer,
  input: { knownBalance?: number; monthlyIncome?: number; months: number },
): BenefitEligibility {
  if (
    offer.eligibility.minDeposit != null &&
    input.knownBalance != null &&
    input.knownBalance < offer.eligibility.minDeposit
  ) {
    return "unlikely";
  }
  if (
    offer.eligibility.minMonthlyTransfer != null &&
    input.monthlyIncome != null &&
    input.monthlyIncome > 0 &&
    input.monthlyIncome < offer.eligibility.minMonthlyTransfer
  ) {
    return "unlikely";
  }
  // Never infer "new customer"; and thin data always asks the reader to check the terms.
  if (offer.eligibility.newCustomerOnly || input.months < 3) return "checkTerms";
  return "likely";
}

function bestOffer(
  offers: BenefitOffer[],
  amount: number,
  opportunity: BenefitOpportunityType,
  eligibility: { knownBalance?: number; monthlyIncome?: number; months: number },
): BenefitOffer | undefined {
  const candidates = offers.filter((offer) => offer.match.opportunityTypes.includes(opportunity));
  const eligible = candidates.filter((offer) => eligibilityFor(offer, eligibility) !== "unlikely");
  return (eligible.length ? eligible : candidates).sort(
    (a, b) =>
      Math.min(amount, b.match.maxSaving) - Math.min(amount, a.match.maxSaving) ||
      b.match.estimatedValue - a.match.estimatedValue ||
      a.translations.he.steps.length - b.translations.he.steps.length ||
      a.sortValue - b.sortValue,
  )[0];
}

function partnerMatch(args: {
  offer: BenefitOffer;
  opportunity: BenefitOpportunityType;
  locale: BenefitLocale;
  estimated: number;
  reason: string;
  basis: string;
  evidence: string[];
  eligibility: BenefitEligibility;
  confidence: BenefitConfidence;
  stale: boolean;
}): BenefitMatch {
  return {
    id: `benefit-match:${args.offer.id}:${args.opportunity}`,
    benefitId: args.offer.id,
    opportunityType: args.opportunity,
    title: args.offer.translations[args.locale].title,
    reason: args.reason,
    evidence: args.evidence,
    estimatedAnnualSaving: Math.round(args.estimated),
    savingBasis: args.basis,
    confidence: args.confidence,
    eligibility: args.eligibility,
    kind: "partnerOffer",
    actionHref: args.offer.ctaUrl,
    dismissKey: `benefit:${args.offer.id}`,
    stale: args.stale,
  };
}

function reviewMatch(args: {
  benefitId: string;
  opportunity: BenefitOpportunityType;
  title: string;
  reason: string;
  evidence: string[];
  estimated: number;
  basis: string;
  confidence: BenefitConfidence;
  actionHref: string;
}): BenefitMatch {
  return {
    id: `benefit-match:${args.benefitId}`,
    benefitId: args.benefitId,
    opportunityType: args.opportunity,
    title: args.title,
    reason: args.reason,
    evidence: args.evidence,
    estimatedAnnualSaving: Math.round(args.estimated),
    savingBasis: args.basis,
    confidence: args.confidence,
    eligibility: "checkTerms",
    kind: "reviewOnly",
    actionHref: args.actionHref,
    dismissKey: `benefit:${args.benefitId}`,
    stale: false,
  };
}

function sumMatching(txns: SuggestionTxn[], regex: RegExp, today: string, exclude?: RegExp) {
  const since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  let total = 0;
  let count = 0;
  for (const txn of txns) {
    if (txn.amount >= 0 || txn.date <= since) continue;
    if (!regex.test(txn.description)) continue;
    if (exclude?.test(txn.description)) continue;
    total += -txn.amount;
    count++;
  }
  return { total, count };
}

function fundNames(assets: BenefitAsset[]): { names: string[]; gap: number } {
  const names: string[] = [];
  let gap = 0;
  for (const asset of assets) {
    const value = fundFeeGap(asset);
    if (value >= MIN_SAVING) {
      names.push(asset.name);
      gap += value;
    }
  }
  return { names, gap };
}

function insuranceGap(policies: BenefitPolicy[]): { names: string[]; yearly: number } {
  const active = policies.filter((policy) => !policy.archived);
  const overlaps = insuranceOverlaps(active);
  const names: string[] = [];
  let yearly = 0;
  for (const overlap of overlaps) {
    const kind = overlap.kind === "shaban" ? "shaban" : overlap.policyKind;
    const premiums = active
      .filter(
        (policy) =>
          overlap.names.includes(policy.name) &&
          (policy.insured ?? "").trim() === overlap.who &&
          (policy.kind === kind || (kind === "life" && policy.kind === "mortgage_life")),
      )
      .map((policy) => policy.monthlyPremium)
      .sort((a, b) => a - b);
    const saving = overlap.kind === "life" || premiums.length === 0 ? 0 : premiums[0] * 12;
    if (saving >= MIN_SAVING) {
      names.push(overlap.names.join(", "));
      yearly += saving;
    }
  }
  return { names, yearly };
}

function dataMonths(txns: SuggestionTxn[]): number {
  return new Set(txns.map((txn) => month(txn.date))).size;
}

function monthlyIncome(txns: SuggestionTxn[]): number | undefined {
  const months = new Set<string>();
  let total = 0;
  for (const txn of txns) {
    if (txn.kind === "income" && txn.amount > 0) {
      months.add(month(txn.date));
      total += txn.amount;
    }
  }
  return months.size ? total / months.size : undefined;
}

function computedLiquid(assets: BenefitAsset[]): number | undefined {
  const liquidTypes = new Set(["cash", "deposit"]);
  const rows = assets.filter((asset) => liquidTypes.has(asset.type) && asset.valueIls != null);
  return rows.length ? rows.reduce((sum, asset) => sum + (asset.valueIls ?? 0), 0) : undefined;
}

function computedChecking(assets: BenefitAsset[]): number | undefined {
  const rows = assets.filter(
    (asset) => (asset.type === "cash" || asset.type === "bank") && asset.valueIls != null,
  );
  return rows.length ? rows.reduce((sum, asset) => sum + (asset.valueIls ?? 0), 0) : undefined;
}

/**
 * Matches the existing suggestion/asset/policy signals to catalog offers. Returns at most one
 * partner offer per opportunity and review-only findings for the rest. Never sums overlapping
 * offers and never uses compensation metadata in ordering.
 */
export function matchBenefits(input: MatchBenefitsInput): BenefitMatch[] {
  if (input.enabled === false) return [];
  const locale = input.locale ?? "he";
  const copy = COPY[locale];
  const offers = input.catalog.filter((offer) => isActive(offer, input.today));
  const months = dataMonths(input.transactions);
  const thin = months < 3;
  const income = monthlyIncome(input.transactions);
  const liquid = input.liquid ?? computedLiquid(input.assets ?? []);
  const checking = input.checking ?? computedChecking(input.assets ?? []);
  // Checking is a subset of liquid assets; use the larger known pool so a zero checking balance
  // does not hide a deposit the household could still make from savings. With no liquid account
  // at all, the balance is unknown — not zero — and eligibility stays "check the terms".
  const hasKnownLiquid =
    (input.assets ?? []).some(
      (asset) =>
        (asset.type === "cash" || asset.type === "deposit" || asset.type === "bank") &&
        asset.valueIls != null,
    ) ||
    (checking != null && checking > 0) ||
    (liquid != null && liquid > 0);
  const knownBalance = hasKnownLiquid ? Math.max(checking ?? 0, liquid ?? 0) : undefined;
  const eligibilityInput = { knownBalance, monthlyIncome: income, months };
  const dismissed = new Set(input.dismissed ?? []);
  const out: BenefitMatch[] = [];
  let priceYearly = 0;
  const priceNames: string[] = [];

  const offerEligibility = (offer: BenefitOffer) => eligibilityFor(offer, eligibilityInput);
  const stale = (offer: BenefitOffer) => isStale(offer, input.today);
  const evidence = (offer: BenefitOffer, count: number) => {
    const rows = [
      fill(copy.evidenceCharges, { count, months: Math.max(months, 1) }),
      fill(copy.evidenceOffer, { date: shortDate(offer.lastVerified, locale) }),
    ];
    if (thin) rows.push(copy.evidenceThin);
    return rows;
  };

  for (const suggestion of input.suggestions) {
    if (suggestion.type === "fees") {
      const offer = bestOffer(offers, suggestion.yearly, "fees", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.yearly, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          const breakdown = {
            account: sumMatching(input.transactions, ACCOUNT_FEE, input.today, COMMISSION).total,
            card: sumMatching(input.transactions, CARD_FEE, input.today).total,
          };
          const split =
            breakdown.account > 0 && breakdown.card > 0
              ? fill(copy.feeSplit, {
                  account: shekels(breakdown.account, locale),
                  card: shekels(breakdown.card, locale),
                })
              : breakdown.account > 0
                ? fill(copy.feeSplitAccount, {
                    amount: shekels(breakdown.account, locale),
                  })
                : breakdown.card > 0
                  ? fill(copy.feeSplitCard, {
                      amount: shekels(breakdown.card, locale),
                    })
                  : null;
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "fees",
              estimated,
              reason: fill(copy.feesReason, { amount: shekels(suggestion.yearly, locale) }),
              basis: fill(copy.feesBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: [...evidence(offer, suggestion.count), ...(split ? [split] : [])],
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:fees",
            opportunity: "fees",
            title: copy.feesTitle,
            reason: fill(copy.feesReason, { amount: shekels(suggestion.yearly, locale) }),
            evidence: [
              fill(copy.evidenceCharges, { count: suggestion.count, months: Math.max(months, 1) }),
            ],
            estimated: suggestion.yearly,
            basis: copy.feesReviewBasis,
            confidence: confidenceFor(suggestion.yearly, months),
            actionHref: "/transactions",
          }),
        );
      }
    }

    if (suggestion.type === "fx") {
      const offer = bestOffer(offers, suggestion.yearly, "fx", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.yearly, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "fx",
              estimated,
              reason: fill(copy.fxReason, { amount: shekels(suggestion.yearly, locale) }),
              basis: fill(copy.fxBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: evidence(offer, 1),
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:fx",
            opportunity: "fx",
            title: copy.fxTitle,
            reason: fill(copy.fxReason, { amount: shekels(suggestion.yearly, locale) }),
            evidence: [fill(copy.evidenceMonths, { months: Math.max(months, 1) })],
            estimated: suggestion.yearly,
            basis: copy.fxReviewBasis,
            confidence: confidenceFor(suggestion.yearly, months),
            actionHref: "/transactions",
          }),
        );
      }
    }

    if (suggestion.type === "fxMarkup") {
      const offer = bestOffer(offers, suggestion.total, "fxMarkup", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.total, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "fxMarkup",
              estimated,
              reason: fill(copy.fxMarkupReason, { amount: shekels(suggestion.total, locale) }),
              basis: fill(copy.fxMarkupBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: evidence(offer, suggestion.count),
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.total >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:fx-markup",
            opportunity: "fxMarkup",
            title: copy.fxMarkupTitle,
            reason: fill(copy.fxMarkupReason, { amount: shekels(suggestion.total, locale) }),
            evidence: [
              fill(copy.evidenceCharges, { count: suggestion.count, months: Math.max(months, 1) }),
            ],
            estimated: suggestion.total,
            basis: copy.fxMarkupReviewBasis,
            confidence: confidenceFor(suggestion.total, months),
            actionHref: "/transactions",
          }),
        );
      }
    }

    if (suggestion.type === "commissions") {
      const offer = bestOffer(offers, suggestion.yearly, "commissions", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.yearly, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "commissions",
              estimated,
              reason: fill(copy.commissionsReason, { amount: shekels(suggestion.yearly, locale) }),
              basis: fill(copy.commissionsBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: evidence(offer, suggestion.count),
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:commissions",
            opportunity: "commissions",
            title: copy.commissionsTitle,
            reason: fill(copy.commissionsReason, { amount: shekels(suggestion.yearly, locale) }),
            evidence: [
              fill(copy.evidenceCharges, { count: suggestion.count, months: Math.max(months, 1) }),
            ],
            estimated: suggestion.yearly,
            basis: copy.commissionsReviewBasis,
            confidence: confidenceFor(suggestion.yearly, months),
            actionHref: "/investments",
          }),
        );
      }
    }

    if (suggestion.type === "interest" && suggestion.yearly >= MIN_SAVING) {
      out.push(
        reviewMatch({
          benefitId: "review:overdraft",
          opportunity: "interest",
          title: copy.interestTitle,
          reason: fill(copy.interestReason, { amount: shekels(suggestion.yearly, locale) }),
          evidence: [fill(copy.evidenceMonths, { months: Math.max(months, 1) })],
          estimated: suggestion.yearly,
          basis: copy.interestBasis,
          confidence: confidenceFor(suggestion.yearly, months),
          actionHref: "/loans",
        }),
      );
    }

    if (suggestion.type === "price") {
      const yearly = (suggestion.to - suggestion.from) * 12;
      if (yearly > 0) {
        priceYearly += yearly;
        priceNames.push(suggestion.name);
      }
    }

    if (suggestion.type === "leak") {
      const annual = suggestion.monthly * 12;
      const category = input.transactions
        .filter((txn) => clean(txn.description) === suggestion.name)
        .map((txn) => txn.categoryName ?? "")
        .find((name) => GROCERY_CATEGORIES.has(name.toLowerCase()));
      const offer = category ? bestOffer(offers, annual, "leak", eligibilityInput) : undefined;
      if (offer) {
        const estimated = Math.min(Math.round(annual * 0.07), offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "leak",
              estimated,
              reason: fill(copy.groceryReason, {
                name: suggestion.name,
                amount: shekels(annual, locale),
              }),
              basis: fill(copy.groceryBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: [
                fill(copy.evidenceCharges, {
                  count: suggestion.count,
                  months: Math.max(months, 1),
                }),
                fill(copy.evidenceOffer, { date: shortDate(offer.lastVerified, locale) }),
              ],
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (annual >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: `review:leak:${suggestion.name}`,
            opportunity: "leak",
            title: copy.leakTitle,
            reason: fill(copy.leakReason, {
              count: suggestion.count,
              name: suggestion.name,
              amount: shekels(annual, locale),
            }),
            evidence: [fill(copy.evidenceItems, { names: suggestion.name })],
            estimated: annual,
            basis: copy.leakBasis,
            confidence: confidenceFor(annual, months),
            actionHref: "/recurring",
          }),
        );
      }
    }

    if (suggestion.type === "idle") {
      const yearly = suggestion.amount * 0.04;
      if (yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:idle",
            opportunity: "idle",
            title: copy.idleTitle,
            reason: fill(copy.idleReason, { amount: shekels(suggestion.amount, locale) }),
            evidence: [fill(copy.evidenceMonths, { months: Math.max(months, 1) })],
            estimated: yearly,
            basis: copy.idleBasis,
            confidence: confidenceFor(yearly, months),
            actionHref: "/investments",
          }),
        );
      }
    }
  }

  if (priceYearly >= MIN_SAVING) {
    out.push(
      reviewMatch({
        benefitId: "review:price",
        opportunity: "price",
        title: copy.priceTitle,
        reason: fill(copy.priceReason, { amount: shekels(priceYearly, locale) }),
        evidence: [fill(copy.evidenceItems, { names: priceNames.join(", ") })],
        estimated: priceYearly,
        basis: copy.priceBasis,
        confidence: confidenceFor(priceYearly, months),
        actionHref: "/recurring",
      }),
    );
  }

  const funds = fundNames(input.assets ?? []);
  if (funds.gap >= MIN_SAVING) {
    out.push(
      reviewMatch({
        benefitId: "review:fund-fees",
        opportunity: "fundFees",
        title: copy.fundFeesTitle,
        reason: fill(copy.fundFeesReason, { amount: shekels(funds.gap, locale) }),
        evidence: [fill(copy.evidenceFunds, { names: funds.names.join(", ") })],
        estimated: funds.gap,
        basis: copy.fundFeesBasis,
        confidence: confidenceFor(funds.gap, months),
        actionHref: "/investments",
      }),
    );
  }

  const insurance = insuranceGap(input.policies ?? []);
  if (insurance.yearly >= MIN_SAVING) {
    out.push(
      reviewMatch({
        benefitId: "review:insurance",
        opportunity: "insurance",
        title: copy.insuranceTitle,
        reason: fill(copy.insuranceReason, { amount: shekels(insurance.yearly, locale) }),
        evidence: [fill(copy.evidencePolicies, { names: insurance.names.join(" · ") })],
        estimated: insurance.yearly,
        basis: copy.insuranceBasis,
        confidence: confidenceFor(insurance.yearly, months),
        actionHref: "/insurance",
      }),
    );
  }

  const unique = new Map<string, BenefitMatch>();
  for (const match of out) {
    if (dismissed.has(match.dismissKey)) continue;
    if (!unique.has(match.id)) unique.set(match.id, match);
  }
  return sortBenefitMatches([...unique.values()], input.catalog);
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`${path} must be a non-empty string`);
  return value;
}

function integer(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number`);
  }
  return value;
}

function nonNegativeInteger(value: unknown, path: string): number {
  const n = integer(value, path);
  if (n < 0) throw new Error(`${path} must not be negative`);
  return n;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${path} must be a boolean`);
  return value;
}

function nullableNumber(value: unknown, path: string): number | null {
  if (value == null) return null;
  const n = integer(value, path);
  if (n < 0) throw new Error(`${path} must not be negative`);
  return n;
}

function nullableString(value: unknown, path: string): string | null {
  if (value == null) return null;
  return text(value, path);
}

function https(value: unknown, path: string): string {
  const url = text(value, path);
  if (!url.startsWith("https://")) throw new Error(`${path} must be an HTTPS URL`);
  return url;
}

function isoDate(value: unknown, path: string): string {
  const date = text(value, path);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    throw new Error(`${path} must be a YYYY-MM-DD date`);
  }
  return date;
}

function strings(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${path} must be a non-empty array`);
  }
  return value.map((entry, index) => text(entry, `${path}[${index}]`));
}

/** Validates the shared catalog shape and returns it. Throws on any incomplete offer. */
export function parseBenefitCatalog(raw: unknown): BenefitOffer[] {
  if (!record(raw) || !Array.isArray(raw.offers)) {
    throw new Error("benefits catalog must be an object with an offers array");
  }
  const ids = new Set<string>();
  return raw.offers.map((entry, index) => {
    const path = `offers[${index}]`;
    if (!record(entry)) throw new Error(`${path} must be an object`);
    const id = text(entry.id, `${path}.id`);
    if (ids.has(id)) throw new Error(`${path}.id is duplicated: ${id}`);
    ids.add(id);
    const category = text(entry.category, `${path}.category`);
    if (!(BENEFIT_CATEGORIES as readonly string[]).includes(category)) {
      throw new Error(`${path}.category is not supported`);
    }
    const eligibility = entry.eligibility;
    if (!record(eligibility)) throw new Error(`${path}.eligibility must be an object`);
    const match = entry.match;
    if (!record(match)) throw new Error(`${path}.match must be an object`);
    if (!Array.isArray(match.opportunityTypes) || match.opportunityTypes.length === 0) {
      throw new Error(`${path}.match.opportunityTypes must be a non-empty array`);
    }
    for (const opportunity of match.opportunityTypes) {
      if (!(BENEFIT_OPPORTUNITY_TYPES as readonly unknown[]).includes(opportunity)) {
        throw new Error(`${path}.match.opportunityTypes contains an unsupported type`);
      }
    }
    if (!Array.isArray(match.categories)) {
      throw new Error(`${path}.match.categories must be an array`);
    }
    const translations = entry.translations;
    if (!record(translations)) throw new Error(`${path}.translations must be an object`);
    const disclosure = entry.disclosure;
    if (!record(disclosure)) throw new Error(`${path}.disclosure must be an object`);
    for (const locale of BENEFIT_LOCALES) {
      const translation = translations[locale];
      if (!record(translation)) throw new Error(`${path}.translations.${locale} is missing`);
      text(disclosure[locale], `${path}.disclosure.${locale}`);
      text(translation.title, `${path}.translations.${locale}.title`);
      text(translation.summary, `${path}.translations.${locale}.summary`);
      text(translation.valueLabel, `${path}.translations.${locale}.valueLabel`);
      strings(translation.steps, `${path}.translations.${locale}.steps`);
      text(translation.terms, `${path}.translations.${locale}.terms`);
      text(translation.eligibilityNote, `${path}.translations.${locale}.eligibilityNote`);
    }
    const validFrom = isoDate(entry.validFrom, `${path}.validFrom`);
    const validUntil =
      entry.validUntil == null ? null : isoDate(entry.validUntil, `${path}.validUntil`);
    if (validUntil && validUntil < validFrom) {
      throw new Error(`${path}.validUntil is before validFrom`);
    }
    const lastVerified = isoDate(entry.lastVerified, `${path}.lastVerified`);
    if (lastVerified < validFrom || (validUntil && lastVerified > validUntil)) {
      throw new Error(`${path}.lastVerified is outside the offer dates`);
    }
    const affiliate = entry.affiliate;
    if (typeof affiliate !== "boolean") throw new Error(`${path}.affiliate must be a boolean`);
    return {
      id,
      category: category as BenefitCategory,
      partner: text(entry.partner, `${path}.partner`),
      eligibility: {
        newCustomerOnly: boolean(
          eligibility.newCustomerOnly,
          `${path}.eligibility.newCustomerOnly`,
        ),
        minDeposit: nullableNumber(eligibility.minDeposit, `${path}.eligibility.minDeposit`),
        minMonthlyTransfer: nullableNumber(
          eligibility.minMonthlyTransfer,
          `${path}.eligibility.minMonthlyTransfer`,
        ),
        minActivityDays: nullableNumber(
          eligibility.minActivityDays,
          `${path}.eligibility.minActivityDays`,
        ),
        requiresCode: nullableString(eligibility.requiresCode, `${path}.eligibility.requiresCode`),
        earlyClosurePenalty: boolean(
          eligibility.earlyClosurePenalty,
          `${path}.eligibility.earlyClosurePenalty`,
        ),
      },
      ctaUrl: https(entry.ctaUrl, `${path}.ctaUrl`),
      termsUrl: https(entry.termsUrl, `${path}.termsUrl`),
      sourceUrl: https(entry.sourceUrl, `${path}.sourceUrl`),
      validFrom,
      validUntil,
      lastVerified,
      affiliate,
      compensation: nullableString(entry.compensation, `${path}.compensation`),
      disclosure: {
        he: String(disclosure.he),
        en: String(disclosure.en),
        ru: String(disclosure.ru),
      },
      translations: {
        he: translationOf(translations.he, `${path}.translations.he`),
        en: translationOf(translations.en, `${path}.translations.en`),
        ru: translationOf(translations.ru, `${path}.translations.ru`),
      },
      match: {
        opportunityTypes: match.opportunityTypes as BenefitOpportunityType[],
        categories: match.categories.map((item, i) => text(item, `${path}.match.categories[${i}]`)),
        maxSaving: nonNegativeInteger(match.maxSaving, `${path}.match.maxSaving`),
        estimatedValue: nonNegativeInteger(match.estimatedValue, `${path}.match.estimatedValue`),
      },
      sortValue: nonNegativeInteger(entry.sortValue, `${path}.sortValue`),
    };
  });
}

function translationOf(value: unknown, path: string): BenefitTranslation {
  if (!record(value)) throw new Error(`${path} must be an object`);
  return {
    title: String(value.title),
    summary: String(value.summary),
    valueLabel: String(value.valueLabel),
    steps: Array.isArray(value.steps) ? value.steps.map(String) : [],
    terms: String(value.terms),
    eligibilityNote: String(value.eligibilityNote),
  };
}
