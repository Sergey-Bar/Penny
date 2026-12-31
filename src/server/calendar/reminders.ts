import "server-only";

import {
  addCalendarReminder,
  deleteCalendarReminder,
  listCalendarReminders,
  type CalendarReminder,
  type CalendarReminderInput,
  type ReminderKind,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { getDb } from "@/server/db";

export interface ReminderInput {
  title: string;
  date: string;
  endDate?: string | null;
  kind?: ReminderKind;
  notes?: string | null;
}

export type { CalendarReminder, ReminderKind };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ["custom", "deadline", "renewal", "bill", "goal", "document"] as const;

const validDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !DAY.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
};

export async function addReminder(workspaceId: number, input: ReminderInput): Promise<number> {
  if (!validDay(input.date)) throw new ApiError("date must be YYYY-MM-DD", 400, "badDate");
  if (input.endDate && !validDay(input.endDate))
    throw new ApiError("endDate must be YYYY-MM-DD", 400, "badDate");
  if (input.endDate && input.endDate < input.date)
    throw new ApiError("endDate cannot be before date", 400, "badDate");
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 120) : "";
  if (!title) throw new ApiError("title is required", 400, "badTitle");
  const notes = typeof input.notes === "string" ? input.notes.slice(0, 2000) : null;
  const kind = KINDS.includes(input.kind ?? "custom") ? (input.kind ?? "custom") : "custom";
  const reminder: CalendarReminderInput = {
    title,
    date: input.date,
    endDate: input.endDate ?? null,
    kind,
    notes,
  };
  if (!v3Database()) {
    return Number(
      getDb()
        .prepare(
          `INSERT INTO calendar_reminders (workspace_id, title, date, end_date, kind, notes)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(workspaceId, title, input.date, input.endDate ?? null, kind, notes).lastInsertRowid,
    );
  }
  return addCalendarReminder(requireV3Database(), String(workspaceId), reminder);
}

export async function deleteReminder(workspaceId: number, id: number): Promise<boolean> {
  if (!v3Database()) {
    return (
      getDb()
        .prepare("DELETE FROM calendar_reminders WHERE workspace_id = ? AND id = ?")
        .run(workspaceId, id).changes > 0
    );
  }
  return deleteCalendarReminder(requireV3Database(), String(workspaceId), id);
}

export async function listReminders(
  workspaceId: number,
  from: string,
  to: string,
): Promise<CalendarReminder[]> {
  if (!v3Database()) {
    const rows = getDb()
      .prepare(
        `SELECT id, title, date, end_date, kind, notes
           FROM calendar_reminders
          WHERE workspace_id = ? AND date <= ?
            AND COALESCE(NULLIF(end_date, ''), date) >= ?
          ORDER BY date, title`,
      )
      .all(workspaceId, to, from) as {
      id: number;
      title: string;
      date: string;
      end_date: string | null;
      kind: ReminderKind;
      notes: string | null;
    }[];
    return rows.map((row) => ({ ...row }));
  }
  return listCalendarReminders(requireV3Database(), String(workspaceId), from, to);
}
