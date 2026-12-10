/**
 * Calendar heatmap: how much leaves the account on each day of a range, the daily load level and
 * the busiest days. A pure view over dated events (bills, renewals, planned spending), with the
 * source kept so the user can open the row that caused the load.
 */
import { addDays, daysBetween } from "./dates";
import type { CalendarEvent } from "./calendar";

export interface HeatCell {
  date: string;
  count: number;
  amount: number;
  /** 0 = nothing, 4 = the heaviest day in the range. */
  level: 0 | 1 | 2 | 3 | 4;
  events: CalendarEvent[];
}

export interface Heatmap {
  from: string;
  to: string;
  cells: HeatCell[];
  maxAmount: number;
  maxCount: number;
  busiest: HeatCell[];
}

const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** Bucket events per day; a day's amount is the sum of the event amounts that exist. */
export function calendarHeatmap(events: CalendarEvent[], from: string, to: string): Heatmap {
  if (from > to) [from, to] = [to, from];
  const days = Math.max(0, daysBetween(from, to));
  if (days > 366 * 3) return empty(from, to);
  const byDay = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    if (event.date < from || event.date > to) continue;
    const list = byDay.get(event.date) ?? [];
    list.push(event);
    byDay.set(event.date, list);
  }
  const cells: HeatCell[] = [];
  for (let index = 0; index <= days; index++) {
    const date = addDays(from, index);
    const dayEvents = byDay.get(date) ?? [];
    cells.push({
      date,
      count: dayEvents.length,
      amount: round2(dayEvents.reduce((sum, event) => sum + positive(event.amount ?? 0), 0)),
      level: 0,
      events: dayEvents,
    });
  }
  const maxAmount = Math.max(0, ...cells.map((cell) => cell.amount));
  const maxCount = Math.max(0, ...cells.map((cell) => cell.count));
  for (const cell of cells) cell.level = levelOf(cell, maxAmount, maxCount);
  return {
    from,
    to,
    cells,
    maxAmount,
    maxCount,
    busiest: [...cells]
      .filter((cell) => cell.count > 0)
      .sort((a, b) => b.amount - a.amount || b.count - a.count || a.date.localeCompare(b.date))
      .slice(0, 5),
  };
}

function levelOf(cell: HeatCell, maxAmount: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (cell.count === 0) return 0;
  const share = Math.max(
    maxAmount > 0 ? cell.amount / maxAmount : 0,
    maxCount > 0 ? cell.count / maxCount : 0,
  );
  if (share >= 0.75) return 4;
  if (share >= 0.5) return 3;
  if (share >= 0.25) return 2;
  return 1;
}

function empty(from: string, to: string): Heatmap {
  return { from, to, cells: [], maxAmount: 0, maxCount: 0, busiest: [] };
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Weeks for the grid, Monday-first, padded at the ends so the UI only renders rows. */
export function heatmapWeeks(cells: HeatCell[]): (HeatCell | null)[][] {
  if (cells.length === 0) return [];
  const weeks: (HeatCell | null)[][] = [];
  let week: (HeatCell | null)[] = new Array(7).fill(null);
  const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  week[weekday(cells[0].date)] = cells[0];
  for (let index = 1; index < cells.length; index++) {
    const cell = cells[index];
    if (weekday(cell.date) === 0 && week.some((entry) => entry != null)) {
      weeks.push(week);
      week = new Array(7).fill(null);
    }
    week[weekday(cell.date)] = cell;
  }
  weeks.push(week);
  return weeks;
}

/** Daily average load and the share of days with anything scheduled. */
export function heatmapSummary(heatmap: Heatmap): {
  total: number;
  averageDaily: number;
  activeDays: number;
  activePct: number;
  busiestDate: string | null;
} {
  const total = round2(heatmap.cells.reduce((sum, cell) => sum + cell.amount, 0));
  const activeDays = heatmap.cells.filter((cell) => cell.count > 0).length;
  return {
    total,
    averageDaily: heatmap.cells.length ? round2(total / heatmap.cells.length) : 0,
    activeDays,
    activePct: heatmap.cells.length ? round2((activeDays / heatmap.cells.length) * 100) : 0,
    busiestDate: heatmap.busiest[0]?.date ?? null,
  };
}
