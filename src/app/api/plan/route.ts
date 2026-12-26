import { handle } from "@/server/lib/api-error";
import { israelNoon, israelToday } from "@/server/lib/date-utils";
import { NextResponse } from "next/server";
import {
  GOAL_COLORS,
  defaultHomeStyle,
  goalReachMonth,
  HOME_STYLES,
  keepHomeStyle,
  parsePlan,
  type FinancialPlan,
} from "@/lib/plan";
import {
  deleteManualNetWorth,
  deletePlanRow,
  getPlanView,
  getProfile,
  getWorkspaceSetting,
  listPlanGoals,
  listPlanPolicies,
  saveManualNetWorth,
  savePlanView,
  setWorkspaceSetting,
  upsertPlanGoal,
  upsertPlanPolicy,
  workspaceHasTransactions,
  type SqlClient,
} from "@penny/db";
import { goalPace, goalProgress, setGoalAccountShares } from "@/server/db/queries/goal-accounts";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { isISODate } from "@/lib/finance-period";
import { POLICY_KINDS, type PlanPayload } from "@/lib/types";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { parseTrip, tripTotal } from "@/lib/trip";

// Pure view prefs: each profile keeps its own; the household plan's values are the default until it picks.
type View = Pick<FinancialPlan, "simpleMode" | "razeMode" | "wheelPaging" | "homeStyle">;
const viewOf = (p: FinancialPlan): View => ({
  simpleMode: p.simpleMode,
  razeMode: p.razeMode,
  wheelPaging: p.wheelPaging,
  homeStyle: p.homeStyle,
});

async function profileView(
  client: SqlClient,
  request: Request,
  ws: number,
): Promise<{ key: string; view: Partial<View> } | null> {
  const id = Number(request.headers.get("x-profile-id"));
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const p = await getProfile(client, String(ws), id);
  if (!p || p.workspaceId !== ws) return null;
  const raw = await getPlanView(client, String(ws), `p${p.id}`);
  return { key: `p${p.id}`, view: raw ? (JSON.parse(raw) as Partial<View>) : {} };
}

async function writePlan(client: SqlClient, ws: number, plan: FinancialPlan): Promise<void> {
  // Keep the legacy monthStartDay and the explicit schedule's anchor day in sync: a caller that
  // only changes the old field (onboarding, older clients) must not be overridden by a stale
  // schedule, and a caller that changes the schedule must not leave the old field behind.
  const next: FinancialPlan = { ...plan, budgetSchedule: { ...plan.budgetSchedule } };
  try {
    const raw = await getWorkspaceSetting(client, String(ws), "financial_plan");
    if (raw) {
      const previous = parsePlan(JSON.parse(raw));
      const monthChanged = next.monthStartDay !== previous.monthStartDay;
      const scheduleChanged = next.budgetSchedule.anchorDay !== previous.budgetSchedule.anchorDay;
      if (next.budgetSchedule.kind === "monthly") {
        if (monthChanged && !scheduleChanged) next.budgetSchedule.anchorDay = next.monthStartDay;
        else if (scheduleChanged) next.monthStartDay = next.budgetSchedule.anchorDay;
      } else if (monthChanged) {
        next.budgetSchedule.anchorDay = next.monthStartDay;
      }
    }
  } catch {
    // An unparseable previous blob has nothing to reconcile.
  }
  await setWorkspaceSetting(client, String(ws), "financial_plan", JSON.stringify(next));
}

async function readPlan(client: SqlClient, ws: number): Promise<FinancialPlan> {
  const raw = await getWorkspaceSetting(client, String(ws), "financial_plan");
  let stored: unknown = {};
  let corrupt = false;
  try {
    stored = raw ? JSON.parse(raw) : {};
  } catch {
    corrupt = true;
  }
  const plan = parsePlan(stored);
  const has = (HOME_STYLES as readonly unknown[]).includes(
    (stored as { homeStyle?: unknown } | null)?.homeStyle,
  );
  if (has || corrupt) return plan; // never overwrite an unparseable blob
  // Write-once: the first read decides, so a user who later onboards or adds data keeps the style they were given.
  const hasTx = await workspaceHasTransactions(client, String(ws));
  plan.homeStyle = defaultHomeStyle(plan.profile.onboarded, hasTx);
  await writePlan(client, ws, plan);
  return plan;
}

/** The household plan as this profile sees it. */
async function planFor(client: SqlClient, request: Request, ws: number): Promise<FinancialPlan> {
  const plan = await readPlan(client, ws);
  const own = await profileView(client, request, ws);
  return own ? { ...plan, ...viewOf(parsePlan({ ...plan, ...own.view })) } : plan;
}

export const dynamic = "force-dynamic";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
const amount = (v: unknown) => {
  const n = finiteNumber(v);
  return n != null && n >= 0 && n < 1e10 ? n : null;
};

export const GET = handle("plan", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const client = v3Database();
  if (!client) {
    const payload: PlanPayload = { plan: parsePlan({}), goals: [], policies: [] };
    return NextResponse.json(payload);
  }
  const plan = await planFor(client, request, ws);
  const goals = await listPlanGoals(client, String(ws));
  const policies = await listPlanPolicies(client, String(ws));
  const payload: PlanPayload = {
    plan,
    goals: await Promise.all(
      goals.map(async (goal) => {
        const progress = await goalProgress(ws, {
          id: goal.id,
          targetAmount: goal.targetAmount,
        });
        return {
          ...goal,
          accountShares: progress.accounts,
          progress: {
            savedByShares: progress.savedByShares,
            progressPct: progress.progressPct,
            asOf: progress.asOf,
          },
          pace: await goalPace(ws, goal.id, israelToday()),
        };
      }),
    ),
    policies,
  };
  return NextResponse.json(payload);
});

/** Body: { plan } — replaces the plan settings. */
export const PUT = handle("plan", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const body = await request.json().catch(() => null);
  if (!body?.plan) return bad("plan is required");
  const plan = parsePlan(body.plan);
  const client = requireV3Database();
  const stored = await readPlan(client, ws);
  const own = await profileView(client, request, ws);
  plan.homeStyle = keepHomeStyle(body.plan, (await planFor(client, request, ws)).homeStyle);
  if (!own) {
    await writePlan(client, ws, plan);
    return NextResponse.json(plan);
  }
  // A profile's view prefs go to its own row; the household's stay as they were.
  await savePlanView(client, String(ws), own.key, JSON.stringify(viewOf(plan)));
  await writePlan(client, ws, { ...plan, ...viewOf(stored) });
  return NextResponse.json(plan);
});

/** Body: { kind: "goal" | "policy" | "netWorth", item } — creates, or updates when item.id is set. */
export const POST = handle("plan", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const body = await request.json().catch(() => null);
  const item = (body?.item ?? {}) as Record<string, unknown>;
  let id: number | undefined;
  if (item.id != null && item.id !== "") {
    const parsed = safePositiveInt(item.id);
    if (parsed == null) return bad("invalid id");
    id = parsed;
  }
  const shareId = safePositiveInt(item.id);

  if (body?.kind === "goal") {
    const name = text(item.name, 60);
    // A vacation plan: its lines' total is the target and its start month the date.
    const trip = item.trip == null ? null : parseTrip(item.trip);
    if (item.trip != null && !trip) return bad("trip needs a start and an end date (YYYY-MM-DD)");
    const targetAmount = trip ? tripTotal(trip) || null : amount(item.targetAmount);
    const savedAmount = amount(item.savedAmount) ?? 0;
    // Custom goals: a date is optional when there is a monthly contribution; then the date is when that reaches the target.
    const monthly = item.monthly == null || item.monthly === "" ? null : amount(item.monthly);
    if (monthly == null && item.monthly != null && item.monthly !== "")
      return bad("monthly must be a non-negative amount");
    const icon =
      typeof item.icon === "string" && item.icon.trim()
        ? [...item.icon.trim()].slice(0, 4).join("")
        : null;
    const color = GOAL_COLORS.find((c) => c === item.color) ?? null;
    if (item.color != null && !color) return bad("unknown goal color");
    const given =
      item.dated !== false &&
      typeof item.targetDate === "string" &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(item.targetDate)
        ? item.targetDate
        : null;
    // shortcut: an undated goal's month is fixed when saved; it moves only on the next edit.
    const targetDate = trip
      ? trip.start.slice(0, 7)
      : (given ??
        (targetAmount ? goalReachMonth(targetAmount, savedAmount, monthly, israelNoon()) : null));
    if (!name || !targetAmount || !targetDate)
      return bad("goal needs a name, an amount, and a month (YYYY-MM) or a monthly amount");
    const extra =
      trip || (!icon && !color && !monthly && given)
        ? null
        : { icon, color, monthly, dated: !!given };
    const ok = await upsertPlanGoal(requireV3Database(), String(ws), {
      id,
      name,
      targetAmount,
      targetDate,
      savedAmount,
      trip,
      extra,
    });
    return ok
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (body?.kind === "goalShares") {
    const shares = Array.isArray(item.shares) ? item.shares : null;
    if (shareId == null || !shares) return bad("goal shares need an id and a list");
    const clean = shares
      .map((share) => {
        const raw = share as { accountId?: unknown; sharePct?: unknown };
        return {
          accountId: safePositiveInt(raw.accountId),
          sharePct: finiteNumber(raw.sharePct),
        };
      })
      .filter(
        (share): share is { accountId: number; sharePct: number } =>
          share.accountId != null && share.sharePct != null,
      );
    if (clean.length !== shares.length) return bad("invalid share");
    return (await setGoalAccountShares(ws, shareId, clean))
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "accounts or shares are invalid" }, { status: 400 });
  }
  if (body?.kind === "policy") {
    const name = text(item.name, 60);
    const kind = POLICY_KINDS.find((k) => k === item.kind);
    const monthlyPremium = amount(item.monthlyPremium);
    if (!name || !kind || monthlyPremium == null)
      return bad("policy needs a name, a kind and a monthly premium");
    const rm = item.renewalMonth;
    if (rm != null && rm !== "" && !(typeof rm === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(rm)))
      return bad("renewal month must be YYYY-MM");
    const renewalMonth = typeof rm === "string" && rm ? rm : null;
    const ok = await upsertPlanPolicy(requireV3Database(), String(ws), {
      id,
      name,
      kind,
      provider: text(item.provider, 60),
      monthlyPremium,
      renewalMonth,
      insured: text(item.insured, 40),
    });
    return ok
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (body?.kind === "netWorth") {
    const date = isISODate(item.date) ? item.date : null;
    const netWorth = finiteNumber(item.netWorth);
    if (!date || netWorth == null || Math.abs(netWorth) >= 1e10)
      return bad("net worth needs a date and an amount");
    await saveManualNetWorth(requireV3Database(), String(ws), date, netWorth);
    return NextResponse.json({ success: true });
  }
  return bad("unknown kind");
});

/** ?kind=goal|policy&id=… or ?kind=netWorth&date=YYYY-MM-DD */
export const DELETE = handle("plan", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  const q = new URL(request.url).searchParams;
  const kind = q.get("kind");
  let ok = false;
  if (kind === "goal" || kind === "policy") {
    const id = safePositiveInt(q.get("id"));
    if (id == null) return bad("invalid id");
    ok = await deletePlanRow(
      requireV3Database(),
      String(ws),
      kind === "goal" ? "goals" : "insurance_policies",
      id,
    );
  } else if (kind === "netWorth") {
    const date = q.get("date") ?? "";
    if (!isISODate(date)) return bad("invalid date");
    ok = await deleteManualNetWorth(requireV3Database(), String(ws), date);
  } else return bad("unknown kind");
  return ok
    ? NextResponse.json({ success: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
