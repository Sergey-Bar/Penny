import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  markTransactionDestination,
  previewTransactionDestination,
} from "@/server/finance/destinations";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle(
  "transactions/[id]/destination",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id < 1)
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const client = requireV3Database();
    const dest = new URL(request.url).searchParams.get("destinationId");
    try {
      return NextResponse.json(
        await previewTransactionDestination(
          client,
          getWorkspaceIdFromRequest(request),
          id,
          dest ? Number(dest) : null,
        ),
      );
    } catch (error) {
      return NextResponse.json(
        { error: domainMessage(error) ?? "Invalid destination" },
        { status: 400 },
      );
    }
  },
);

export const POST = handle(
  "transactions/[id]/destination",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id < 1)
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as {
      destinationId?: number | null;
    } | null;
    const destinationId = body?.destinationId == null ? null : Number(body.destinationId);
    if (destinationId != null && (!Number.isInteger(destinationId) || destinationId < 1))
      return NextResponse.json({ error: "Invalid destination" }, { status: 400 });
    const client = requireV3Database();
    try {
      return NextResponse.json(
        await markTransactionDestination(
          client,
          getWorkspaceIdFromRequest(request),
          id,
          destinationId,
        ),
      );
    } catch (error) {
      return NextResponse.json(
        { error: domainMessage(error) ?? "Invalid destination" },
        { status: 400 },
      );
    }
  },
);
