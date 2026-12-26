import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { withWorkspace } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import type { CreditScore } from "@/lib/credit-score";
import { isCalendarDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export const GET = handle("credit-scores", async (request: Request) => {
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const client = requireV3Database();
  const rows = await withWorkspace(client, workspaceId, async (tx) =>
    tx.all<{ id: string; date: string; bureau: string | null; score: number; note: string | null }>(
      `SELECT id::text AS id, date::text AS date, bureau, score, COALESCE(note, '') AS note FROM credit_scores
       WHERE workspace_id = $1 ORDER BY date DESC, id DESC`,
      [workspaceId],
    ),
  );
  const scores: CreditScore[] = rows.map((row) => ({
    id: Number(row.id),
    date: row.date,
    bureau: row.bureau ?? "",
    score: row.score,
    note: row.note ?? "",
  }));
  return NextResponse.json({ scores });
});

/** Body: { date: YYYY-MM-DD, score: 0-1000, bureau?, note? }. */
export const POST = handle("credit-scores", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const date = isCalendarDate(body?.date) ? body.date : null;
  const score =
    typeof body?.score === "number"
      ? body.score
      : typeof body?.score === "string" && /^\d+$/.test(body.score.trim())
        ? Number(body.score.trim())
        : Number.NaN;
  if (!date || !Number.isInteger(score) || score < 0 || score > 1000)
    return NextResponse.json(
      { error: "a date and a whole score from 0 to 1000 are required" },
      { status: 400 },
    );
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const bureau = text(body?.bureau, 60);
  const note = text(body?.note, 200);
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const client = requireV3Database();
  const row = await withWorkspace(client, workspaceId, async (tx) =>
    tx.get<{ id: string }>(
      `INSERT INTO credit_scores (workspace_id, date, bureau, score, note)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text AS id`,
      [workspaceId, date, bureau, score, note],
    ),
  );
  return NextResponse.json({ id: Number(row?.id ?? 0), date, bureau, score, note });
});
