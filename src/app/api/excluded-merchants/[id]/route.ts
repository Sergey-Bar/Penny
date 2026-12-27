import { deleteExcludedMerchant } from "@penny/db";
import { ApiError, handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

export const DELETE = handle(
  "excluded-merchants/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const client = requireV3Database();
    const workspaceId = String(getWorkspaceIdFromRequest(request));
    const { id } = await params;
    const numericId = positiveIdString(id);
    if (numericId == null) {
      throw new ApiError("invalid id", 400, "bad_request");
    }
    try {
      const removed = await deleteExcludedMerchant(client, workspaceId, numericId);
      if (!removed) throw new ApiError("not found", 404, "not-found");
      return NextResponse.json({ success: true });
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
);
