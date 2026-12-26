import {
  INSURANCE_TAXONOMY,
  validateCatalog,
  validateInsuranceManifest,
  validatePensionManifest,
  validatePersonaManifest,
  validateRightsManifest,
  RIGHTS_CATALOG,
  RIGHTS_MANIFEST,
  RATES_2026,
  PENSION_MANIFEST,
  REQUIRED_PERSONAS,
} from "../../packages/core/src/finance360/index";

const problems: string[] = [];

const catalogProblems = validateCatalog(RIGHTS_CATALOG);
for (const item of catalogProblems) problems.push(`rights catalog ${item.id}: ${item.problem}`);
for (const item of validateRightsManifest())
  problems.push(`rights manifest ${item.id}: ${item.problem}`);
for (const item of validateInsuranceManifest())
  problems.push(`insurance ${item.type}: ${item.problem}`);
for (const item of validatePensionManifest()) problems.push(`pension ${item.id}: ${item.problem}`);
for (const item of validatePersonaManifest())
  problems.push(`persona ${item.personaId}: ${item.problem}`);

if (RATES_2026.year !== 2026) problems.push("rates year must be 2026");
if (!RATES_2026.sources.length) problems.push("rates need at least one source");
if (RIGHTS_CATALOG.filter((item) => item.status === "supported").length < 25) {
  problems.push("expected a substantial supported rights catalog");
}
if (INSURANCE_TAXONOMY.length < 30) problems.push("insurance taxonomy is incomplete");
if (PENSION_MANIFEST.length < 18) problems.push("pension manifest is incomplete");
if (REQUIRED_PERSONAS.length < 20) problems.push("persona manifest is incomplete");
if (RIGHTS_MANIFEST.length < 35) problems.push("rights manifest is incomplete");

if (problems.length > 0) {
  console.error("check:finance360-catalog failed:");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(
  `check:finance360-catalog: ${RIGHTS_CATALOG.length} rights, ${RIGHTS_MANIFEST.length} manifest rows, ${INSURANCE_TAXONOMY.length} insurance types, ${PENSION_MANIFEST.length} pension rows, ${REQUIRED_PERSONAS.length} personas — all sourced, dated, localized, disposed and pinned to a test.`,
);
