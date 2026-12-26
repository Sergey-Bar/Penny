import { handle } from "@/server/lib/api-error";
import { isISODate } from "@penny/core/dates";
import { NextResponse } from "next/server";
import { currentUser } from "@/server/lib/user-access";
import { requestAccessEnabled } from "@/server/lib/auth-headers";
import {
  createManagedPerson,
  listManagedPersons,
  managedGuardianScope,
  managedPersonReminder,
} from "@/server/household/managed";
import { israelToday } from "@/server/lib/date-utils";

export const dynamic = "force-dynamic";

function dateError(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  return typeof value === "string" && isISODate(value) ? null : `${field} must be YYYY-MM-DD`;
}

export const GET = handle("managed", async (request: Request) => {
  const user = currentUser(request);
  const people = await listManagedPersons(await managedGuardianScope(user));
  return NextResponse.json({
    people: people.map((person) => ({
      ...person,
      reminder: managedPersonReminder(person, israelToday()),
    })),
  });
});

export const POST = handle("managed", async (request: Request) => {
  const user = currentUser(request);
  // Each managed person gets a workspace of their own, and creating workspaces is for admins.
  if (requestAccessEnabled(request) && !user?.isAdmin)
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const personName = typeof body?.personName === "string" ? body.personName : "";
  if (!personName.trim())
    return NextResponse.json({ error: "personName is required" }, { status: 400 });
  const invalidDate =
    dateError(body?.poaDate, "poaDate") ?? dateError(body?.reviewDate, "reviewDate");
  if (invalidDate) return NextResponse.json({ error: invalidDate }, { status: 400 });
  const role = body?.guardianRole;
  const poaStatus = body?.poaStatus;
  const person = await createManagedPerson({
    personName,
    guardianUserId: user?.id ?? null,
    guardianRole: role === "viewer" || role === "editor" ? role : "guardian",
    poaDate: typeof body?.poaDate === "string" ? body.poaDate : null,
    poaStatus:
      poaStatus === "none" ||
      poaStatus === "active" ||
      poaStatus === "expired" ||
      poaStatus === "pending"
        ? poaStatus
        : "pending",
    reviewDate: typeof body?.reviewDate === "string" ? body.reviewDate : null,
    notes: typeof body?.notes === "string" ? body.notes : null,
  });
  return NextResponse.json({ person }, { status: 201 });
});
