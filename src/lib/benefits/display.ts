import type { BenefitConfidence, BenefitLocale, BenefitMatch, BenefitOffer } from "./types";
import { CONFIDENCE_ORDER, MIN_SAVING } from "./types";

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
  fr: {
    feesTitle: "Frais bancaires",
    feesReason: "La banque a facturé {amount} de frais bancaires au cours des 12 derniers mois.",
    feesBasis: "Sur la base des frais effectivement payés, plafonnés au {cap} maximum de l'offre.",
    feesReviewBasis: "Sur la base des frais effectivement payés au cours des 12 derniers mois.",
    feeSplit: "Répartition : frais de compte {account}, frais de carte {card}.",
    feeSplitAccount: "Répartition : frais de compte {amount}.",
    feeSplitCard: "Répartition : frais de carte {amount}.",
    fxTitle: "Frais de conversion",
    fxReason: "Vous avez payé {amount} de frais de conversion au cours des 12 derniers mois.",
    fxBasis:
      "Sur la base des frais de conversion effectivement payés, plafonnés au {cap} maximum de l'offre.",
    fxReviewBasis:
      "Sur la base des frais de conversion effectivement payés au cours des 12 derniers mois.",
    fxMarkupTitle: "Majoration du taux de change de la carte",
    fxMarkupReason:
      "Vous avez payé {amount} au-dessus du taux du marché pour les frais de carte en devise étrangère.",
    fxMarkupBasis: "Basé sur la majoration réelle, plafonnée au maximum de {cap} de l'offre.",
    fxMarkupReviewBasis: "Basé sur la majoration réelle des frais de carte en devise étrangère.",
    commissionsTitle: "Commissions de négociation",
    commissionsReason:
      "Vous avez payé {amount} en commissions d'achat, de vente ou de négociation au cours des 12 derniers mois.",
    commissionsBasis:
      "Sur la base des commissions de trading effectivement payées, plafonnées au {cap} maximum de l'offre.",
    commissionsReviewBasis:
      "Sur la base des commissions de trading effectivement payées au cours des 12 derniers mois.",
    interestTitle: "Intérêts de découvert",
    interestReason: "Les intérêts de découvert vous coûtent {amount} par an.",
    interestBasis: "Basé sur les frais d’intérêt des 12 derniers mois.",
    fundFeesTitle: "Frais de gestion du fonds",
    fundFeesReason:
      "Les frais de gestion de votre fonds sont de {amount} un an au-dessus de l'indice de référence.",
    fundFeesBasis:
      "Sur la base du solde, des dépôts et des frais que vous avez saisis, par rapport à l'indice de référence publié.",
    insuranceTitle: "Cumul de couvertures d'assurance",
    insuranceReason: "Nous avons trouvé une couverture qui se chevauche et coûte {amount} par an.",
    insuranceBasis:
      "Basé sur la prime mensuelle la plus basse parmi les polices qui se chevauchent.",
    priceTitle: "Les frais récurrents ont augmenté",
    priceReason: "Les frais récurrents coûtent désormais {amount} de plus par an.",
    priceBasis: "Basé sur la différence entre l'ancien et le nouveau prix, multiplié par 12.",
    leakTitle: "Petits frais récurrents",
    leakReason: "Il y a {count} petits frais chez {name}, pour un total de {amount} par an.",
    leakBasis: "Sur la base des frais des 30 derniers jours, échelonnés sur 12 mois.",
    groceryTitle: "Remise au supermarché",
    groceryReason:
      "Les dépenses chez {name} s'élèvent à {amount} par an, et la catégorie correspond aux bons de supermarché.",
    groceryBasis:
      "Basé sur 7 % des dépenses annuelles réelles chez le commerçant, plafonné au {cap} maximum de l'offre.",
    idleTitle: "Argent inactif",
    idleReason:
      "{amount} se trouve dans le compte au-dessus du tampon de sécurité et ne rapporte rien.",
    idleBasis:
      "Basé sur un rendement annuel de 4 % sur le solde excédentaire, le même taux que celui utilisé dans l'aperçu.",
    evidenceCharges: "{count} frais correspondants sur {months} mois.",
    evidenceOffer: "L'offre a été vérifiée le {date}.",
    evidenceMonths: "Basé sur {months} mois de données.",
    evidenceThin: "Il y a moins de trois mois de données, donc la confiance est faible.",
    evidenceFunds: "Fonds avec un écart : {names}.",
    evidencePolicies: "Polices qui se chevauchent : {names}.",
    evidenceItems: "Objets : {names}.",
  },
} as const;

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    values[key] === undefined ? `{${key}}` : String(values[key]),
  );
}

function shortDate(value: string, locale: BenefitLocale): string {
  return new Intl.DateTimeFormat(
    locale === "he" ? "he-IL" : locale === "ru" ? "ru-IL" : locale === "fr" ? "fr-FR" : "en-US",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    },
  ).format(new Date(`${value}T12:00:00Z`));
}

function confidenceFor(amount: number, months: number): BenefitConfidence {
  if (months >= 6 && amount >= 300) return "high";
  if (months >= 3 && amount >= MIN_SAVING) return "medium";
  return "low";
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

export { COPY, confidenceFor, fill, shortDate };
