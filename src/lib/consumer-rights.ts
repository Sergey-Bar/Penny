export interface ConsumerRight {
  key: string;
  links: { href: string; key: string }[];
}

/** Guides and existing surfaces, not a determination or legal advice. */
export const CONSUMER_RIGHTS: ConsumerRight[] = [
  { key: "duplicateCover", links: [{ href: "/insurance", key: "insurance" }] },
  { key: "unusedBenefits", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "smallClaims", links: [{ href: "/vault", key: "documents" }] },
  { key: "chargeback", links: [{ href: "/transactions", key: "transactions" }] },
  { key: "warranty", links: [{ href: "/vault", key: "documents" }] },
  { key: "subscription", links: [{ href: "/recurring", key: "recurring" }] },
  { key: "appStore", links: [{ href: "/vault", key: "documents" }] },
  {
    key: "unauthorizedCharge",
    links: [
      { href: "/transactions", key: "transactions" },
      { href: "/insurance", key: "insurance" },
    ],
  },
  { key: "scamRecovery", links: [{ href: "/vault", key: "documents" }] },
];

export const BEREAVEMENT_RIGHTS: ConsumerRight[] = [
  { key: "survivorBenefits", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "inheritance", links: [{ href: "/vault", key: "documents" }] },
  { key: "funeralCosts", links: [{ href: "/budget", key: "budget" }] },
  { key: "estateReview", links: [{ href: "/beneficiaries", key: "beneficiaries" }] },
];

export const ALIYAH_RIGHTS: ConsumerRight[] = [
  { key: "absorptionBasket", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "rentHelp", links: [{ href: "/housing", key: "housing" }] },
  { key: "ulpan", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "aliyahTax", links: [{ href: "/tax", key: "tax" }] },
  { key: "customs", links: [{ href: "/vault", key: "documents" }] },
  { key: "aliyahMortgage", links: [{ href: "/housing", key: "housing" }] },
];

export const FAMILY_RIGHTS: ConsumerRight[] = [
  { key: "daycare", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "afterSchool", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "creditPoints", links: [{ href: "/calculators/tax", key: "tax" }] },
  { key: "arnona", links: [{ href: "/tax", key: "tax" }] },
  { key: "rent", links: [{ href: "/housing", key: "housing" }] },
  { key: "familyMortgage", links: [{ href: "/calculators/mortgage", key: "housing" }] },
];

export const EDUCATION_RIGHTS: ConsumerRight[] = [
  { key: "scholarships", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "tuition", links: [{ href: "/budget", key: "budget" }] },
  { key: "studentLoan", links: [{ href: "/debt", key: "debt" }] },
  { key: "studyFund", links: [{ href: "/pension", key: "pension" }] },
  { key: "training", links: [{ href: "/benefits", key: "benefits" }] },
];

export const EMPLOYMENT_RIGHTS: ConsumerRight[] = [
  { key: "unemployment", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "workGrant", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "retraining", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "maternity", links: [{ href: "/payslip", key: "payslip" }] },
  { key: "sickPay", links: [{ href: "/payslip", key: "payslip" }] },
  { key: "severance", links: [{ href: "/tax", key: "tax" }] },
];

export const HEALTH_RIGHTS: ConsumerRight[] = [
  { key: "disability", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "longTermCare", links: [{ href: "/insurance", key: "insurance" }] },
  { key: "healthBasket", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "fertility", links: [{ href: "/benefits", key: "benefits" }] },
  { key: "dental", links: [{ href: "/insurance", key: "insurance" }] },
  { key: "caregiver", links: [{ href: "/benefits", key: "benefits" }] },
];

export const PROPERTY_RIGHTS: ConsumerRight[] = [
  { key: "purchaseTax", links: [{ href: "/tax", key: "tax" }] },
  { key: "betterment", links: [{ href: "/tax", key: "tax" }] },
  { key: "propertyArnona", links: [{ href: "/tax", key: "tax" }] },
  { key: "disabilityVehicle", links: [{ href: "/car", key: "car" }] },
  { key: "interestCaps", links: [{ href: "/debt", key: "debt" }] },
  { key: "savingsSafety", links: [{ href: "/overview", key: "cashAhead" }] },
];

export const WORK_RIGHTS: ConsumerRight[] = [
  { key: "vacation", links: [{ href: "/payslip", key: "payslip" }] },
  { key: "convalescence", links: [{ href: "/payslip", key: "payslip" }] },
  { key: "workSeverance", links: [{ href: "/tax", key: "tax" }] },
  { key: "workStudyFund", links: [{ href: "/pension", key: "pension" }] },
  { key: "workPension", links: [{ href: "/pension", key: "pension" }] },
];
