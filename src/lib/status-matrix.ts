export interface StatusCoverage {
  key: string;
  links: { href: string; key: string }[];
}

/** The status-to-tool coverage matrix; each row points at the existing surface, not a new claim. */
export const STATUS_MATRIX: StatusCoverage[] = [
  {
    key: "employee",
    links: [
      { href: "/fi", key: "takeHome" },
      { href: "/payslip", key: "payslip" },
      { href: "/budget", key: "budget" },
    ],
  },
  {
    key: "selfEmployed",
    links: [
      { href: "/business", key: "business" },
      { href: "/tax", key: "tax" },
      { href: "/vault", key: "documents" },
    ],
  },
  {
    key: "student",
    links: [
      { href: "/benefits", key: "benefits" },
      { href: "/budget", key: "budget" },
      { href: "/learn", key: "learn" },
    ],
  },
  {
    key: "reservist",
    links: [
      { href: "/calculators/reserve", key: "reserve" },
      { href: "/benefits", key: "benefits" },
      { href: "/vault", key: "documents" },
    ],
  },
  {
    key: "newImmigrant",
    links: [
      { href: "/journey", key: "aliyah" },
      { href: "/tax", key: "tax" },
      { href: "/benefits", key: "benefits" },
    ],
  },
  {
    key: "unemployed",
    links: [
      { href: "/benefits", key: "benefits" },
      { href: "/overview", key: "cashAhead" },
      { href: "/budget", key: "budget" },
    ],
  },
  {
    key: "retiree",
    links: [
      { href: "/pension", key: "pension" },
      { href: "/benefits", key: "benefits" },
      { href: "/tax", key: "tax" },
    ],
  },
  {
    key: "disability",
    links: [
      { href: "/benefits", key: "benefits" },
      { href: "/insurance", key: "insurance" },
      { href: "/vault", key: "documents" },
    ],
  },
  {
    key: "survivor",
    links: [
      { href: "/beneficiaries", key: "beneficiaries" },
      { href: "/insurance", key: "insurance" },
      { href: "/vault", key: "documents" },
    ],
  },
  {
    key: "parent",
    links: [
      { href: "/benefits", key: "benefits" },
      { href: "/budget", key: "budget" },
      { href: "/journey", key: "journey" },
    ],
  },
];
