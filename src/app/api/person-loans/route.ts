import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";
import {
  parsePersonLoanEventInput,
  parsePersonLoanInput,
  personLoanTotals,
} from "@/lib/person-loans";
import {
  addPersonLoanEvent,
  createPersonLoan,
  deletePersonLoan,
  deletePersonLoanEvent,
  listPersonLoans,
  updatePersonLoan,
} from "@/server/db/queries/person-loans";

export const dynamic = "force-dynamic";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
const payload = (workspaceId: number) => {
  const loans = listPersonLoans(workspaceId);
  return { loans, totals: personLoanTotals(loans) };
};

export const GET = handle("person-loans", async (request: Request) => {
  return NextResponse.json(payload(getWorkspaceIdFromRequest(request)));
});

/** Body: { loan } to add a loan, or { event } to add a repayment/forgiveness. */
export const POST = handle("person-loans", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return bad("invalid body");
  const { loan, event } = body as { loan?: unknown; event?: unknown };
  if (event !== undefined) {
    const parsed = parsePersonLoanEventInput(event);
    if (typeof parsed === "string") return bad(parsed);
    if (addPersonLoanEvent(workspaceId, parsed) == null)
      return NextResponse.json({ error: "loan not found" }, { status: 404 });
    return NextResponse.json(payload(workspaceId));
  }
  const parsed = parsePersonLoanInput(loan);
  if (typeof parsed === "string") return bad(parsed);
  createPersonLoan(workspaceId, parsed);
  return NextResponse.json(payload(workspaceId));
});

/** Body: { loan: { id, ...fields } } — edits the loan, not its events. */
export const PATCH = handle("person-loans", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = await request.json().catch(() => null);
  const raw = (body as { loan?: unknown } | null)?.loan;
  const id = safePositiveInt((raw as { id?: unknown } | null)?.id);
  if (id == null) return bad("loan id is required");
  const parsed = parsePersonLoanInput(raw);
  if (typeof parsed === "string") return bad(parsed);
  if (!updatePersonLoan(workspaceId, id, parsed))
    return NextResponse.json({ error: "loan not found" }, { status: 404 });
  return NextResponse.json(payload(workspaceId));
});

/** ?id=loan id or ?eventId=event id. Deleting a loan removes its events. */
export const DELETE = handle("person-loans", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const q = new URL(request.url).searchParams;
  const eventId = safePositiveInt(q.get("eventId"));
  if (eventId != null) {
    if (!deletePersonLoanEvent(workspaceId, eventId))
      return NextResponse.json({ error: "event not found" }, { status: 404 });
    return NextResponse.json(payload(workspaceId));
  }
  const id = safePositiveInt(q.get("id"));
  if (id == null) return bad("id or eventId is required");
  if (!deletePersonLoan(workspaceId, id))
    return NextResponse.json({ error: "loan not found" }, { status: 404 });
  return NextResponse.json(payload(workspaceId));
});
