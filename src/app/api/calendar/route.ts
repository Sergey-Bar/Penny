import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { isISODate } from "@penny/core/dates";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { getCalendar } from "@/server/calendar/calendar";
import { addReminder, deleteReminder, type ReminderInput } from "@/server/calendar/reminders";
import { addDays, israelToday } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD — derived and custom events in one range. */
export const GET = handle("calendar", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const url = new URL(request.url);
  const today = israelToday();
  const from = url.searchParams.get("from") ?? today;
  const to = url.searchParams.get("to") ?? addDays(from, 90);
  if (!isISODate(from) || !isISODate(to) || to < from)
    return NextResponse.json(
      { error: "from/to must be YYYY-MM-DD and to >= from" },
      { status: 400 },
    );
  return NextResponse.json({
    from,
    to,
    events: await getCalendar(workspaceId, from, to, today),
  });
});

/** POST /api/calendar — a custom reminder; derived events are never stored. */
export const POST = handle("calendar", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as ReminderInput | null;
  if (!body) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const id = await addReminder(workspaceId, body);
  return NextResponse.json({ success: true, id }, { status: 201 });
});

/** DELETE /api/calendar?id=123 — remove a custom reminder. */
export const DELETE = handle("calendar", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const id = positiveIdString(new URL(request.url).searchParams.get("id"));
  if (id == null) return NextResponse.json({ error: "bad id" }, { status: 400 });
  return (await deleteReminder(workspaceId, id))
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
