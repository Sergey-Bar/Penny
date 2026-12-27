import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { withWorkspace } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { israelToday } from "@/lib/dates";
import { requireV3Database } from "@/server/v3/db";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { explainChange } from "@/lib/spend-change";

export const dynamic = "force-dynamic";

const pad = (n: number) => String(n).padStart(2, "0");
/** The same days (1st to `day`) of the month `back` months before y-m, clamped to that month's length. */
function window(y: number, m: number, day: number, back: number): [string, string] {
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const ym = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  return [`${ym}-01`, `${ym}-${pad(Math.min(day, last))}`];
}

/** ?compare=month (default) or year: this month so far against the same days of last month, or of this month last year. */
export const GET = handle("spend-change", async (request: Request) => {
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const compare = new URL(request.url).searchParams.get("compare") === "year" ? "year" : "month";
  const today = israelToday();
  const [y, m, day] = today.split("-").map(Number);
  const now = window(y, m, day, 0);
  const before = window(y, m, day, compare === "year" ? 12 : 1);
  const client = requireV3Database();
  const rowsRaw = await withWorkspace(client, workspaceId, async (tx) =>
    tx.all<{ date: string; description: string; amount: string | number }>(
      `SELECT date::text AS date, description, -charged_amount AS amount FROM transactions
       WHERE workspace_id = $1 AND kind = 'expense' AND status = 'completed' AND is_excluded = false
         AND flow_type IN ('expense', 'refund') AND date >= $2 AND date <= $3`,
      [workspaceId, before[0], now[1]],
    ),
  );
  // Grouped by the normalized merchant; shown with the name as it most often appears.
  const names = new Map<string, Map<string, number>>();
  const pick = (range: [string, string]) =>
    rowsRaw
      .filter((row) => {
        const date = String(row.date ?? "");
        return date >= range[0] && date <= range[1];
      })
      .map((r) => {
        const description = String(r.description ?? "");
        const amount = Math.abs(Number(r.amount) || 0);
        const key = normalizeMerchant(description) || description;
        const seen = names.get(key) ?? new Map<string, number>();
        seen.set(description, (seen.get(description) ?? 0) + 1);
        names.set(key, seen);
        return { merchant: key, amount };
      });
  const result = explainChange(pick(before), pick(now));
  const display = (key: string) =>
    [...(names.get(key) ?? new Map([[key, 1]]))].sort((a, b) => b[1] - a[1])[0][0];
  return NextResponse.json({
    compare,
    now: { from: now[0], to: now[1], total: result.now },
    before: { from: before[0], to: before[1], total: result.before },
    change: result.change,
    hasHistory: result.before > 0,
    drivers: result.drivers.map((d) => ({ ...d, merchant: display(d.merchant) })),
  });
});
