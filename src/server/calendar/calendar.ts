import { uiText } from "@/content/ui-text";
import "server-only";

import { getDb } from "../db/index";
import { listInsurance } from "../db/queries/insurance";
import { listPeriodic } from "../db/queries/periodic";
import { listGoals } from "../db/queries/plan";
import { plannedPayload } from "../db/queries/planned";
import { eventsInRange, type CalendarEvent } from "@/lib/calendar";
import { renewalDay } from "@/lib/insurance";
import { israelToday } from "@/lib/dates";
import { businessDeadlines } from "../business/vat";
import { getTaxPack } from "../tax/packs";
import { loadPensionHoldings } from "../pension/holdings";
import { studyFundLiquidityDate } from "@/lib/pension-overview";
import { getAppSettings } from "../db/queries/settings";
import { aliyahTimeline } from "@/lib/aliyah-timeline";

interface ReminderRow {
  id: number;
  title: string;
  date: string;
  end_date: string | null;
  kind: CalendarEvent["kind"];
  notes: string | null;
}

/**
 * Bills, renewals, goals, planned purchases and custom reminders in one range.
 * Everything except custom reminders is derived from the source row, so edits never drift.
 */
export function getCalendar(
  workspaceId: number,
  from: string,
  to: string,
  today = israelToday(),
): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  for (const bill of listPeriodic(workspaceId)) {
    if (!bill.nextDue) continue;
    events.push({
      id: `periodic:${bill.id}`,
      date: bill.nextDue.length === 7 ? `${bill.nextDue}-01` : bill.nextDue,
      title: bill.name,
      kind: "bill",
      source: "periodic",
      sourceId: bill.id,
      amount: bill.amount,
      href: "/periodic",
      confidence: 1,
      asOf: today,
    });
  }

  for (const item of plannedPayload(workspaceId, today).items) {
    if (item.status !== "planned") continue;
    const date = item.nextPayment?.chargeDate ?? item.date;
    if (!date) continue;
    events.push({
      id: `planned:${item.id}`,
      date,
      title: item.description,
      kind: "planned",
      source: "planned",
      sourceId: item.id,
      amount: item.amount,
      href: "/planned",
      confidence: 1,
      asOf: today,
    });
  }

  for (const policy of listInsurance(workspaceId).policies) {
    const date = renewalDay(policy);
    if (!date) continue;
    events.push({
      id: `insurance:${policy.id}`,
      date,
      title: policy.name,
      kind: "renewal",
      source: "insurance",
      sourceId: policy.id,
      amount: policy.monthlyPremium,
      href: "/insurance",
      confidence: 1,
      asOf: today,
    });
    if (policy.endDate && policy.endDate !== date) {
      events.push({
        id: `insurance-end:${policy.id}`,
        date: policy.endDate,
        title: `${policy.name} — ${policy.endDate}`,
        kind: "renewal",
        source: "insurance_end",
        sourceId: policy.id,
        href: "/insurance",
        confidence: 1,
        asOf: today,
      });
    }
  }

  const taxPack = getTaxPack(Number(today.slice(0, 4)));
  if (taxPack) {
    for (const deadline of taxPack.taxDeadlines) {
      events.push({
        id: `tax:${deadline.date}:${deadline.kind}`,
        date: deadline.date,
        title: deadline.label,
        kind: "deadline",
        source: "tax_pack",
        amount: null,
        href: "/more",
        confidence: 1,
        asOf: taxPack.checkedAt,
      });
    }
  }
  for (const deadline of businessDeadlines(workspaceId, today, 400)) {
    events.push({
      id: `business:${deadline.kind}:${deadline.date}`,
      date: deadline.date,
      title: deadline.label,
      kind: "deadline",
      source: "business",
      amount: null,
      href: "/business",
      confidence: 1,
      asOf: deadline.checkedAt,
    });
  }

  for (const goal of listGoals(workspaceId)) {
    if (!goal.targetDate) continue;
    events.push({
      id: `goal:${goal.id}`,
      date: goal.targetDate.length === 7 ? `${goal.targetDate}-01` : goal.targetDate,
      title: goal.name,
      kind: "goal",
      source: "goal",
      sourceId: goal.id,
      amount: goal.targetAmount,
      href: "/household",
      confidence: 1,
      asOf: today,
    });
  }

  for (const fund of loadPensionHoldings(workspaceId)) {
    const date = studyFundLiquidityDate(fund);
    if (!date) continue;
    events.push({
      id: `pension-liquidity:${fund.assetId}`,
      date,
      title: fund.name,
      kind: "renewal",
      source: "pension_liquidity",
      sourceId: fund.assetId,
      amount: fund.balance,
      href: "/investments",
      confidence: 1,
      asOf: fund.reportAsOf ?? today,
    });
  }

  const settings = getAppSettings(workspaceId);
  if (settings.household.aliyahDate) {
    for (const item of aliyahTimeline(settings.household.aliyahDate, today)) {
      events.push({
        id: `aliyah:${item.id}`,
        date: item.lastDay,
        title: uiText(item.label, settings.language),
        kind: "deadline",
        source: "aliyah",
        amount: null,
        href: "/life",
        confidence: 1,
        asOf: today,
      });
    }
  }

  const reminders = getDb()
    .prepare(
      `SELECT id, title, date, end_date, kind, notes
       FROM calendar_reminders
       WHERE workspace_id = ?
         AND date <= ?
         AND COALESCE(NULLIF(end_date, ''), date) >= ?
       ORDER BY date, title`,
    )
    .all(workspaceId, to, from) as ReminderRow[];
  for (const reminder of reminders) {
    events.push({
      id: `custom:${reminder.id}`,
      date: reminder.date,
      endDate: reminder.end_date,
      title: reminder.title,
      kind: "custom",
      source: "calendar_reminders",
      sourceId: reminder.id,
      notes: reminder.notes,
      href: "/calendar",
      confidence: 1,
      asOf: today,
    });
  }

  return eventsInRange(events, { from, to });
}
