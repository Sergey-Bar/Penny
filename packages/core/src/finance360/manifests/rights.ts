import { RIGHTS_CATALOG, RIGHTS_BY_ID } from "../catalog/rights";
import type { CatalogStatus, Localized } from "../types";

export interface RightsManifestRow {
  /** Official public index item. */
  id: string;
  group: string;
  title: Localized;
  /** Catalog row that evaluates it, when one exists. */
  catalogId?: string;
  disposition: CatalogStatus;
  reason?: Localized;
  source: string;
  checkedDate: string;
}

const BTL = "https://www.btl.gov.il/benefits/Pages/default.aspx";
const CHECKED = "2026-12-23";

function row(
  id: string,
  group: string,
  he: string,
  en: string,
  catalogId: string,
  fallbackDisposition: CatalogStatus = "supported",
  reason?: Localized,
): RightsManifestRow {
  const catalog = RIGHTS_BY_ID.get(catalogId);
  return {
    id,
    group,
    title: { he, en },
    catalogId,
    disposition: catalog?.status ?? fallbackDisposition,
    reason: catalog?.reason ?? reason,
    source: BTL,
    checkedDate: CHECKED,
  };
}

/**
 * Every item in the BTL public benefits index and the required non-BTL statutory domains, mapped to
 * a catalog row or an explicit informational/out_of_scope reason. `check:finance360-coverage` fails
 * if a row has no disposition or a supported row points at a missing catalog entry.
 */
export const RIGHTS_MANIFEST: RightsManifestRow[] = [
  // Old age and survivors
  row(
    "btl.old_age_pension",
    "old_age_survivors",
    "קצבת זקנה",
    "Old-age pension",
    "btl.old_age_pension",
  ),
  row(
    "btl.seniority_addition",
    "old_age_survivors",
    "תוספת ותק",
    "Seniority addition",
    "btl.seniority_addition",
  ),
  row("btl.survivors", "old_age_survivors", "קצבת שאירים", "Survivors pension", "btl.survivors"),
  row("btl.death_grant", "old_age_survivors", "מענק קבורה", "Funeral grant", "btl.death_grant"),
  row(
    "btl.funeral_grant",
    "old_age_survivors",
    "השתתפות בהוצאות קבורה",
    "Burial expense reimbursement",
    "btl.funeral_grant",
  ),
  row(
    "btl.elderly_counselling",
    "old_age_survivors",
    "ייעוץ לקשיש",
    "Elderly counselling",
    "btl.elderly_counselling",
  ),
  // Disability and injury
  row(
    "btl.general_disability",
    "disability_injury",
    "קצבת נכות כללית",
    "General disability pension",
    "btl.general_disability",
  ),
  row(
    "btl.disabled_child",
    "disability_injury",
    "קצבת ילד נכה",
    "Disabled child allowance",
    "btl.disabled_child",
  ),
  row(
    "btl.disability_services",
    "disability_injury",
    "שירותים מיוחדים",
    "Special services",
    "btl.disability_services",
  ),
  row(
    "btl.mobility_allowance",
    "disability_injury",
    "קצבת ניידות",
    "Mobility allowance",
    "btl.mobility_allowance",
  ),
  row("btl.work_injury", "disability_injury", "נפגעות בעבודה", "Work injury", "btl.work_injury"),
  row(
    "btl.accident_injury",
    "disability_injury",
    "נפגעות בתאונה",
    "Accident injury",
    "btl.accident_injury",
  ),
  row(
    "btl.hostility_victims",
    "disability_injury",
    "נפגעי פעולות איבה",
    "Victims of hostility",
    "btl.hostility_victims",
  ),
  row(
    "btl.volunteer_injury",
    "disability_injury",
    "נפגע מתנדב",
    "Volunteer injury",
    "btl.volunteer_injury",
  ),
  row(
    "btl.vocational_rehabilitation",
    "disability_injury",
    "שיקום מקצועי",
    "Vocational rehabilitation",
    "btl.vocational_rehabilitation",
  ),
  row(
    "btl.medical_committees",
    "disability_injury",
    "ועדות רפואיות",
    "Medical committees",
    "btl.medical_committees",
  ),
  // Pregnancy and birth
  row("btl.birth_grant", "pregnancy_birth", "מענק לידה", "Birth grant", "btl.birth_grant"),
  row("btl.maternity_pay", "pregnancy_birth", "דמי לידה", "Maternity pay", "btl.maternity_pay"),
  row(
    "btl.high_risk_pregnancy",
    "pregnancy_birth",
    "היריון בסיכון",
    "High-risk pregnancy",
    "btl.high_risk_pregnancy",
  ),
  row(
    "btl.multiple_birth",
    "pregnancy_birth",
    "לידה מרובת ילדים",
    "Multiple birth",
    "btl.multiple_birth",
  ),
  row(
    "btl.disabled_mother",
    "pregnancy_birth",
    "אם עם מוגבלות",
    "Disabled mother",
    "btl.disabled_mother",
  ),
  row("btl.premature_infant", "pregnancy_birth", "פג", "Premature infant", "btl.premature_infant"),
  row(
    "btl.hospitalisation_grant",
    "pregnancy_birth",
    "מענק אשפוז",
    "Hospitalisation grant",
    "btl.hospitalisation_grant",
  ),
  row(
    "btl.death_of_mother",
    "pregnancy_birth",
    "פטירת אם",
    "Death of a mother",
    "btl.death_of_mother",
  ),
  row(
    "btl.surrogacy_parents",
    "pregnancy_birth",
    "פונדקאות והורים מיועדים",
    "Surrogacy and intended parents",
    "btl.surrogacy_parents",
  ),
  // Family and children
  row(
    "btl.child_allowance",
    "family_children",
    "קצבת ילדים",
    "Child allowance",
    "btl.child_allowance",
  ),
  row(
    "btl.child_savings",
    "family_children",
    "חיסכון לכל ילד",
    "Savings for every child",
    "btl.child_savings",
  ),
  row("btl.alimony", "family_children", "מזונות", "Alimony", "btl.alimony"),
  row("btl.study_grant", "family_children", "מענק לימודים", "Study grant", "btl.study_grant"),
  row("btl.adoption", "family_children", "אימוץ", "Adoption", "btl.adoption"),
  row("btl.foster_care", "family_children", "אומנה", "Foster care", "btl.foster_care"),
  // Work interruption
  row("btl.unemployment", "work_interruption", "דמי אבטלה", "Unemployment pay", "btl.unemployment"),
  row(
    "btl.income_support",
    "work_interruption",
    "הבטחת הכנסה",
    "Income support",
    "btl.income_support",
  ),
  row(
    "btl.bankruptcy_rights",
    "work_interruption",
    "פשיטת רגל ופירוק",
    "Bankruptcy and liquidation rights",
    "btl.bankruptcy_rights",
  ),
  // Service
  row("btl.reserve_pay", "service", "תגמולי מילואים", "Reserve duty pay", "btl.reserve_pay"),
  row(
    "btl.reserve_employment_protection",
    "service",
    "הגנת תעסוקה למשרתי מילואים",
    "Reserve employment protection",
    "btl.reserve_employment_protection",
  ),
  row(
    "btl.discharged_soldier_grant",
    "service",
    "מענק לחייל משוחרר",
    "Discharged soldier grant",
    "btl.discharged_soldier_grant",
  ),
  // Statutory domains outside BTL
  row(
    "tax.credit_points_refund",
    "tax",
    "נקודות זיכוי והחזר מס",
    "Tax credit points and refunds",
    "tax.credit_points_refund",
  ),
  row(
    "tax.section_46_donations",
    "tax",
    "תרומות לפי סעיף 46",
    "Section 46 donations",
    "tax.section_46_donations",
  ),
  row(
    "tax.pension_benefits",
    "tax",
    "הטבות מס לפנסיה ולהשתלמות",
    "Pension and study-fund tax benefits",
    "tax.pension_benefits",
  ),
  row(
    "housing.arnona_discount",
    "housing",
    "הנחה בארנונה",
    "Arnona discount",
    "housing.arnona_discount",
  ),
  row(
    "housing.rent_assistance",
    "housing",
    "סיוע בשכר דירה",
    "Rent assistance",
    "housing.rent_assistance",
  ),
  row(
    "education.childcare",
    "education",
    "סיוע בחינוך ובמעונות",
    "Education and childcare",
    "education.childcare",
  ),
  row(
    "health.basket_supplemental",
    "health",
    "סל הבריאות והשלמה",
    "Health basket and supplemental cover",
    "health.basket_supplemental",
  ),
  row("aliyah.absorption", "aliyah", "זכויות עולה חדש", "Aliyah absorption", "aliyah.absorption"),
  row(
    "bereavement.widow_rights",
    "bereavement",
    "זכויות אלמנות ואלמנים",
    "Widowhood and bereavement",
    "bereavement.widow_rights",
  ),
  row(
    "disability.vehicle",
    "disability",
    "רכב לאדם עם מוגבלות",
    "Disability vehicle",
    "disability.vehicle",
  ),
  row(
    "disability.housing",
    "disability",
    "סיוע בדיור לאדם עם מוגבלות",
    "Disability housing",
    "disability.housing",
  ),
];

export interface CoverageProblem {
  id: string;
  problem: string;
}

export function validateRightsManifest(): CoverageProblem[] {
  const problems: CoverageProblem[] = [];
  for (const row of RIGHTS_MANIFEST) {
    if (!row.disposition) problems.push({ id: row.id, problem: "missing disposition" });
    if (
      (row.disposition === "informational" || row.disposition === "out_of_scope") &&
      !row.reason
    ) {
      problems.push({ id: row.id, problem: `${row.disposition} needs a reason` });
    }
    if (row.disposition === "supported") {
      if (!row.catalogId) problems.push({ id: row.id, problem: "supported row has no catalog id" });
      else if (!RIGHTS_BY_ID.has(row.catalogId)) {
        problems.push({ id: row.id, problem: `catalog row ${row.catalogId} does not exist` });
      }
    }
    if (!row.source || !/^https?:\/\//.test(row.source))
      problems.push({ id: row.id, problem: "source must be a URL" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.checkedDate))
      problems.push({ id: row.id, problem: "checkedDate is invalid" });
  }
  return problems;
}

/** Catalog rows that are not referenced by the public index (informational extra rows are fine). */
export function unreferencedRightsCatalogIds(): string[] {
  const referenced = new Set(RIGHTS_MANIFEST.map((row) => row.catalogId).filter(Boolean));
  return RIGHTS_CATALOG.filter((item) => !referenced.has(item.id)).map((item) => item.id);
}
