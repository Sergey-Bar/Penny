import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { isISODate } from "@penny/core/dates";
import { NextResponse } from "next/server";
import { currentUser } from "@/server/lib/user-access";
import {
  getManagedPersonFor,
  managedPersonReminder,
  updateManagedPerson,
} from "@/server/household/managed";
import { israelToday } from "@/server/lib/date-utils";

export const dynamic = "force-dynamic";

function dateError(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  return typeof value === "string" && isISODate(value) ? null : `${field} must be YYYY-MM-DD`;
}

const idOf = async (params: Promise<{ id: string }>) => {
  const { id } = await params;
  return positiveIdString(id);
};

export const GET = handle(
  "managed/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const person = await getManagedPersonFor(id, currentUser(request));
    if (!person) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ person, reminder: managedPersonReminder(person, israelToday()) });
  },
);

export const PATCH = handle(
  "managed/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = await idOf(params);
    if (!id) return NextResponse.json({ error: "bad id" }, { status: 400 });
    if (!(await getManagedPersonFor(id, currentUser(request))))
      return NextResponse.json({ error: "not found" }, { status: 404 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const invalidDate =
      dateError(body?.poaDate, "poaDate") ?? dateError(body?.reviewDate, "reviewDate");
    if (invalidDate) return NextResponse.json({ error: invalidDate }, { status: 400 });
    const role = body?.guardianRole;
    const status = body?.poaStatus;
    const person = await updateManagedPerson(id, {
      guardianRole:
        role === "viewer" || role === "editor" || role === "guardian" ? role : undefined,
      poaDate:
        body?.poaDate === null
          ? null
          : typeof body?.poaDate === "string"
            ? body.poaDate
            : undefined,
      poaStatus:
        status === "none" || status === "active" || status === "expired" || status === "pending"
          ? status
          : undefined,
      reviewDate:
        body?.reviewDate === null
          ? null
          : typeof body?.reviewDate === "string"
            ? body.reviewDate
            : undefined,
      notes: typeof body?.notes === "string" ? body.notes : undefined,
    });
    return person
      ? NextResponse.json({ person })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
