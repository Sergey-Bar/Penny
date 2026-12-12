import type { ActivitySnapshot, DashboardSummary, HomePayload, OverviewPayload } from "../types";
import { fetchJSON } from "./core";

export function getSummary(params: {
  /** Omit both endpoints for the calendar month containing today. */
  from?: string;
  to?: string;
  /** "budget" opts a labelled budget screen into the workspace period; default is calendar. */
  basis?: "calendar" | "budget";
  months?: number;
  /** Household member id or "shared": that member's spend only. */
  owner?: string;
}) {
  const searchParams = new URLSearchParams();
  if (params.from) searchParams.set("from", params.from);
  if (params.to) searchParams.set("to", params.to);
  if (params.basis) searchParams.set("basis", params.basis);
  if (params.months) searchParams.set("months", String(params.months));
  if (params.owner) searchParams.set("owner", params.owner);
  const query = searchParams.size ? `?${searchParams}` : "";
  return fetchJSON<DashboardSummary>(`/api/summary${query}`);
}

export function getOverview(period: string, offset: number) {
  return fetchJSON<OverviewPayload>(`/api/overview?period=${period}&offset=${offset}`);
}

export function getBalanceForecast() {
  return fetchJSON<{
    forecast: import("../balance-forecast").BalanceForecast | null;
    accounts: import("../balance-forecast").BalanceForecastPayload | null;
  }>(`/api/balance-forecast`);
}

/** Pins a card's statement to the bank account that pays it; null clears the choice. */
export function setCardBankLink(card: string, bank: string | null) {
  return fetchJSON<{ success: boolean }>(`/api/balance-forecast`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ card, bank }),
  });
}

export function getCashAhead() {
  return fetchJSON<import("../cash-ahead").CashAhead>(`/api/cash-ahead`);
}

export function addCalendarReminder(body: {
  title: string;
  date: string;
  endDate?: string | null;
  kind?: "custom" | "deadline" | "renewal" | "bill" | "goal" | "document";
  notes?: string | null;
}) {
  return fetchJSON<{ success: boolean; id: number }>(`/api/calendar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteCalendarReminder(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/calendar?id=${id}`, { method: "DELETE" });
}

export function getCalendar(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.size ? `?${params.toString()}` : "";
  return fetchJSON<{
    from: string;
    to: string;
    events: import("../calendar").CalendarEvent[];
  }>(`/api/calendar${query}`);
}

/** `owner` (a household member id or "shared") scopes the spend and cash figures to that member. */
export function getHome(owner?: string, month?: string) {
  const sp = new URLSearchParams();
  if (owner) sp.set("owner", owner);
  if (month) sp.set("month", month);
  return fetchJSON<HomePayload>(`/api/home${sp.size ? `?${sp}` : ""}`);
}

export function getNotifications() {
  return fetchJSON<{ items: import("../notifications").AppNotification[] }>(`/api/notifications`);
}

export function getActivity() {
  return fetchJSON<ActivitySnapshot>(`/api/activity`);
}
