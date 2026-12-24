import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";
import {
  createPriceAlert,
  deletePriceAlert,
  listPriceAlerts,
} from "@/server/db/queries/price-alerts";

export const dynamic = "force-dynamic";

export const GET = handle("alerts", async (request: Request) =>
  NextResponse.json({ alerts: listPriceAlerts(getWorkspaceIdFromRequest(request)) }),
);

export const POST = handle("alerts", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    symbol?: unknown;
    direction?: unknown;
    price?: unknown;
  } | null;
  if (typeof body?.symbol !== "string" || typeof body?.direction !== "string")
    return NextResponse.json({ error: "symbol and direction are required" }, { status: 400 });
  const direction =
    body.direction === "above" ? "above" : body.direction === "below" ? "below" : null;
  const price =
    typeof body.price === "number"
      ? body.price
      : typeof body.price === "string" && body.price.trim() !== ""
        ? Number(body.price)
        : Number.NaN;
  if (!direction || !Number.isFinite(price) || price <= 0)
    return NextResponse.json({ error: "invalid alert" }, { status: 400 });
  const alert = createPriceAlert(workspaceId, body.symbol, direction, price);
  return alert
    ? NextResponse.json({ alert }, { status: 201 })
    : NextResponse.json({ error: "invalid alert" }, { status: 400 });
});

export const DELETE = handle("alerts", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = safePositiveInt(body?.id);
  if (id == null) return NextResponse.json({ error: "id is required" }, { status: 400 });
  return deletePriceAlert(workspaceId, id)
    ? NextResponse.json({ deleted: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
});
