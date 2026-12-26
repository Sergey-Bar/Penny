import {
  INSURANCE_TAXONOMY,
  PENSION_TRACK_FAMILIES,
  PENSION_WRAPPERS,
  REQUIRED_PERSONAS,
  RIGHTS_CATALOG,
  RIGHTS_MANIFEST,
} from "../../packages/core/src/finance360/index";

const problems: string[] = [];
const need = (condition: boolean, message: string) => {
  if (!condition) problems.push(message);
};

const manifestGroups = new Set(RIGHTS_MANIFEST.map((row) => row.group));
for (const group of [
  "old_age_survivors",
  "disability_injury",
  "pregnancy_birth",
  "family_children",
  "work_interruption",
  "service",
  "tax",
  "housing",
  "education",
  "health",
  "aliyah",
  "bereavement",
  "disability",
]) {
  need(manifestGroups.has(group), `rights manifest is missing the ${group} domain`);
}

for (const row of RIGHTS_MANIFEST) {
  const catalog = row.catalogId
    ? RIGHTS_CATALOG.find((item) => item.id === row.catalogId)
    : undefined;
  if (row.disposition === "supported") {
    need(Boolean(catalog), `supported manifest row ${row.id} points at a missing catalog item`);
    need(Boolean(catalog?.rule), `supported manifest row ${row.id} has no rule`);
    need(Boolean(catalog?.estimate), `supported manifest row ${row.id} has no estimate policy`);
  } else {
    need(Boolean(row.reason), `non-supported manifest row ${row.id} needs a reason`);
  }
}

for (const category of [
  "life_dependants",
  "health",
  "income_care",
  "property",
  "motor_liability",
  "speciality",
]) {
  const rows = INSURANCE_TAXONOMY.filter((item) => item.category === category);
  need(rows.length > 0, `insurance taxonomy has no ${category} rows`);
  for (const row of rows) {
    need(
      row.informational
        ? Boolean(row.reason)
        : row.stateFirst.length > 0 ||
            !["health", "income_care"].includes(category) ||
            row.needsRule,
      `insurance row ${row.type} has neither a rule nor an informational reason`,
    );
  }
}

for (const wrapper of [
  "comprehensive_pension",
  "general_pension",
  "managers_insurance",
  "provident_severance",
  "investment_provident",
  "study_fund",
]) {
  const row = PENSION_WRAPPERS.find((item) => item.id === wrapper);
  need(Boolean(row), `pension wrapper ${wrapper} is missing`);
  need(Boolean(row?.dataPath), `pension wrapper ${wrapper} has no data path`);
}
for (const track of ["general", "equity", "sp500", "age_based", "kosher", "sharia", "providers"]) {
  const exists =
    track === "providers"
      ? PENSION_TRACK_FAMILIES.some((item) => item.id === "provider_defined")
      : PENSION_TRACK_FAMILIES.some((item) => item.id === track);
  need(exists, `pension track family ${track} is missing`);
}

for (const persona of [
  "single",
  "couple",
  "married",
  "parent",
  "separated_two_households",
  "divorced_two_households",
  "pensioner",
  "reservist",
  "new_immigrant",
  "returning_resident",
  "self_employed",
  "salaried",
  "unemployed",
  "student",
  "soldier",
  "caregiver",
  "widowed",
  "bereaved",
  "disabled",
  "low_income",
]) {
  need(
    REQUIRED_PERSONAS.some((row) => row.id === persona),
    `persona ${persona} has no playbook coverage`,
  );
}

if (problems.length > 0) {
  console.error("check:finance360-coverage failed:");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(
  `check:finance360-coverage: ${manifestGroups.size} rights domains, ${INSURANCE_TAXONOMY.length} insurance rows, ${PENSION_WRAPPERS.length} pension wrappers, ${PENSION_TRACK_FAMILIES.length} tracks and ${REQUIRED_PERSONAS.length} personas are mapped.`,
);
