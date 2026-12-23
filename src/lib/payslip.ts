/**
 * Payslip decoder: read the lines, explain each one, compare months and prepare the refund and
 * tax-coordination checklists. Figures come from the user's own payslip; explanations cite the
 * dated tax pack. Nothing here files, withholds or calculates a final liability.
 */
import { IL } from "./il-defaults";
import { getTaxPack } from "./tax-pack";

export type PayslipLineKind =
  | "gross"
  | "tax"
  | "national_insurance"
  | "health"
  | "pension"
  | "study_fund"
  | "deduction"
  | "benefit"
  | "net";

export interface PayslipLine {
  code: string;
  label: string;
  amount: number;
  kind: PayslipLineKind;
}

export interface Payslip {
  /** YYYY-MM */
  month: string;
  employer: string;
  lines: PayslipLine[];
  gross: number;
  net: number;
  /** True when the lines reconcile to the printed net. */
  reconciled: boolean;
  mismatch: number;
  year: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

const EXPLAIN: Record<PayslipLineKind, { he: string; en: string; source: string }> = {
  gross: {
    he: "השכר לפני ניכויים. כל הניכויים מחושבים ממנו.",
    en: "Pay before deductions. Every deduction is calculated from it.",
    source: "payslip",
  },
  tax: {
    he: "מס הכנסה לפי מדרגות, נקודות זיכוי ותיאום מס.",
    en: "Income tax by bracket, credit points and tax coordination.",
    source: "incomeTax",
  },
  national_insurance: {
    he: "דמי ביטוח לאומי לפי השכר ותקרת החיוב.",
    en: "National Insurance contributions by salary and ceiling.",
    source: "ni",
  },
  health: {
    he: "דמי ביטוח בריאות, נגבים יחד עם הביטוח הלאומי.",
    en: "Health tax, collected with National Insurance.",
    source: "ni",
  },
  pension: {
    he: "הפקדת העובד לפנסיה; חלק המעסיק אינו ניכוי מהנטו.",
    en: "Employee pension deposit; the employer part is not a net deduction.",
    source: "pension",
  },
  study_fund: {
    he: "הפקדת העובד לקרן השתלמות, עד התקרה הפטורה.",
    en: "Employee study-fund deposit, up to the exempt ceiling.",
    source: "studyFund",
  },
  deduction: {
    he: "ניכוי אחר שמופיע בתלוש (הלוואה, ציוד, ארוחות).",
    en: "Another deduction printed on the payslip (loan, equipment, meals).",
    source: "payslip",
  },
  benefit: {
    he: "שווי הטבה או החזר שמופיע בתלוש ואינו ניכוי.",
    en: "Benefit value or reimbursement shown on the payslip, not a deduction.",
    source: "payslip",
  },
  net: {
    he: "הסכום שנכנס לחשבון: שכר ברוטו פחות הניכויים.",
    en: "The amount paid to the bank: gross pay minus deductions.",
    source: "payslip",
  },
};

/** Explain a line with its dated source. */
export function explainLine(line: PayslipLine): {
  /** English; shown through uiText together with explanationHe. */
  explanation: string;
  explanationHe: string;
  source: string;
  year: number;
} {
  const explain = EXPLAIN[line.kind] ?? EXPLAIN.deduction;
  const links: Record<string, string> = {
    incomeTax: getTaxPack(IL.year).sources.incomeTax,
    ni: "https://www.btl.gov.il/Insurance/Rates/pages/default.aspx",
    pension: "https://www.gov.il/he/pages/pension",
    studyFund: IL.studyFundLiquidity.source,
    payslip: "https://www.gov.il/he/departments/israel_tax_authority",
  };
  return {
    explanation: explain.en,
    explanationHe: explain.he,
    source: links[explain.source] ?? links.payslip,
    year: IL.year,
  };
}

/** Parse a decoded payslip and check that the lines add up to the printed net. */
export function parsePayslip(input: {
  month?: string;
  employer?: string;
  lines?: PayslipLine[];
  net?: number;
}): Payslip | string {
  const month = typeof input.month === "string" ? input.month : "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return "month must be YYYY-MM";
  const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 100);
  if (lines.length === 0) return "a payslip needs at least one line";
  let gross = 0;
  let deductions = 0;
  let printedNet: number | null = null;
  for (const [index, line] of lines.entries()) {
    if (!line || typeof line !== "object") return `line ${index + 1} is invalid`;
    if (!Number.isFinite(line.amount)) return `line ${index + 1} amount is invalid`;
    if (!Object.hasOwn(EXPLAIN, line.kind)) return `line ${index + 1} kind is invalid`;
    if (line.kind === "gross") gross += line.amount;
    if (line.kind === "net") printedNet = line.amount;
    if (
      ["tax", "national_insurance", "health", "pension", "study_fund", "deduction"].includes(
        line.kind,
      )
    )
      deductions += Math.abs(line.amount);
  }
  const net =
    printedNet ?? (Number.isFinite(input.net) ? (input.net as number) : round2(gross - deductions));
  const mismatch = round2(gross - deductions - net);
  return {
    month,
    employer: typeof input.employer === "string" ? input.employer.slice(0, 120) : "",
    lines,
    gross: round2(gross),
    net: round2(net),
    reconciled: Math.abs(mismatch) < 0.01,
    mismatch,
    year: Number(month.slice(0, 4)),
  };
}

export interface PayslipChange {
  code: string;
  label: string;
  previous: number;
  current: number;
  change: number;
  changePct: number | null;
}

/** What changed between two months, line by line; a change above 10% is flagged. */
export function comparePayslips(
  previous: Payslip,
  current: Payslip,
): {
  changes: PayslipChange[];
  significant: PayslipChange[];
} {
  const before = new Map(previous.lines.map((line) => [line.code, line]));
  const changes = current.lines.flatMap((line) => {
    const old = before.get(line.code);
    if (!old) return [];
    const change = round2(line.amount - old.amount);
    return [
      {
        code: line.code,
        label: line.label,
        previous: old.amount,
        current: line.amount,
        change,
        changePct: old.amount !== 0 ? round2((change / Math.abs(old.amount)) * 100) : null,
      },
    ];
  });
  return {
    changes,
    significant: changes.filter(
      (change) => change.changePct != null && Math.abs(change.changePct) >= 10,
    ),
  };
}

export interface Checklist {
  title: string;
  items: string[];
  link: string;
  year: number;
}

/** Working two jobs: coordinate the tax so one employer does not withhold at the wrong bracket. */
export function taxCoordinationChecklist(): Checklist {
  return {
    title: "Tax coordination for two employers",
    items: [
      "Ask the Tax Authority for a coordination certificate (תיאום מס) for the tax year.",
      "Give each employer its own certificate before the first payment.",
      "Check that the combined withholding matches the annual brackets.",
      "Keep both Form 106s for the refund request.",
    ],
    link: "https://www.gov.il/he/service/coordination_tax",
    year: IL.year,
  };
}

/** Annual refund request: the documents and the official Form 135 path. */
export function annualRefundChecklist(): Checklist {
  return {
    title: "Annual refund request (Form 135)",
    items: [
      "Collect Form 106 from every employer for the year.",
      "Collect donation receipts and credit-point documents.",
      `You can claim up to ${IL.taxRefundYears} years back.`,
      "File through the Tax Authority; Penny does not file for you.",
    ],
    link: "https://www.gov.il/he/service/request_refund",
    year: IL.year,
  };
}

/** The employee's pension/study-fund deposits, for the annual deduction check. */
export function depositTotals(payslip: Payslip): {
  pension: number;
  studyFund: number;
  tax: number;
  nationalInsurance: number;
  health: number;
} {
  const sum = (kind: PayslipLineKind) =>
    round2(
      payslip.lines
        .filter((line) => line.kind === kind)
        .reduce((total, line) => total + Math.abs(line.amount), 0),
    );
  return {
    pension: sum("pension"),
    studyFund: sum("study_fund"),
    tax: sum("tax"),
    nationalInsurance: sum("national_insurance"),
    health: sum("health"),
  };
}
