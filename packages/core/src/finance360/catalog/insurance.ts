import type { Localized } from "../types";

export interface InsuranceTaxonomyItem {
  type: string;
  category: string;
  title: Localized;
  /** Legacy policy kinds that map into this taxonomy row. */
  legacyKinds: string[];
  /** State and employer cover that must be counted before a private policy is called a gap. */
  stateFirst: Localized[];
  needsRule: boolean;
  informational?: boolean;
  reason?: Localized;
  optional?: boolean;
  /** Facts required before the need can be judged. */
  requiredFacts?: string[];
}

export const INSURANCE_TAXONOMY: InsuranceTaxonomyItem[] = [
  // Life and dependants
  {
    type: "term_life",
    category: "life_dependants",
    title: { he: "ביטוח חיים", en: "Term life" },
    legacyKinds: ["life"],
    stateFirst: [
      { he: "קצבת שאירים של ביטוח לאומי", en: "National Insurance survivors pension" },
      { he: "כיסוי חיים בקרן הפנסיה או דרך המעסיק", en: "Pension or employer group life cover" },
    ],
    needsRule: true,
    requiredFacts: ["dependants.kind"],
  },
  {
    type: "mortgage_life",
    category: "life_dependants",
    title: { he: "ביטוח חיים למשכנתא", en: "Mortgage life" },
    legacyKinds: ["mortgage_life"],
    stateFirst: [
      { he: "ניצול יתרת המשכנתא מהעיזבון", en: "Using the estate to settle the mortgage balance" },
    ],
    needsRule: true,
    requiredFacts: ["mortgage.balance"],
  },
  {
    type: "group_life_pension",
    category: "life_dependants",
    title: { he: "ביטוח חיים קבוצתי בפנסיה", en: "Group life through pension" },
    legacyKinds: [],
    stateFirst: [
      {
        he: "כיסוי מובנה בקרן הפנסיה או המנהלת",
        en: "Built into the pension or managers-insurance product",
      },
    ],
    needsRule: true,
  },
  {
    type: "funeral",
    category: "life_dependants",
    title: { he: "ביטוח קבורה", en: "Funeral" },
    legacyKinds: [],
    stateFirst: [{ he: "מענק קבורה מביטוח לאומי", en: "National Insurance funeral grant" }],
    needsRule: true,
  },
  // Health
  {
    type: "statutory_basket",
    category: "health",
    title: { he: "סל הבריאות", en: "Statutory health basket" },
    legacyKinds: [],
    stateFirst: [
      {
        he: "כל תושב זכאי לסל לפי חוק ביטוח בריאות ממלכתי",
        en: "Every resident is entitled to the statutory basket",
      },
    ],
    needsRule: false,
    informational: true,
    reason: {
      he: "כיסוי סטטוטורי, לא פוליסה פרטית; אין לספור אותו כפער.",
      en: "Statutory cover, not a private policy; it is never a gap.",
    },
  },
  {
    type: "hmo_supplemental",
    category: "health",
    title: { he: "ביטוח משלים של קופת החולים", en: "HMO supplemental cover" },
    legacyKinds: ["shaban"],
    stateFirst: [{ he: "ביטוח משלים של קופת החולים", en: "HMO supplemental plan" }],
    needsRule: true,
  },
  {
    type: "private_medical",
    category: "health",
    title: { he: "ביטוח בריאות פרטי", en: "Private medical" },
    legacyKinds: ["health"],
    stateFirst: [
      { he: "סל הבריאות", en: "Statutory health basket" },
      { he: "הביטוח המשלי של קופת החולים", en: "HMO supplemental plan" },
    ],
    needsRule: true,
    optional: true,
  },
  {
    type: "private_surgery",
    category: "health",
    title: { he: "ביטוח ניתוחים פרטיים", en: "Private surgery" },
    legacyKinds: ["shaban"],
    stateFirst: [
      { he: "סל הבריאות", en: "Statutory health basket" },
      { he: "הביטוח המשלי של קופת החולים", en: "HMO supplemental plan" },
    ],
    needsRule: true,
    optional: true,
  },
  {
    type: "dental",
    category: "health",
    title: { he: "ביטוח שיניים", en: "Dental cover" },
    legacyKinds: [],
    stateFirst: [
      { he: "טיפולי שיניים במסגרת סל הבריאות לילדים", en: "Statutory dental care for children" },
    ],
    needsRule: true,
    optional: true,
  },
  {
    type: "critical_illness",
    category: "health",
    title: { he: "ביטוח מחלות קשות", en: "Critical illness" },
    legacyKinds: [],
    stateFirst: [
      { he: "קצבת נכות כללית", en: "General disability pension" },
      { he: "ביטוח נכות בפנסיה", en: "Pension disability cover" },
    ],
    needsRule: true,
    optional: true,
  },
  {
    type: "travel_health",
    category: "health",
    title: { he: "ביטוח בריאות לנסיעות", en: "Travel health" },
    legacyKinds: ["travel"],
    stateFirst: [
      {
        he: "פטור מתביעות במסגרת הסכם בין קופות החולים",
        en: "Limited reciprocal HMO arrangements abroad",
      },
    ],
    needsRule: true,
    optional: true,
  },
  // Income and care
  {
    type: "disability_income",
    category: "income_care",
    title: { he: "ביטוח אובדן כושר עבודה", en: "Disability income" },
    legacyKinds: ["disability"],
    stateFirst: [
      { he: "קצבת נכות כללית", en: "General disability pension" },
      { he: "ביטוח נכות של המעסיק או הפנסיה", en: "Employer or pension disability cover" },
      { he: "דמי פגיעה בביטוח לאומי", en: "Work injury pay" },
    ],
    needsRule: true,
    requiredFacts: ["income.kind"],
  },
  {
    type: "work_injury_insurance",
    category: "income_care",
    title: { he: "ביטוח נפגעי עבודה", en: "Work injury cover" },
    legacyKinds: [],
    stateFirst: [
      { he: "ביטוח נפגעי עבודה של ביטוח לאומי", en: "National Insurance work injury branch" },
    ],
    needsRule: false,
    informational: true,
    reason: {
      he: "כיסוי סטטוטורי שמופעל אוטומטית לעובדים; פוליסה פרטית רק משלימה.",
      en: "Statutory cover applies automatically to employees; private cover is only supplementary.",
    },
  },
  {
    type: "personal_accident",
    category: "income_care",
    title: { he: "ביטוח תאונות אישיות", en: "Personal accident" },
    legacyKinds: [],
    stateFirst: [{ he: "קצבת נכות מביטוח לאומי", en: "National Insurance disability benefits" }],
    needsRule: true,
    optional: true,
  },
  {
    type: "long_term_care",
    category: "income_care",
    title: { he: "ביטוח סיעודי", en: "Long-term care" },
    legacyKinds: ["long_term_care"],
    stateFirst: [
      { he: "גמלת סיעוד מביטוח לאומי", en: "National Insurance long-term care allowance" },
      { he: "כיסוי סיעודי בקרן הפנסיה", en: "Long-term care component in the pension" },
    ],
    needsRule: true,
    requiredFacts: ["age"],
  },
  // Property
  {
    type: "home_structure",
    category: "property",
    title: { he: "ביטוח מבנה", en: "Home structure" },
    legacyKinds: ["home"],
    stateFirst: [
      {
        he: "פיצוי ממס רכוש במקרי מלחמה ואסון",
        en: "Property tax compensation in war and disaster cases",
      },
    ],
    needsRule: true,
    requiredFacts: ["housing.kind"],
  },
  {
    type: "contents",
    category: "property",
    title: { he: "ביטוח תכולה", en: "Contents" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "mortgage_property",
    category: "property",
    title: { he: "ביטוח מבנה למשכנתא", en: "Mortgage property cover" },
    legacyKinds: [],
    stateFirst: [{ he: "דרישת הבנק למשכנתא", en: "Lender requirement for the mortgage" }],
    needsRule: false,
    informational: true,
    reason: {
      he: "נדרש על ידי הבנק וחופף לביטוח המבנה; יש לבדוק כפילות.",
      en: "Required by the lender and overlaps with home structure; check for duplication.",
    },
  },
  {
    type: "landlord",
    category: "property",
    title: { he: "ביטוח למשכיר", en: "Landlord cover" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    requiredFacts: ["housing.kind"],
  },
  {
    type: "business_property",
    category: "property",
    title: { he: "ביטוח רכוש עסקי", en: "Business property" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  // Motor and liability
  {
    type: "compulsory_car",
    category: "motor_liability",
    title: { he: "ביטוח חובה לרכב", en: "Compulsory car cover" },
    legacyKinds: [],
    stateFirst: [
      {
        he: "ביטוח חובה הוא תנאי חוקי לנהיגה",
        en: "Compulsory cover is a legal condition for driving",
      },
    ],
    needsRule: true,
  },
  {
    type: "comprehensive_car",
    category: "motor_liability",
    title: { he: "ביטוח מקיף לרכב", en: "Comprehensive car cover" },
    legacyKinds: ["car"],
    stateFirst: [
      {
        he: "ביטוח חובה מכסה נזקי גוף לצד שלישי בלבד",
        en: "Compulsory cover covers third-party bodily injury only",
      },
    ],
    needsRule: true,
  },
  {
    type: "third_party_liability",
    category: "motor_liability",
    title: { he: "ביטוח אחריות כלפי צד שלישי", en: "Third-party liability" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "employer_liability",
    category: "motor_liability",
    title: { he: "ביטוח אחריות מעביד", en: "Employer liability" },
    legacyKinds: [],
    stateFirst: [{ he: "ביטוח נפגעי עבודה", en: "Work injury statutory cover" }],
    needsRule: true,
  },
  {
    type: "professional_liability",
    category: "motor_liability",
    title: { he: "ביטוח אחריות מקצועית", en: "Professional liability" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "cyber",
    category: "motor_liability",
    title: { he: "ביטוח סייבר", en: "Cyber cover" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: false,
    optional: true,
    informational: true,
    reason: {
      he: "צורך עסקי משתנה; מוצג כמידע בלבד.",
      en: "A variable business need; shown as information only.",
    },
  },
  // Speciality
  {
    type: "travel",
    category: "speciality",
    title: { he: "ביטוח נסיעות", en: "Travel" },
    legacyKinds: ["travel"],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "business_interruption",
    category: "speciality",
    title: { he: "ביטוח אובדן רווחים", en: "Business interruption" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "pet",
    category: "speciality",
    title: { he: "ביטוח חיות מחמד", en: "Pet" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "legal_expenses",
    category: "speciality",
    title: { he: "ביטוח הוצאות משפטיות", en: "Legal expenses" },
    legacyKinds: [],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
  {
    type: "fertility",
    category: "speciality",
    title: { he: "ביטוח פוריות", en: "Fertility cover" },
    legacyKinds: [],
    stateFirst: [
      {
        he: "סל הבריאות לטיפולי פוריות",
        en: "Statutory fertility treatments in the health basket",
      },
    ],
    needsRule: false,
    informational: true,
    reason: {
      he: "כיסוי מיוחד ונדיר; מוצג כמידע עם קישור רשמי.",
      en: "A specialised, uncommon cover; shown as information with an official link.",
    },
  },
  {
    type: "custom",
    category: "speciality",
    title: { he: "כיסוי אחר", en: "Custom cover" },
    legacyKinds: ["other"],
    stateFirst: [],
    needsRule: true,
    optional: true,
  },
];

export const INSURANCE_BY_TYPE: ReadonlyMap<string, InsuranceTaxonomyItem> = new Map(
  INSURANCE_TAXONOMY.map((item) => [item.type, item]),
);

export function taxonomyTypeForPolicy(policy: { type?: string; kind?: string }): string {
  if (policy.type && INSURANCE_BY_TYPE.has(policy.type)) return policy.type;
  const kind = policy.kind ?? "";
  const byLegacy = INSURANCE_TAXONOMY.find((item) => item.legacyKinds.includes(kind));
  if (byLegacy) return byLegacy.type;
  if (INSURANCE_BY_TYPE.has(kind)) return kind;
  return "custom";
}

export interface InsuranceManifestProblem {
  type: string;
  problem: string;
}

export function validateInsuranceManifest(): InsuranceManifestProblem[] {
  const problems: InsuranceManifestProblem[] = [];
  const seen = new Set<string>();
  for (const item of INSURANCE_TAXONOMY) {
    if (seen.has(item.type)) problems.push({ type: item.type, problem: "duplicate type" });
    seen.add(item.type);
    if (!item.title.he.trim() || !item.title.en.trim())
      problems.push({ type: item.type, problem: "title needs he and en" });
    if (!item.category) problems.push({ type: item.type, problem: "category is required" });
    if (item.stateFirst.length === 0 && !item.informational) {
      // A row with no state-first offset is allowed only when no state or employer cover exists.
      // It still needs an explicit note that state cover does not apply, recorded in stateFirst as
      // a statement; enforce that it is not silently empty for the health/income categories.
      if (item.category === "health" || item.category === "income_care") {
        problems.push({
          type: item.type,
          problem: "health/income row must list state-first cover or be informational",
        });
      }
    }
    if (!item.needsRule && !item.informational)
      problems.push({ type: item.type, problem: "row is neither a rule nor informational" });
    if (item.informational && !item.reason)
      problems.push({ type: item.type, problem: "informational row needs a reason" });
    if (item.informational && item.needsRule)
      problems.push({ type: item.type, problem: "informational row cannot also claim needsRule" });
    if (item.needsRule && item.reason && !item.informational) {
      problems.push({ type: item.type, problem: "reason is only for informational rows" });
    }
  }
  return problems;
}
