import { toCsv } from "./csv";

/** Sections of the printable report pack. Order is the default order on the page and in CSV. */
export const REPORT_SECTIONS = [
  "cashflow",
  "budget",
  "networth",
  "investments",
  "pension",
  "tax",
  "insurance",
  "goals",
] as const;
export type ReportSectionId = (typeof REPORT_SECTIONS)[number];

export interface ReportTable {
  id: ReportSectionId;
  title: string;
  headers: string[];
  rows: (string | number | null)[][];
}

export interface ReportPack {
  from: string;
  to: string;
  locale: string;
  generatedAt: string;
  sections: ReportTable[];
}

export interface ReportSavedView {
  id: string;
  name: string;
  from: string;
  to: string;
  sections: ReportSectionId[];
  filter?: string;
  locale: string;
}

/** Keeps only known sections in canonical order; rejects an empty selection. */
export function normalizeSections(input: unknown): ReportSectionId[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  const known = new Set<string>(REPORT_SECTIONS);
  if (input.some((value) => typeof value !== "string" || !known.has(value))) return null;
  const picked = new Set(input as ReportSectionId[]);
  return REPORT_SECTIONS.filter((section) => picked.has(section));
}

/** Validates a saved view definition (pure; the workspace persists only its own views). */
export function normalizeReportView(input: unknown): ReportSavedView | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
  const from = typeof raw.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.from) ? raw.from : "";
  const to = typeof raw.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.to) ? raw.to : "";
  const sections = normalizeSections(raw.sections);
  if (!id || !name || !from || !to || !sections) return null;
  const locale = typeof raw.locale === "string" ? raw.locale.slice(0, 10) : "he";
  const filter = typeof raw.filter === "string" ? raw.filter.slice(0, 200) : undefined;
  return { id, name, from, to: to < from ? from : to, sections, filter, locale };
}

/** CSV for one section, with the same RFC 4180 escaping as every other export. */
export function sectionCsv(section: ReportTable): string {
  return toCsv([section.headers, ...section.rows]);
}

/** CSV with a section title line and blank line between sections. */
export function packCsv(pack: ReportPack): string {
  return pack.sections.map((section) => `# ${section.title}\n${sectionCsv(section)}`).join("\n");
}
