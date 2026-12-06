/**
 * Time-limited aliyah benefits from the aliyah date. Pure and date-driven.
 * Every window has a year and an official source; the amounts are not modelled here.
 */
import { IL } from "./il-defaults";
import { addDays, utcDay } from "./dates";

interface AliyahLabel {
  he: string;
  en: string;
}

export interface AliyahWindow {
  id: string;
  kind: "creditPoints" | "right";
  label: AliyahLabel;
  /** YYYY-MM-DD, inclusive. */
  start: string;
  /** YYYY-MM-DD, exclusive. */
  end: string;
  /** Credit points for the year, for credit-point windows only. */
  points?: number;
  year: number;
  checkedOn: string;
  source: string;
}

export type AliyahStatus = "upcoming" | "active" | "ended";

export interface AliyahTimelineItem extends AliyahWindow {
  status: AliyahStatus;
  /** Seniority in whole months at `today`; negative before aliyah. */
  monthsSinceAliyah: number;
  /** Same as `end`, named for the calendar/UI. */
  endDate: string;
  /** Last day the window is open (end is exclusive). */
  lastDay: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CHECKED_ON = "2026-12-06";

/** Adds calendar months, keeping the day when possible and clamping to the month end. */
export function addMonths(date: string, months: number): string {
  if (!DATE_RE.test(date)) throw new Error("invalid date");
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return utcDay(target);
}

function monthsBetween(from: string, to: string): number {
  if (to < from) return 0;
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  let months = (ty - fy) * 12 + (tm - fm);
  if (td < fd) months -= 1;
  return months;
}

const ALIYAH_RIGHTS: readonly Omit<AliyahWindow, "year" | "checkedOn">[] = [
  {
    id: "absorptionBasket",
    kind: "right",
    label: { he: "סל קליטה", en: "Absorption basket" },
    // Paid during the first year; the official page says it must be claimed within 12 months.
    start: "0m",
    end: "12m",
    source: "https://www.gov.il/he/pages/absorption_basket",
  },
  {
    id: "rentAssistance",
    kind: "right",
    label: { he: "סיוע בשכר דירה", en: "Rent assistance" },
    start: "6m",
    end: "30m",
    source: "https://www.gov.il/he/pages/new-olim-rights-guide",
  },
  {
    id: "purchaseTaxDiscount",
    kind: "right",
    label: { he: "הנחה במס רכישה", en: "Purchase-tax discount" },
    start: "0m",
    end: "84m",
    source:
      "https://www.kolzchut.org.il/he/%D7%94%D7%A0%D7%97%D7%94_%D7%91%D7%9E%D7%A1_%D7%A8%D7%9B%D7%99%D7%A9%D7%94_%D7%9C%D7%A2%D7%95%D7%9C%D7%99%D7%9D",
  },
] as const;

function offset(date: string, value: string): string {
  return addMonths(date, Number(value.replace("m", "")));
}

/** Credit-point windows from the dated `aliyahByYear` table, plus the absorption-rights catalog. */
export function aliyahWindows(aliyahDate: string, year = IL.year): AliyahWindow[] {
  if (!DATE_RE.test(aliyahDate)) throw new Error("invalid date");
  const windows: AliyahWindow[] = IL.creditPointRules.aliyahByYear.map((points, index) => ({
    id: `creditYear${index + 1}`,
    kind: "creditPoints" as const,
    label: {
      he: `נקודות זיכוי — שנה ${index + 1} לעלייה`,
      en: `Credit points — aliyah year ${index + 1}`,
    },
    start: addMonths(aliyahDate, index * 12),
    end: addMonths(aliyahDate, (index + 1) * 12),
    points,
    year: IL.creditPointRules.year,
    checkedOn: IL.creditPointRules.checkedOn,
    source: "https://www.gov.il/he/pages/immigrant-guide-1?chapterIndex=5",
  }));
  for (const right of ALIYAH_RIGHTS)
    windows.push({
      ...right,
      start: offset(aliyahDate, right.start),
      end: offset(aliyahDate, right.end),
      year,
      checkedOn: CHECKED_ON,
    });
  return windows;
}

/** The timeline as of `today`, with each window's status and the last day it is open. */
export function aliyahTimeline(aliyahDate: string, today: string): AliyahTimelineItem[] {
  if (!DATE_RE.test(aliyahDate) || !DATE_RE.test(today)) throw new Error("invalid date");
  const months = monthsBetween(aliyahDate, today);
  return aliyahWindows(aliyahDate).map((window) => {
    const status: AliyahStatus =
      today < window.start ? "upcoming" : today < window.end ? "active" : "ended";
    return {
      ...window,
      status,
      monthsSinceAliyah: today < aliyahDate ? -monthsBetween(today, aliyahDate) : months,
      endDate: window.end,
      lastDay: addDays(window.end, -1),
    };
  });
}

/** The credit points active on `today`, or 0 outside every window. */
export function aliyahCreditPoints(aliyahDate: string, today: string): number {
  const item = aliyahTimeline(aliyahDate, today).find(
    (window) => window.kind === "creditPoints" && window.status === "active",
  );
  return item?.points ?? 0;
}
