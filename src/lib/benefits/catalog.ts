import type {
  BenefitCategory,
  BenefitOffer,
  BenefitOpportunityType,
  BenefitTranslation,
} from "./types";
import { BENEFIT_CATEGORIES, BENEFIT_LOCALES, BENEFIT_OPPORTUNITY_TYPES } from "./types";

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
    const featured =
      entry.featured === undefined ? false : boolean(entry.featured, `${path}.featured`);
    const referralLink =
      entry.referralLink === undefined
        ? false
        : boolean(entry.referralLink, `${path}.referralLink`);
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
      featured,
      referralLink,
      compensation: nullableString(entry.compensation, `${path}.compensation`),
      disclosure: {
        he: String(disclosure.he),
        en: String(disclosure.en),
        ru: String(disclosure.ru),
        fr: String(disclosure.fr),
      },
      translations: {
        he: translationOf(translations.he, `${path}.translations.he`),
        en: translationOf(translations.en, `${path}.translations.en`),
        ru: translationOf(translations.ru, `${path}.translations.ru`),
        fr: translationOf(translations.fr, `${path}.translations.fr`),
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
