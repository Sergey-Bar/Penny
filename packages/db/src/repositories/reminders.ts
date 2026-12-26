import { withWorkspace, type SqlClient } from "../client";

export type ReminderKind = "custom" | "deadline" | "renewal" | "bill" | "goal" | "document";

export interface CalendarReminder {
  id: number;
  title: string;
  date: string;
  end_date: string | null;
  kind: ReminderKind;
  notes: string | null;
}

export interface CalendarReminderInput {
  title: string;
  date: string;
  endDate: string | null;
  kind: ReminderKind;
  notes: string | null;
}

export async function addCalendarReminder(
  client: SqlClient,
  workspaceId: string,
  input: CalendarReminderInput,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO calendar_reminders (workspace_id, title, date, end_date, kind, notes)
       VALUES ($1, $2, $3::date, $4::date, $5, $6)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.title,
        input.date,
        input.endDate,
        input.kind,
        input.notes,
      ],
    );
    if (!row) throw new Error("[reminders] insert returned no id");
    return Number(row.id);
  });
}

export async function deleteCalendarReminder(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      "DELETE FROM calendar_reminders WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function listCalendarReminders(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<CalendarReminder[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      title: string;
      date: string;
      end_date: string | null;
      kind: ReminderKind;
      notes: string | null;
    }>(
      `SELECT id::text AS id, title, date::text AS date, end_date::text AS end_date, kind, notes
         FROM calendar_reminders
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
        ORDER BY date, title`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      title: row.title,
      date: row.date,
      end_date: row.end_date,
      kind: row.kind,
      notes: row.notes,
    }));
  });
}
