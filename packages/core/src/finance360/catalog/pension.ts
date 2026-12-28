import type { Localized } from "../types";

export type PensionDataPath = "licensed_snapshot" | "user_reported" | "link_only";

export interface PensionWrapper {
  id: string;
  title: Localized;
  dataPath: PensionDataPath;
  liquidity: Localized;
  taxEvent: Localized;
}

export interface PensionTrackFamily {
  id: string;
  title: Localized;
  dataPath: PensionDataPath;
  risk: "low" | "medium" | "high";
}

export const PENSION_WRAPPERS: PensionWrapper[] = [
  {
    id: "comprehensive_pension",
    title: { he: "פנסיה מקיפה", en: "Comprehensive pension" },
    dataPath: "user_reported",
    liquidity: {
      he: "נעולה עד גיל פרישה, למעט מקרים חריגים",
      en: "Locked until retirement age except statutory exceptions",
    },
    taxEvent: {
      he: "פטור במשיכה כקצבה בגיל פרישה",
      en: "Annuity withdrawal at retirement age is taxable as a pension",
    },
  },
  {
    id: "general_pension",
    title: { he: "פנסיה כללית", en: "General pension" },
    dataPath: "user_reported",
    liquidity: { he: "נזילה יותר מפנסיה מקיפה", en: "More liquid than a comprehensive pension" },
    taxEvent: { he: "מס בהתאם למסלול המשיכה", en: "Tax depends on the withdrawal route" },
  },
  {
    id: "managers_insurance",
    title: { he: "ביטוח מנהלים", en: "Managers insurance" },
    dataPath: "user_reported",
    liquidity: { he: "תלוי בפוליסה", en: "Policy dependent" },
    taxEvent: { he: "לפי סוג הפוליסה והוותק", en: "Depends on policy type and vintage" },
  },
  {
    id: "provident_severance",
    title: { he: "קופת גמל לפיצויים", en: "Provident fund for severance" },
    dataPath: "user_reported",
    liquidity: {
      he: "משיכה לפי מסלול פיצויי פיטורים",
      en: "Withdrawal follows the severance route",
    },
    taxEvent: {
      he: "פטור במשיכה כפיצויי פיטורים בתנאים",
      en: "Exempt as severance under conditions",
    },
  },
  {
    id: "provident_compensation",
    title: { he: "קופת גמל לתשלומים", en: "Provident fund for compensation" },
    dataPath: "user_reported",
    liquidity: { he: "נזילה יחסית", en: "Relatively liquid" },
    taxEvent: { he: "חיוב במס בעת המשיכה", en: "Taxable on withdrawal" },
  },
  {
    id: "investment_provident",
    title: { he: "קופת גמל להשקעה", en: "Investment provident" },
    dataPath: "user_reported",
    liquidity: { he: "נזילה, עם תקופת המתנה קצרה", en: "Liquid after a short waiting period" },
    taxEvent: {
      he: "מס רווחי הון או קצבה בהתאם למסלול",
      en: "Capital gains or annuity depending on the route",
    },
  },
  {
    id: "study_fund",
    title: { he: "קרן השתלמות", en: "Study fund" },
    dataPath: "user_reported",
    liquidity: { he: "נזילה אחרי 3 או 6 שנים", en: "Liquid after 3 or 6 years" },
    taxEvent: { he: "הטבות מס בתנאי הוותק", en: "Tax benefits subject to the holding period" },
  },
  {
    id: "savings_policy",
    title: { he: "פוליסת חיסכון", en: "Savings policy" },
    dataPath: "link_only",
    liquidity: { he: "תלוי בתנאי הפוליסה", en: "Policy dependent" },
    taxEvent: { he: "לפי תנאי הפוליסה", en: "According to the policy terms" },
  },
  {
    id: "child_savings",
    title: { he: "חיסכון לכל ילד", en: "Savings for every child" },
    dataPath: "link_only",
    liquidity: {
      he: "נעול עד גיל 18 או 21 לפי המסלול",
      en: "Locked until 18 or 21 depending on the route",
    },
    taxEvent: { he: "פטור ברווחים בתנאים", en: "Gains exempt under conditions" },
  },
];

export const PENSION_TRACK_FAMILIES: PensionTrackFamily[] = [
  {
    id: "general",
    title: { he: "מסלול כללי", en: "General track" },
    dataPath: "user_reported",
    risk: "medium",
  },
  { id: "equity", title: { he: "מניות", en: "Equity" }, dataPath: "user_reported", risk: "high" },
  { id: "sp500", title: { he: "S&P 500", en: "S&P 500" }, dataPath: "user_reported", risk: "high" },
  {
    id: "age_based",
    title: { he: "לפי גיל", en: "Age-based" },
    dataPath: "user_reported",
    risk: "medium",
  },
  { id: "kosher", title: { he: "כשר", en: "Kosher" }, dataPath: "user_reported", risk: "medium" },
  { id: "sharia", title: { he: "שריעה", en: "Sharia" }, dataPath: "user_reported", risk: "medium" },
  {
    id: "government_bonds",
    title: { he: "אגרות חוב ממשלתיות", en: "Government bonds" },
    dataPath: "user_reported",
    risk: "low",
  },
  {
    id: "corporate_bonds",
    title: { he: "אגרות חוב קונצרניות", en: "Corporate bonds" },
    dataPath: "user_reported",
    risk: "medium",
  },
  {
    id: "flexible_index",
    title: { he: "מדד גמיש", en: "Flexible index" },
    dataPath: "user_reported",
    risk: "medium",
  },
  {
    id: "money_market",
    title: { he: "כספית שקלית", en: "Shekel money market" },
    dataPath: "user_reported",
    risk: "low",
  },
  {
    id: "provider_defined",
    title: { he: "מסלול ייחודי לספק", en: "Provider-defined track" },
    dataPath: "link_only",
    risk: "medium",
  },
];

export const PENSION_RETURN_PERIODS = [1, 12, 36, 60] as const;

export interface PensionManifestRow {
  id: string;
  kind: "wrapper" | "track";
  title: Localized;
  dataPath: PensionDataPath;
  /** Present when link-only or user-reported; names the fallback path. */
  fallback: Localized;
}

export const PENSION_MANIFEST: PensionManifestRow[] = [
  ...PENSION_WRAPPERS.map((wrapper) => ({
    id: `wrapper.${wrapper.id}`,
    kind: "wrapper" as const,
    title: wrapper.title,
    dataPath: wrapper.dataPath,
    fallback:
      wrapper.dataPath === "licensed_snapshot"
        ? { he: "תצלום נתונים מורשה עם ייחוס", en: "Licensed snapshot with attribution" }
        : wrapper.dataPath === "user_reported"
          ? { he: "הזנה ידנית מהדוח הפנסיוני", en: "Manual entry from the pension report" }
          : {
              he: "קישור החוצה בלבד עד הסכם נתונים",
              en: "Outbound link only until a data agreement",
            },
  })),
  ...PENSION_TRACK_FAMILIES.map((track) => ({
    id: `track.${track.id}`,
    kind: "track" as const,
    title: track.title,
    dataPath: track.dataPath,
    fallback:
      track.dataPath === "licensed_snapshot"
        ? { he: "תצלום נתונים מורשה עם ייחוס", en: "Licensed snapshot with attribution" }
        : track.dataPath === "user_reported"
          ? { he: "הזנה ידנית או ייבוא דוח", en: "Manual entry or report import" }
          : { he: "קישור החוצה בלבד", en: "Outbound link only" },
  })),
];

export interface PensionManifestProblem {
  id: string;
  problem: string;
}

export function validatePensionManifest(): PensionManifestProblem[] {
  const problems: PensionManifestProblem[] = [];
  const seen = new Set<string>();
  for (const row of PENSION_MANIFEST) {
    if (seen.has(row.id)) problems.push({ id: row.id, problem: "duplicate id" });
    seen.add(row.id);
    if (!row.title.he.trim() || !row.title.en.trim())
      problems.push({ id: row.id, problem: "title needs he and en" });
    if (!["licensed_snapshot", "user_reported", "link_only"].includes(row.dataPath)) {
      problems.push({ id: row.id, problem: "invalid dataPath" });
    }
    if (
      row.dataPath !== "licensed_snapshot" &&
      (!row.fallback.he.trim() || !row.fallback.en.trim())
    ) {
      problems.push({ id: row.id, problem: "non-licensed row needs a fallback in both languages" });
    }
  }
  return problems;
}
