type CalculatorDomain =
  | "cash-flow"
  | "tax"
  | "pension"
  | "credit"
  | "housing"
  | "insurance"
  | "business"
  | "investments"
  | "life-events"
  | "rights"
  | "utilities";

type CalculatorUnit = "currency" | "percent" | "months" | "number" | "years";

interface CalculatorField {
  id: string;
  label: { he: string; en: string };
  kind: "number" | "percent";
  defaultValue: number;
  min?: number;
  max?: number;
  step?: number;
}

export interface CalculatorOutputRow {
  key: string;
  value: number | string | null;
  unit?: CalculatorUnit;
}

export interface CalculatorOutput {
  primary: CalculatorOutputRow;
  rows: CalculatorOutputRow[];
}

interface CalculatorSource {
  label: string;
  url?: string;
}

export interface CalculatorDefinition {
  id: string;
  slug: string;
  version: number;
  domain: CalculatorDomain;
  sources: CalculatorSource[];
  asOf: string;
  assumptions: { he: string; en: string }[];
  fields: CalculatorField[];
  labels: Record<string, { he: string; en: string }>;
  compute: (inputs: Record<string, number>) => CalculatorOutput;
}
