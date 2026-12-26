import "server-only";

import { NextResponse } from "next/server";
import { ApiError, handle } from "@/server/lib/api-error";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { getAppSettings } from "@/server/db/queries/settings";
import {
  deleteMemberBudget,
  listMemberBudgets,
  memberSpending,
  setMemberBudget,
} from "@/server/db/queries/member-budgets";
import { writeAudit } from "@/server/audit/audit";
import { israelToday } from "@/server/lib/date-utils";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function monthRange(month: string): { from: string; to: string } {
  const [year, value] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, value, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

function memberName(workspaceId: number, memberId: string): string {
  const members = getAppSettings(workspaceId).household.members;
  const member = members.find((row) => row.id === memberId);
  if (!member) throw new ApiError("unknown member", 400, "unknown_member");
  return member.name;
}

export const GET = handle("budgets/members", async (request: Request) => {
  requireOpsAdmin(request);
  const url = new URL(request.url);
  const workspaceId = getWorkspaceIdFromRequest(request);
  const memberId = url.searchParams.get("memberId") ?? "";
  const month = url.searchParams.get("month") ?? israelToday().slice(0, 7);
  if (!memberId) throw new ApiError("memberId is required", 400, "member_required");
  if (!MONTH.test(month)) throw new ApiError("month must be YYYY-MM", 400, "invalid_month");
  memberName(workspaceId, memberId);
  const { from, to } = monthRange(month);
  return NextResponse.json({
    memberId,
    month,
    rows: listMemberBudgets(workspaceId, memberId, from, to),
    totalSpent: memberSpending(workspaceId, memberId, from, to),
  });
});

export const POST = handle("budgets/members", async (request: Request) => {
  requireOpsAdmin(request);
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    memberId?: unknown;
    categoryId?: unknown;
    amount?: unknown;
  } | null;
  if (!body || typeof body.memberId !== "string" || !body.memberId)
    throw new ApiError("memberId is required", 400, "member_required");
  if (!Number.isSafeInteger(body.categoryId) || (body.categoryId as number) <= 0)
    throw new ApiError("invalid category", 400, "invalid_category");
  if (typeof body.amount !== "number" || !Number.isFinite(body.amount))
    throw new ApiError("invalid amount", 400, "invalid_amount");
  const name = memberName(workspaceId, body.memberId);
  try {
    setMemberBudget(workspaceId, body.memberId, body.categoryId as number, body.amount);
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : "invalid budget",
      400,
      "invalid_budget",
    );
  }
  await writeAudit({
    workspaceId,
    actor: "admin",
    action: "member_budget.set",
    entityType: "member_budgets",
    entityId: `${body.memberId}:${body.categoryId}`,
    after: { member: name, categoryId: body.categoryId, amount: body.amount },
  });
  return NextResponse.json({ success: true });
});

export const DELETE = handle("budgets/members", async (request: Request) => {
  requireOpsAdmin(request);
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    memberId?: unknown;
    categoryId?: unknown;
  } | null;
  if (!body || typeof body.memberId !== "string" || !body.memberId)
    throw new ApiError("memberId is required", 400, "member_required");
  if (!Number.isSafeInteger(body.categoryId) || (body.categoryId as number) <= 0)
    throw new ApiError("invalid category", 400, "invalid_category");
  const name = memberName(workspaceId, body.memberId);
  deleteMemberBudget(workspaceId, body.memberId, body.categoryId as number);
  await writeAudit({
    workspaceId,
    actor: "admin",
    action: "member_budget.clear",
    entityType: "member_budgets",
    entityId: `${body.memberId}:${body.categoryId}`,
    before: { member: name, categoryId: body.categoryId },
  });
  return NextResponse.json({ success: true });
});
