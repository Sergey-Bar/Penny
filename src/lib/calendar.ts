type CalendarKind = "bill" | "renewal" | "deadline" | "goal" | "planned" | "custom";

export interface CalendarEvent {
  id: string;
  date: string;
  endDate?: string | null;
  title: string;
  kind: CalendarKind;
  source: string;
  sourceId?: number | null;
  amount?: number | null;
  href?: string | null;
  notes?: string | null;
  confidence: number;
  asOf: string;
}

export interface CalendarRange {
  from: string;
  to: string;
}

/** Inclusive on both ends; YYYY-MM-DD strings compare correctly. Multi-day events overlap too. */
export function eventsInRange(events: CalendarEvent[], range: CalendarRange): CalendarEvent[] {
  return events
    .filter((event) => {
      const end = event.endDate && event.endDate >= event.date ? event.endDate : event.date;
      return event.date <= range.to && end >= range.from;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
