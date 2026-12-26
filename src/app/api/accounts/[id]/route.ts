import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { finiteNumber, safePositiveInt } from "@/server/lib/api-input";
import { requireV3Database } from "@/server/v3/db";
import {
  getAccount,
  updateAccountCardCycle,
  updateAccountOwnership,
} from "@/server/db/queries/accounts";

export const dynamic = "force-dynamic";

const ORIGINS = ["self", "joint", "gift", "inherited", "other"] as const;

/** Only the household metadata on an account; balances and identity come from the sync. */
export const PATCH = handle(
  "accounts/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const id = safePositiveInt((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
    const client = requireV3Database();
    const current = await getAccount(workspaceId, id, client);
    if (!current) return NextResponse.json({ error: "not found" }, { status: 404 });
    const share =
      body.ownershipSharePct === undefined
        ? current.ownershipSharePct
        : finiteNumber(body.ownershipSharePct);
    if (share == null || share < 0 || share > 100) {
      return NextResponse.json({ error: "ownership share must be 0-100" }, { status: 400 });
    }
    const origin =
      body.origin === undefined
        ? current.origin
        : ORIGINS.includes(body.origin as (typeof ORIGINS)[number])
          ? (body.origin as (typeof ORIGINS)[number])
          : null;
    if (!origin) return NextResponse.json({ error: "invalid origin" }, { status: 400 });
    if (body.cardChargeDay !== undefined || body.cardPostingDays !== undefined) {
      const chargeDay =
        body.cardChargeDay === undefined
          ? (current.cardChargeDay ?? null)
          : body.cardChargeDay === null || body.cardChargeDay === ""
            ? null
            : Number(body.cardChargeDay);
      const postingDays =
        body.cardPostingDays === undefined
          ? (current.cardPostingDays ?? 0)
          : Number(body.cardPostingDays);
      if (chargeDay !== null && (!Number.isInteger(chargeDay) || chargeDay < 1 || chargeDay > 28))
        return NextResponse.json({ error: "charge day must be 1-28" }, { status: 400 });
      if (!Number.isInteger(postingDays) || postingDays < 0 || postingDays > 30)
        return NextResponse.json({ error: "posting days must be 0-30" }, { status: 400 });
      if (!(await updateAccountCardCycle(workspaceId, id, chargeDay, postingDays, client)))
        return NextResponse.json({ error: "could not update card cycle" }, { status: 400 });
    }
    await updateAccountOwnership(workspaceId, id, share, origin, client);
    return NextResponse.json(await getAccount(workspaceId, id, client));
  },
);
