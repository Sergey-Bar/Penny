import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getManagedPersonFor, managedPersonReport } from "@/server/household/managed";
import { currentUser } from "@/server/lib/user-access";
import { israelToday } from "@/server/lib/date-utils";

export const dynamic = "force-dynamic";

/** GET /api/managed/[id]/report?from&to — the yearly income/expenses/balances CSV. */
export const GET = handle(
  "managed/[id]/report",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id: raw } = await params;
    const id = Number(raw);
    const person = Number.isInteger(id)
      ? await getManagedPersonFor(id, currentUser(request))
      : null;
    if (!person) return NextResponse.json({ error: "not found" }, { status: 404 });
    const { searchParams } = new URL(request.url);
    const year = israelToday().slice(0, 4);
    const from = searchParams.get("from") ?? `${year}-01-01`;
    const to = searchParams.get("to") ?? `${year}-12-31`;
    // Both go into the Content-Disposition filename.
    const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!isDate(from) || !isDate(to))
      return NextResponse.json({ error: "from and to must be YYYY-MM-DD" }, { status: 400 });
    const report = await managedPersonReport(person, from, to);
    return new NextResponse(report.csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="managed-${person.id}-${from}-${to}.csv"`,
      },
    });
  },
);
