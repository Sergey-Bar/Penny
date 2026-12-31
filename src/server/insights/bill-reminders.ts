import "server-only";
import { getWorkspaceSetting as getWorkspaceSettingPg } from "@penny/db";
import { v3Database } from "@/server/v3/db";
import { getWorkspaceSetting as getWorkspaceSettingSqlite } from "@/server/db/queries/settings";
import { listCommitments } from "@/server/db/queries/financial-control";
import { listCommitments as listCommitmentsLegacy } from "@/server/db/queries/financial-control-legacy";
import { commitmentDates } from "@/lib/financial-control";
import { chargesBetween } from "@/lib/balance-forecast";
import { dueReminders, type BillReminder, type ExpectedBill } from "@/lib/bill-reminders";
import { addDays } from "../lib/date-utils";
import { loadInsights } from "./data";

async function billReminderDays(ws: number): Promise<number> {
  const client = v3Database();
  const raw = client
    ? await getWorkspaceSettingPg(client, String(ws), "bill_reminder_days")
    : getWorkspaceSettingSqlite(ws, "bill_reminder_days");
  const n = Number(raw ?? "2");
  return Number.isInteger(n) && n >= 0 && n <= 14 ? n : 2;
}

/** Recurring charges and commitments expected within the workspace's reminder window. */
export async function billReminders(ws: number, today: string): Promise<BillReminder[]> {
  const days = await billReminderDays(ws);
  if (days <= 0) return [];
  const to = addDays(today, days);
  const commitments = v3Database() ? await listCommitments(ws) : listCommitmentsLegacy(ws);
  const insights = await loadInsights(ws, today);
  // A commitment that tracks a detected series replaces it.
  const tracked = new Set(commitments.map((c) => c.seriesKey).filter(Boolean));
  const bills: ExpectedBill[] = [
    ...insights.series
      .filter(
        (s) => s.status === "suggested" && !tracked.has(`${s.account}|${s.merchant}|${s.currency}`),
      )
      .flatMap((s) =>
        chargesBetween(s.cadence, s.lastDate, today, to).map((date) => ({
          source: `s:${s.account}|${s.merchant}|${s.currency}`,
          name: s.merchant,
          amount: Math.abs(s.expectedAmount),
          date,
        })),
      ),
    ...commitments.flatMap((c) =>
      commitmentDates(c, today, to).map((date) => ({
        source: `c:${c.id}`,
        name: c.name,
        amount: Math.abs(c.amount),
        date,
      })),
    ),
  ];
  return dueReminders(bills, today, days);
}
