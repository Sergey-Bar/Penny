import { handle } from "@/server/lib/api-error";
import { safePositiveInt } from "@/server/lib/api-input";
import { addDays, israelToday } from "@/server/lib/date-utils";
import { NextResponse } from "next/server";
import {
  deleteCashExpense,
  getWalletRows,
  insertCashExpense,
} from "@/server/db/queries/transactions";
import { getAppSettings } from "@/server/db/queries/settings";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { isValidOwner, walletBalance, WALLET_DAYS } from "@/lib/tags";

const today = () => israelToday();

/** Cash wallet over the last WALLET_DAYS days. */
export const GET = handle("transactions/cash", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const from = addDays(today(), -WALLET_DAYS);
  return NextResponse.json({
    days: WALLET_DAYS,
    ...walletBalance(getWalletRows(workspaceId, from)),
  });
});

/** Logs cash spending: { amount > 0, description?, owner? }. */
export const POST = handle("transactions/cash", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = ((await request.json().catch(() => null)) ?? {}) as {
    amount?: unknown;
    description?: unknown;
    owner?: unknown;
  };
  const amount = body.amount;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1e7) {
    return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
  }
  const description =
    typeof body.description === "string" ? body.description.trim().slice(0, 80) : "";
  let owner: string | null = null;
  if (body.owner != null) {
    if (
      !isValidOwner(
        body.owner,
        getAppSettings(workspaceId).household.members.map((m) => m.id),
      )
    ) {
      return NextResponse.json({ error: "invalid owner" }, { status: 400 });
    }
    owner = body.owner;
  }
  const id = insertCashExpense(
    workspaceId,
    Math.round(amount * 100) / 100,
    description || "מזומן",
    today(),
    owner,
  );
  return NextResponse.json({ id });
});

/** Undo for a logged cash expense: ?id=. Only removes rows created here (provider 'cash'). */
export const DELETE = handle("transactions/cash", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const id = safePositiveInt(new URL(request.url).searchParams.get("id"));
  if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
  return deleteCashExpense(workspaceId, id)
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
