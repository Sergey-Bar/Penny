import { deriveDimensions, factsMapOf } from "./facts";
import type {
  FactValue,
  HouseholdEventType,
  Localized,
  MemberDimensions,
  MemberProfile,
  Playbook,
  PlaybookChecklistItem,
} from "./types";

function l(he: string, en: string): Localized {
  return { he, en };
}

function item(
  id: string,
  he: string,
  en: string,
  deepLink?: string,
  officialLink?: string,
): PlaybookChecklistItem {
  return { id, text: l(he, en), deepLink, officialLink };
}

export interface PlaybookContext {
  memberId?: string;
  dimensions: MemberDimensions;
  facts: Record<string, FactValue>;
  events: HouseholdEventType[];
}

interface PlaybookDefinition extends Omit<Playbook, "reasons"> {
  trigger: (ctx: PlaybookContext) => string | null;
}

const BTL_RIGHTS = "https://www.btl.gov.il/benefits/Pages/default.aspx";

function hasFact(ctx: PlaybookContext, key: string): boolean {
  const value = ctx.facts[key];
  return (
    value !== undefined &&
    value !== null &&
    value !== "" &&
    !(Array.isArray(value) && value.length === 0)
  );
}

function incomeValue(ctx: PlaybookContext): number | null {
  const value = ctx.facts["income.monthly"];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const DEFINITIONS: PlaybookDefinition[] = [
  {
    id: "two_household_divorce",
    title: l("שני בתים אחרי פרידה או גירושין", "Two households after separation or divorce"),
    summary: l(
      "צעדים מסודרים לניהול תקציב, ילדים ומסמכים בשני בתים.",
      "Orderly steps for budgets, children and documents across two households.",
    ),
    gentle: true,
    trigger: (ctx) =>
      ctx.events.includes("divorce") ||
      ctx.events.includes("separation") ||
      ctx.dimensions.transition === "divorced" ||
      ctx.dimensions.transition === "separated" ||
      ctx.dimensions.household === "single_parent" ||
      ctx.dimensions.dependants === "shared_custody"
        ? "household transition or shared custody"
        : null,
    checklist: [
      item(
        "safety",
        "ודאו גישה לחשבון בנק, למסמכים ולמקום מגורים.",
        "Confirm access to a bank account, documents and housing.",
        "/household",
        BTL_RIGHTS,
      ),
      item(
        "cash",
        "חשבו תקציב נפרד לכל בית והפרדו הוצאות משותפות.",
        "Build a separate budget per household and separate shared costs.",
        "/calculators/two-households",
      ),
      item(
        "children",
        "רכזו ילדים, מגורים וזמני שהות; אין לקבוע מזונות באפליקציה.",
        "Collect children, residence and parenting time; Penny does not determine child support.",
        "/household",
      ),
      item(
        "documents",
        "אספו הסכם, צו בית משפט, אישורי הכנסה ודוח פנסיה.",
        "Gather the agreement, court order, income confirmations and pension report.",
        "/vault",
      ),
      item(
        "pension",
        "בדקו חלוקת חיסכון פנסיוני לפי צו או הסכם.",
        "Check pension division under a court order or agreement.",
        "/life",
      ),
    ],
    rightsIds: [
      "btl.alimony",
      "btl.child_allowance",
      "housing.rent_assistance",
      "tax.credit_points_refund",
    ],
    protectionChecks: ["term_life", "disability_income", "home_structure"],
    pensionActions: ["pension_division"],
    documents: [
      l("הסכם גירושין או פרידה", "Divorce or separation agreement"),
      l("צו מזונות", "Child support order"),
      l("דוח פנסיה", "Pension report"),
    ],
    calculators: ["two-households", "rights"],
  },
  {
    id: "pension_division",
    title: l("חלוקת חיסכון פנסיוני", "Pension division"),
    summary: l(
      "מה לאסוף ואיך לבדוק איזון חיסכון פנסיוני בעת פרידה או פטירה.",
      "What to collect and how to review pension balancing on separation or death.",
    ),
    gentle: true,
    trigger: (ctx) => (ctx.events.includes("pension_division") ? "pension division event" : null),
    checklist: [
      item(
        "documents",
        "אספו דוחות פנסיה עדכניים מכל הקופות והפוליסות.",
        "Collect current pension reports from every fund and policy.",
        "/pension",
      ),
      item(
        "rights",
        "בדקו אם קיים צו חלוקה או הסכם.",
        "Check whether a division order or agreement exists.",
        "/life",
      ),
      item(
        "tax",
        "בדקו השלכות מס וותק מול יועץ מס.",
        "Review tax and seniority effects with a tax adviser.",
        "/tax",
      ),
    ],
    rightsIds: ["btl.survivors", "bereavement.widow_rights", "tax.pension_benefits"],
    protectionChecks: ["term_life", "long_term_care"],
    pensionActions: ["pension_division", "pension_fee_review"],
    documents: [l("דוח חלוקה פנסיונית", "Pension division report")],
    calculators: ["pension-fees"],
  },
  {
    id: "child_support",
    title: l("תמיכה בילדים בשני בתים", "Child support across two households"),
    summary: l(
      "מעקב אחר הוצאות ילדים, מזונות וזכויות במקום לקבוע סכום.",
      "Track child costs, support payments and rights instead of setting an amount.",
    ),
    gentle: true,
    trigger: (ctx) =>
      ctx.dimensions.household === "single_parent" ||
      ctx.dimensions.dependants === "shared_custody" ||
      (ctx.dimensions.dependants === "children" && ctx.dimensions.transition !== "together")
        ? "children across households"
        : null,
    checklist: [
      item(
        "cash",
        "רשמו הוצאות ילדים חודשיות ותשלומים שהתקבלו.",
        "Record monthly child costs and payments received.",
        "/household",
      ),
      item(
        "documents",
        "שמרו הסכמים, צווים וקבלות.",
        "Keep agreements, orders and receipts.",
        "/vault",
      ),
      item(
        "rights",
        "בדקו קצבת ילדים, חיסכון לכל ילד וסיוע בחינוך.",
        "Check child allowance, savings for every child and education support.",
        "/rights",
        BTL_RIGHTS,
      ),
    ],
    rightsIds: ["btl.child_allowance", "btl.child_savings", "btl.alimony", "education.childcare"],
    protectionChecks: ["term_life", "disability_income"],
    pensionActions: ["beneficiary_review"],
    documents: [
      l("הסכם מזונות", "Child support agreement"),
      l("תעודות לידה", "Birth certificates"),
    ],
    calculators: ["two-households", "rights"],
  },
  {
    id: "reservist_pay",
    title: l("תגמולי מילואים והשלמת פערים", "Reserve pay and closing the gap"),
    summary: l(
      "לבדוק ימי מילואים, תגמולי ביטוח לאומי והשלמת מעסיק.",
      "Check reserve days, National Insurance pay and employer top-up.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.service === "reservist" ||
      ctx.events.includes("reservist_call_up") ||
      hasFact(ctx, "reserve.days") ||
      hasFact(ctx, "reserve.active")
        ? "reserve service"
        : null,
    checklist: [
      item(
        "documents",
        "אספו אישורי מילואים ותלושי שכר.",
        "Gather reserve confirmations and payslips.",
        "/vault",
      ),
      item(
        "cash",
        "השוו תגמול ליום עבודה והכנסה קודמת.",
        "Compare pay per reserve day with the previous wage.",
        "/calculators/reserve-pay",
      ),
      item(
        "rights",
        "בדקו זכאות בתגמולי מילואים והגנת תעסוקה.",
        "Check reserve pay and employment protection.",
        "/rights",
        BTL_RIGHTS,
      ),
    ],
    rightsIds: ["btl.reserve_pay", "btl.reserve_employment_protection"],
    protectionChecks: ["disability_income", "personal_accident"],
    pensionActions: ["check_pension_contributions"],
    documents: [l("אישור מילואים", "Reserve confirmation")],
    calculators: ["reserve-pay", "rights"],
  },
  {
    id: "pensioner_income_calendar",
    title: l("לוח הכנסות לגיל פרישה", "Pensioner income calendar"),
    summary: l(
      "מיפוי קצבאות, פנסיות והכנסות נוספות לאורך השנה.",
      "Map pensions, allowances and other income across the year.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.stage === "pensioner" ||
      ctx.dimensions.stage === "pre_retirement" ||
      ctx.dimensions.stage === "late_life" ||
      ctx.dimensions.income === "pension" ||
      (typeof ctx.facts["age"] === "number" && ctx.facts["age"] >= 60)
        ? "pension or pre-retirement stage"
        : null,
    checklist: [
      item(
        "cash",
        "רשמו כל קצבה, פנסיה והכנסה חודשית.",
        "Record every allowance, pension and monthly income.",
        "/calculators/pensioner-calendar",
      ),
      item(
        "rights",
        "בדקו קצבת זקנה, תוספת ותק והנחות.",
        "Check the old-age pension, seniority addition and discounts.",
        "/rights",
        BTL_RIGHTS,
      ),
      item(
        "protection",
        "בדקו כיסוי סיעודי ובריאותי מול הצרכים.",
        "Check long-term care and health cover against needs.",
        "/insurance",
      ),
      item(
        "tax",
        "בדקו ניכוי מס במקור והחזר אפשרי.",
        "Review withholding and a possible refund.",
        "/tax",
      ),
    ],
    rightsIds: [
      "btl.old_age_pension",
      "btl.seniority_addition",
      "housing.arnona_discount",
      "tax.credit_points_refund",
    ],
    protectionChecks: ["long_term_care", "private_medical", "funeral"],
    pensionActions: ["pension_withdrawal_review"],
    documents: [l("דוח פנסיה", "Pension report"), l("אישור קצבה", "Pension confirmation")],
    calculators: ["pensioner-calendar", "pension-fees"],
  },
  {
    id: "caregiver_documents",
    title: l("מסמכים למטפל ולמטופל", "Caregiver and care documents"),
    summary: l(
      "ריכוז אישורים רפואיים, תביעות ותשלומים עבור מי שמטפל.",
      "Collect medical confirmations, claims and payments for a caregiver.",
    ),
    gentle: true,
    trigger: (ctx) =>
      ctx.dimensions.health === "caregiver" ||
      ctx.dimensions.health === "long_term_care_need" ||
      ctx.dimensions.health === "disability" ||
      ctx.events.includes("caregiving")
        ? "caregiving or care need"
        : null,
    checklist: [
      item(
        "safety",
        "ודאו טיפול דחוף ותרופות לפני כל דבר אחר.",
        "Confirm urgent care and medication before anything else.",
        "/household",
      ),
      item(
        "documents",
        "אספו אישור רפואי, תביעות סיעוד והוצאות.",
        "Gather medical confirmation, long-term care claims and expenses.",
        "/vault",
      ),
      item(
        "cash",
        "חשבו עלות טיפול חודשית מול קצבאות.",
        "Compare monthly care costs with allowances.",
        "/calculators/care-cost",
      ),
      item(
        "rights",
        "בדקו גמלת סיעוד, שירותים מיוחדים וזכויות מטפל.",
        "Check long-term care allowance, special services and caregiver rights.",
        "/rights",
        BTL_RIGHTS,
      ),
    ],
    rightsIds: [
      "btl.disability_services",
      "btl.general_disability",
      "btl.vocational_rehabilitation",
      "disability.housing",
    ],
    protectionChecks: ["long_term_care", "disability_income", "private_medical"],
    pensionActions: ["check_pension_contributions"],
    documents: [
      l("אישור רפואי", "Medical confirmation"),
      l("אישור סיעודי", "Long-term care assessment"),
    ],
    calculators: ["care-cost", "rights"],
  },
  {
    id: "new_parent",
    title: l("הורה טרי", "New parent"),
    summary: l(
      "מענק לידה, דמי לידה, קצבת ילדים וחיסכון לילד.",
      "Birth grant, maternity pay, child allowance and child savings.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.events.includes("birth") ||
      ctx.events.includes("new_parent") ||
      hasFact(ctx, "birth.recent") ||
      (ctx.dimensions.dependants === "children" &&
        (typeof ctx.facts["children.count"] === "number"
          ? ctx.facts["children.count"] <= 2
          : false))
        ? "birth or new child"
        : null,
    checklist: [
      item(
        "rights",
        "בדקו מענק לידה ודמי לידה.",
        "Check the birth grant and maternity pay.",
        "/rights",
        BTL_RIGHTS,
      ),
      item(
        "cash",
        "ודאו שקצבת הילדים נכנסת לחשבון.",
        "Confirm the child allowance is arriving.",
        "/household",
      ),
      item(
        "pension",
        "בחרו קופת חיסכון לכל ילד ומסלול.",
        "Choose the savings-for-every-child fund and track.",
        "/pension",
      ),
      item(
        "protection",
        "עדכנו ביטוח חיים ומוטבים.",
        "Update life cover and beneficiaries.",
        "/insurance",
      ),
    ],
    rightsIds: ["btl.birth_grant", "btl.maternity_pay", "btl.child_allowance", "btl.child_savings"],
    protectionChecks: ["term_life", "disability_income", "private_medical"],
    pensionActions: ["child_savings"],
    documents: [l("תעודת לידה", "Birth certificate")],
    calculators: ["rights", "insurance"],
  },
  {
    id: "job_loss",
    title: l("אובדן עבודה", "Job loss"),
    summary: l(
      "קודם בטיחות ותזרים, אחר כך זכויות והכנסה חדשה.",
      "Safety and cash flow first, then rights and new income.",
    ),
    gentle: true,
    trigger: (ctx) =>
      ctx.events.includes("job_loss") ||
      ctx.dimensions.income === "none" ||
      hasFact(ctx, "employment.unemployed")
        ? "job loss or no income"
        : null,
    checklist: [
      item(
        "safety",
        "ודאו כיסוי חודשי למזון, דיור ותרופות.",
        "Confirm monthly cover for food, housing and medication.",
        "/household",
      ),
      item(
        "cash",
        "בדקו יתרת חיסכון וקיצצו הוצאות שאינן הכרחיות.",
        "Check savings and pause non-essential costs.",
        "/calculators/emergency",
      ),
      item(
        "rights",
        "בדקו דמי אבטלה והבטחת הכנסה.",
        "Check unemployment pay and income support.",
        "/rights",
        BTL_RIGHTS,
      ),
      item(
        "documents",
        "אספו טופס 126, תלושי שכר ואישורי מעסיק.",
        "Gather Form 126, payslips and employer confirmations.",
        "/vault",
      ),
    ],
    rightsIds: ["btl.unemployment", "btl.income_support", "btl.vocational_rehabilitation"],
    protectionChecks: ["disability_income", "home_structure"],
    pensionActions: ["check_pension_contributions"],
    documents: [l("טופס 126", "Form 126"), l("מכתב סיום עבודה", "Termination letter")],
    calculators: ["emergency", "rights"],
  },
  {
    id: "bereavement",
    title: l("שכול ואובדן", "Bereavement"),
    summary: l(
      "צעדים עדינים: בטיחות, מסמכים ואז זכויות שאירים.",
      "Gentle steps: safety, documents, then survivors rights.",
    ),
    gentle: true,
    trigger: (ctx) =>
      ctx.events.includes("bereavement") ||
      ctx.dimensions.transition === "widowed" ||
      hasFact(ctx, "bereavement.date") ||
      hasFact(ctx, "widow.status")
        ? "bereavement or widowhood"
        : null,
    checklist: [
      item(
        "safety",
        "בקשו עזרה ממשפחה או גורם מקצועי; אין צורך להחליט הכול היום.",
        "Ask family or a professional for help; not everything must be decided today.",
        "/household",
      ),
      item(
        "documents",
        "אספו תעודת פטירה, צו ירושה ואישורי ביטוח.",
        "Gather the death certificate, inheritance order and insurance documents.",
        "/vault",
      ),
      item(
        "cash",
        "בדקו חשבונות, פנסיות והתחייבויות פתוחות.",
        "Review accounts, pensions and open obligations.",
        "/pension",
      ),
      item(
        "rights",
        "בדקו קצבת שאירים, מענק קבורה וזכויות אלמנות.",
        "Check survivors pension, funeral grant and widowhood rights.",
        "/rights",
        BTL_RIGHTS,
      ),
    ],
    rightsIds: [
      "btl.survivors",
      "btl.death_grant",
      "btl.funeral_grant",
      "bereavement.widow_rights",
    ],
    protectionChecks: ["term_life", "mortgage_life", "funeral"],
    pensionActions: ["beneficiary_review", "pension_division"],
    documents: [l("תעודת פטירה", "Death certificate"), l("צו ירושה", "Inheritance order")],
    calculators: ["rights"],
  },
  {
    id: "new_immigrant",
    title: l("עולה חדש או תושב חוזר", "New immigrant or returning resident"),
    summary: l(
      "סל קליטה, מס, דיור ושירותים בשנה הראשונה.",
      "Absorption basket, tax, housing and services in the first year.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.status === "new_immigrant" ||
      ctx.dimensions.status === "returning_resident" ||
      ctx.events.includes("aliyah") ||
      ctx.events.includes("returning_resident") ||
      hasFact(ctx, "aliyah.date")
        ? "aliyah or returning resident status"
        : null,
    checklist: [
      item(
        "rights",
        "בדקו סל קליטה והטבות עולה.",
        "Check the absorption basket and aliyah benefits.",
        "/rights",
      ),
      item(
        "tax",
        "בדקו נקודות זיכוי והטבות מס לשנה הראשונה.",
        "Check credit points and first-year tax benefits.",
        "/tax",
      ),
      item(
        "housing",
        "בדקו סיוע בשכר דירה ומשכנתא לעולים.",
        "Check rent assistance and immigrant mortgage support.",
        "/housing",
      ),
      item(
        "documents",
        "שמרו תעודת עולה ואישורי מגורים.",
        "Keep the immigrant certificate and residency confirmations.",
        "/vault",
      ),
    ],
    rightsIds: [
      "aliyah.absorption",
      "tax.credit_points_refund",
      "housing.rent_assistance",
      "btl.income_support",
    ],
    protectionChecks: ["private_medical", "term_life", "home_structure"],
    pensionActions: ["check_pension_contributions"],
    documents: [l("תעודת עולה", "Immigrant certificate")],
    calculators: ["rights", "net"],
  },
  {
    id: "self_employed",
    title: l("עצמאי", "Self-employed"),
    summary: l(
      "הפרשות פנסיה, נקודות זיכוי, ביטוח והכנסה משתנה.",
      "Pension contributions, credit points, cover and variable income.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ["self_employed", "mixed"].includes(ctx.dimensions.income)
        ? "self-employed or mixed income"
        : null,
    checklist: [
      item(
        "pension",
        "בדקו שההפרשות לפנסיה ולהשתלמות מתבצעות.",
        "Confirm pension and study-fund deposits are made.",
        "/pension",
      ),
      item(
        "rights",
        "בדקו נקודות זיכוי והטבות לפנסיה.",
        "Check credit points and pension tax benefits.",
        "/rights",
      ),
      item(
        "protection",
        "בדקו אובדן כושר עבודה ואחריות מקצועית.",
        "Check disability income and professional liability.",
        "/insurance",
      ),
      item(
        "cash",
        "בנו כרית ביטחון להכנסה משתנה.",
        "Build a buffer for variable income.",
        "/calculators/emergency",
      ),
    ],
    rightsIds: ["tax.credit_points_refund", "tax.pension_benefits", "housing.arnona_discount"],
    protectionChecks: [
      "disability_income",
      "professional_liability",
      "employer_liability",
      "long_term_care",
    ],
    pensionActions: ["check_pension_contributions", "pension_fee_review"],
    documents: [
      l("דוח שנתי", "Annual report"),
      l("אישור הפרשות פנסיה", "Pension contribution confirmation"),
    ],
    calculators: ["net", "rights", "emergency"],
  },
  {
    id: "salaried",
    title: l("שכיר", "Salaried worker"),
    summary: l(
      "תלוש, פנסיה, קרן השתלמות והטבות מס.",
      "Payslip, pension, study fund and tax benefits.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ["salaried", "multiple_employers"].includes(ctx.dimensions.income) ? "salaried income" : null,
    checklist: [
      item(
        "pension",
        "בדקו אחוזי הפרשה ודמי ניהול.",
        "Check deposit percentages and management fees.",
        "/pension",
      ),
      item(
        "rights",
        "בדקו נקודות זיכוי והטבות פנסיה.",
        "Check credit points and pension benefits.",
        "/rights",
      ),
      item("tax", "אמתו תלושי שכר וניכוי מס.", "Review payslips and tax withholding.", "/payslip"),
      item(
        "protection",
        "בדקו אובדן כושר עבודה דרך המעסיק והפנסיה.",
        "Check disability cover through the employer and pension.",
        "/insurance",
      ),
    ],
    rightsIds: [
      "tax.credit_points_refund",
      "tax.pension_benefits",
      "btl.maternity_pay",
      "btl.unemployment",
    ],
    protectionChecks: ["disability_income", "term_life", "hmo_supplemental"],
    pensionActions: ["pension_fee_review", "check_pension_contributions"],
    documents: [l("תלוש שכר", "Payslip"), l("טופס 106", "Form 106")],
    calculators: ["net", "pension-fees"],
  },
  {
    id: "student",
    title: l("סטודנט", "Student"),
    summary: l(
      "מענקי לימודים, מס הכנסה, דיור ותעסוקה ראשונה.",
      "Study grants, income tax, housing and first jobs.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.stage === "student" || hasFact(ctx, "student.enrolled")
        ? "student stage"
        : null,
    checklist: [
      item(
        "rights",
        "בדקו מענק לימודים והטבות סטודנט.",
        "Check study grants and student benefits.",
        "/rights",
      ),
      item(
        "housing",
        "בדקו סיוע בשכר דירה או מגורים.",
        "Check rent assistance or housing.",
        "/housing",
      ),
      item("tax", "בדקו נקודות זיכוי והחזר מס.", "Check credit points and a tax refund.", "/tax"),
    ],
    rightsIds: ["btl.study_grant", "housing.rent_assistance", "tax.credit_points_refund"],
    protectionChecks: ["hmo_supplemental", "travel_health"],
    pensionActions: ["check_pension_contributions"],
    documents: [l("אישור לימודים", "Study confirmation")],
    calculators: ["rights", "net"],
  },
  {
    id: "soldier",
    title: l("חייל בשירות", "Soldier"),
    summary: l("שכר, שחרור והטבות לחיילים.", "Pay, discharge and benefits for soldiers."),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.stage === "soldier" || ctx.events.includes("army_release")
        ? "soldier stage or discharge"
        : null,
    checklist: [
      item(
        "rights",
        "בדקו מענק שחרור והטבות.",
        "Check the discharge grant and benefits.",
        "/rights",
      ),
      item(
        "cash",
        "בנו תקציב לשכר השירות והשחרור.",
        "Budget around service and discharge pay.",
        "/calculators/budget",
      ),
      item(
        "pension",
        "בדקו פתיחת חיסכון או קרן השתלמות.",
        "Check opening savings or a study fund.",
        "/pension",
      ),
    ],
    rightsIds: ["btl.discharged_soldier_grant", "btl.reserve_pay", "btl.study_grant"],
    protectionChecks: ["personal_accident", "private_medical"],
    pensionActions: ["check_pension_contributions"],
    documents: [l("תעודת שחרור", "Discharge certificate")],
    calculators: ["rights", "budget"],
  },
  {
    id: "disabled",
    title: l("מוגבלות ונכות", "Disability"),
    summary: l(
      "קצבאות, שירותים, ניידות והטבות מס.",
      "Allowances, services, mobility and tax benefits.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.health === "disability" ||
      ctx.events.includes("disability") ||
      hasFact(ctx, "disability.level")
        ? "recognised disability"
        : null,
    checklist: [
      item(
        "rights",
        "בדקו נכות כללית, שירותים מיוחדים וניידות.",
        "Check general disability, special services and mobility.",
        "/rights",
        BTL_RIGHTS,
      ),
      item("tax", "בדקו נקודות זיכוי והטבות מס.", "Check credit points and tax benefits.", "/tax"),
      item(
        "protection",
        "בדקו ביטוח נכות פרטי לצד הכיסוי הציבורי.",
        "Check private disability cover alongside public cover.",
        "/insurance",
      ),
      item(
        "housing",
        "בדקו סיוע בדיור והתאמות.",
        "Check housing support and adaptations.",
        "/housing",
      ),
    ],
    rightsIds: [
      "btl.general_disability",
      "btl.disability_services",
      "btl.mobility_allowance",
      "disability.vehicle",
      "tax.credit_points_refund",
    ],
    protectionChecks: ["disability_income", "long_term_care", "private_medical"],
    pensionActions: ["pension_withdrawal_review"],
    documents: [l("ועדה רפואית", "Medical committee record")],
    calculators: ["rights", "insurance"],
  },
  {
    id: "low_income",
    title: l("תקציב והכנסה נמוכה", "Low income"),
    summary: l(
      "זכויות, סיוע בדיור ותזרים מאוזן.",
      "Rights, housing support and a balanced cash flow.",
    ),
    gentle: true,
    trigger: (ctx) => {
      const income = incomeValue(ctx);
      if (ctx.dimensions.income === "allowance" || ctx.dimensions.income === "none")
        return "allowance or no income";
      if (income !== null && income <= 6_500) return "low monthly income";
      return null;
    },
    checklist: [
      item(
        "cash",
        "רשמו הכנסות והוצאות הכרחיות בלבד.",
        "List income and essential expenses only.",
        "/calculators/budget",
      ),
      item(
        "rights",
        "בדקו הבטחת הכנסה, מענק עבודה והנחות.",
        "Check income support, work grant and discounts.",
        "/rights",
        BTL_RIGHTS,
      ),
      item(
        "housing",
        "בדקו סיוע בשכר דירה וארנונה.",
        "Check rent assistance and arnona discount.",
        "/housing",
      ),
    ],
    rightsIds: [
      "btl.income_support",
      "btl.child_allowance",
      "housing.arnona_discount",
      "housing.rent_assistance",
      "btl.unemployment",
    ],
    protectionChecks: ["term_life", "disability_income", "home_structure"],
    pensionActions: ["check_pension_contributions"],
    documents: [l("אישור הכנסה", "Income confirmation")],
    calculators: ["rights", "emergency"],
  },
  {
    id: "single",
    title: l("משק בית יחיד", "Single household"),
    summary: l(
      "תקציב, חיסכון, הגנה וזכויות בסיס.",
      "Budget, savings, protection and baseline rights.",
    ),
    gentle: false,
    trigger: (ctx) => (ctx.dimensions.household === "single" ? "single household" : null),
    checklist: [
      item(
        "cash",
        "הפרידו הוצאות קבועות מכרית ביטחון.",
        "Separate fixed costs from the emergency buffer.",
        "/calculators/emergency",
      ),
      item(
        "rights",
        "בדקו נקודות זיכוי, הנחות וארנונה.",
        "Check credit points, discounts and arnona.",
        "/rights",
      ),
      item(
        "protection",
        "בדקו אובדן כושר עבודה וארוך טווח.",
        "Check disability income and long-term cover.",
        "/insurance",
      ),
    ],
    rightsIds: ["tax.credit_points_refund", "housing.arnona_discount", "housing.rent_assistance"],
    protectionChecks: ["disability_income", "long_term_care", "private_medical"],
    pensionActions: ["pension_fee_review"],
    documents: [l("תלוש שכר", "Payslip")],
    calculators: ["budget", "emergency", "rights"],
  },
  {
    id: "couple",
    title: l("זוג", "Couple"),
    summary: l(
      "תקציב משותף, יעדים, פנסיה וביטוחים.",
      "Shared budget, goals, pensions and insurance.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ["couple", "married", "common_law", "blended", "multigenerational"].includes(
        ctx.dimensions.household,
      )
        ? "couple or shared household"
        : null,
    checklist: [
      item(
        "cash",
        "סכם מי משלם מה וכיצד חוסכים ליעד.",
        "Agree who pays what and how goals are funded.",
        "/household",
      ),
      item(
        "pension",
        "בדקו דמי ניהול בשתי הקרנות.",
        "Check fees in both pension funds.",
        "/pension/compare",
      ),
      item(
        "protection",
        "בדקו כפילות בכיסויים ומוטבים.",
        "Check overlapping cover and beneficiaries.",
        "/insurance",
      ),
      item(
        "rights",
        "בדקו נקודות זיכוי והטבות נשואים.",
        "Check credit points and married tax benefits.",
        "/rights",
      ),
    ],
    rightsIds: [
      "tax.credit_points_refund",
      "tax.pension_benefits",
      "housing.arnona_discount",
      "btl.child_allowance",
    ],
    protectionChecks: ["term_life", "disability_income", "long_term_care", "home_structure"],
    pensionActions: ["pension_fee_review", "beneficiary_review"],
    documents: [l("כתובה או הסכם", "Marriage agreement")],
    calculators: ["budget", "rights"],
  },
  {
    id: "parent",
    title: l("הורים וילדים", "Parents and children"),
    summary: l(
      "קצבת ילדים, חיסכון, חינוך והגנה.",
      "Child allowance, savings, education and protection.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ctx.dimensions.dependants === "children" || ctx.dimensions.dependants === "shared_custody"
        ? "children in the household"
        : null,
    checklist: [
      item(
        "rights",
        "בדקו קצבת ילדים, חיסכון לכל ילד וסיוע בחינוך.",
        "Check child allowance, savings for every child and education support.",
        "/rights",
      ),
      item(
        "protection",
        "בדקו ביטוח חיים ואובדן כושר עבודה.",
        "Check life cover and disability income.",
        "/insurance",
      ),
      item(
        "pension",
        "בדקו מוטבים בחיסכון ובפנסיה.",
        "Check beneficiaries in savings and pensions.",
        "/pension",
      ),
    ],
    rightsIds: [
      "btl.child_allowance",
      "btl.child_savings",
      "education.childcare",
      "btl.birth_grant",
    ],
    protectionChecks: ["term_life", "disability_income", "home_structure"],
    pensionActions: ["child_savings", "beneficiary_review"],
    documents: [l("תעודת לידה", "Birth certificate")],
    calculators: ["rights", "insurance", "budget"],
  },
  {
    id: "career",
    title: l("קריירה קצבה", "Steady career"),
    summary: l(
      "תקציב יציב, פנסיה, ביטוחים ויעדים.",
      "Stable budget, pension, insurance and goals.",
    ),
    gentle: false,
    trigger: (ctx) =>
      ["career", "first_job"].includes(ctx.dimensions.stage) || ctx.events.includes("first_job")
        ? "career stage"
        : null,
    checklist: [
      item(
        "cash",
        "בנו יעד חיסכון ויעילות הוצאות.",
        "Set a savings goal and review spending.",
        "/budget",
      ),
      item("pension", "השוו דמי ניהול ומסלולים.", "Compare fees and tracks.", "/pension/compare"),
      item(
        "protection",
        "בדקו כיסוי אובדן כושר עבודה.",
        "Check disability income cover.",
        "/insurance",
      ),
    ],
    rightsIds: ["tax.credit_points_refund", "tax.pension_benefits", "housing.arnona_discount"],
    protectionChecks: ["disability_income", "term_life", "hmo_supplemental"],
    pensionActions: ["pension_fee_review"],
    documents: [l("תלוש שכר", "Payslip")],
    calculators: ["net", "pension-fees"],
  },
  {
    id: "household_360",
    title: l("תמונת מצב למשק הבית", "Household 360 overview"),
    summary: l(
      "מפת נכסים, התחייבויות, מסמכים וזכויות.",
      "Map assets, obligations, documents and rights.",
    ),
    gentle: false,
    // Always applies so no member ever sees an empty state; specific playbooks add detail.
    trigger: () => "household baseline",
    checklist: [
      item(
        "cash",
        "עדכנו חשבונות, הלוואות וכרית ביטחון.",
        "Update accounts, loans and the emergency buffer.",
        "/net-worth",
      ),
      item(
        "rights",
        "עברו על תוצאות הזכויות וסמנו מה לבדוק.",
        "Review rights results and mark what to check.",
        "/rights",
      ),
      item(
        "protection",
        "עברו על הביטוחים והמוטבים.",
        "Review policies and beneficiaries.",
        "/insurance",
      ),
      item(
        "pension",
        "עדכנו דוחות פנסיה והשוו דמי ניהול.",
        "Update pension reports and compare fees.",
        "/pension/compare",
      ),
      item(
        "documents",
        "שמרו מסמכים רשמיים בכספת.",
        "Keep official documents in the vault.",
        "/vault",
      ),
    ],
    rightsIds: ["tax.credit_points_refund", "btl.child_allowance", "btl.old_age_pension"],
    protectionChecks: ["term_life", "disability_income", "home_structure", "hmo_supplemental"],
    pensionActions: ["pension_fee_review"],
    documents: [l("תעודת זהות", "Identity document")],
    calculators: ["budget", "rights", "insurance"],
  },
];

const HARD_EVENT_PLAYBOOKS = new Set([
  "job_loss",
  "two_household_divorce",
  "bereavement",
  "caregiver_documents",
  "disability",
]);

export function playbookDefinitionIds(): string[] {
  return DEFINITIONS.map((definition) => definition.id);
}

/** Derives every relevant playbook from the member's dimensions and events. Never empty. */
export function derivePlaybooks(ctx: PlaybookContext): Playbook[] {
  const playbooks: Playbook[] = [];
  for (const definition of DEFINITIONS) {
    const reason = definition.trigger(ctx);
    if (!reason) continue;
    const gentle = definition.gentle || HARD_EVENT_PLAYBOOKS.has(definition.id);
    playbooks.push({
      id: definition.id,
      title: definition.title,
      summary: definition.summary,
      reasons: [reason],
      checklist: definition.checklist,
      rightsIds: definition.rightsIds,
      protectionChecks: definition.protectionChecks,
      pensionActions: definition.pensionActions,
      documents: definition.documents,
      calculators: definition.calculators,
      gentle,
    });
  }
  if (!playbooks.some((playbook) => playbook.id === "household_360")) {
    const base = DEFINITIONS.find((definition) => definition.id === "household_360");
    if (base) {
      playbooks.push({
        id: base.id,
        title: base.title,
        summary: base.summary,
        reasons: ["household baseline"],
        checklist: base.checklist,
        rightsIds: base.rightsIds,
        protectionChecks: base.protectionChecks,
        pensionActions: base.pensionActions,
        documents: base.documents,
        calculators: base.calculators,
        gentle: false,
      });
    }
  }
  // Gentle mode ranks safety, cash and documents first.
  if (playbooks.some((playbook) => playbook.gentle)) {
    const rank = (text: Localized): number => {
      const value = `${text.he} ${text.en}`.toLowerCase();
      if (/safety|בטיחות|ודאו כיסוי/.test(value)) return 0;
      if (/cash|תקציב|בדקו יתרת|חשבו/.test(value)) return 1;
      if (/documents|מסמכים|אספו|שמרו/.test(value)) return 2;
      return 3;
    };
    for (const playbook of playbooks) {
      if (!playbook.gentle) continue;
      playbook.checklist = [...playbook.checklist].sort((a, b) => rank(a.text) - rank(b.text));
    }
  }
  return playbooks;
}

export function derivePlaybooksForMember(
  member: MemberProfile,
  options: { today?: Date; events?: HouseholdEventType[] } = {},
): Playbook[] {
  const facts = factsMapOf(member);
  return derivePlaybooks({
    memberId: member.id,
    dimensions: deriveDimensions(member, options.today),
    facts,
    events: options.events ?? [],
  });
}
