import { handle } from "@/server/lib/api-error";
import { safePositiveInt } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import {
  approveTransaction,
  changeTransactionCategory,
  getAppSettings,
  rejectTransactionSuggestion,
  setTransactionKind,
  setTransactionNeedsReview,
  updateTransactionMetadata,
} from "@penny/db";
import { isValidOwner, normalizeTag } from "@/lib/tags";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";

export const PUT = handle(
  "transactions/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const numericId = safePositiveInt(id);
    if (numericId == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const body = ((await request.json().catch(() => null)) ?? {}) as { categoryId: number };
    const categoryId = safePositiveInt(body.categoryId);

    if (categoryId == null) {
      return NextResponse.json({ error: "categoryId is required" }, { status: 400 });
    }

    const client = requireV3Database();
    const result = await changeTransactionCategory(
      client,
      String(workspaceId),
      numericId,
      categoryId,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? "Invalid category" },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ success: true });
  },
);

export const PATCH = handle(
  "transactions/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const body = ((await request.json().catch(() => null)) ?? {}) as {
      kind?: unknown;
      approve?: unknown;
      reject?: unknown;
      tags?: unknown;
      owner?: unknown;
    };

    const numericId = safePositiveInt(id);
    if (numericId == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });

    if (body.tags !== undefined || body.owner !== undefined) {
      let tags: string[] | undefined;
      if (body.tags !== undefined) {
        if (!Array.isArray(body.tags) || body.tags.length > 20) {
          return NextResponse.json({ error: "tags must be a list of up to 20" }, { status: 400 });
        }
        const clean = body.tags.map(normalizeTag);
        if (clean.some((t) => t == null)) {
          return NextResponse.json({ error: "invalid tag" }, { status: 400 });
        }
        tags = [...new Set(clean as string[])];
      }
      const client = requireV3Database();
      if (body.owner !== undefined && body.owner !== null) {
        const memberIds = (await getAppSettings(client, String(workspaceId))).household.members.map(
          (m) => m.id,
        );
        if (!isValidOwner(body.owner, memberIds)) {
          return NextResponse.json(
            { error: "owner must be a household member or shared" },
            { status: 400 },
          );
        }
      }
      const input: { tags?: string[]; owner?: string | null } = {};
      if (tags !== undefined) input.tags = tags;
      if (body.owner !== undefined) input.owner = body.owner as string | null;
      const found = await updateTransactionMetadata(client, String(workspaceId), numericId, input);
      return found
        ? NextResponse.json({ success: true })
        : NextResponse.json({ error: "not found" }, { status: 404 });
    }

    // Reject a suggestion: clear the proposed category and take the row out of the inbox.
    if (body.reject === true) {
      const client = requireV3Database();
      const result = await rejectTransactionSuggestion(client, String(workspaceId), numericId);
      if (result === "not-found") return NextResponse.json({ error: "not found" }, { status: 404 });
      if (result === "not-in-review") {
        return NextResponse.json({ error: "not in review" }, { status: 409 });
      }
      return NextResponse.json({ success: true });
    }

    // Undo for an approve: puts the row back in the review inbox (merchant memory stays).
    if (body.approve === false) {
      const client = requireV3Database();
      const found = await setTransactionNeedsReview(client, String(workspaceId), numericId, true);
      if (!found) return NextResponse.json({ error: "not found" }, { status: 404 });
      return NextResponse.json({ success: true });
    }

    if (body.approve === true) {
      const client = requireV3Database();
      const found = await approveTransaction(client, String(workspaceId), numericId);
      if (!found) return NextResponse.json({ error: "not found" }, { status: 404 });
      return NextResponse.json({ success: true });
    }

    if (body.kind !== "expense" && body.kind !== "income" && body.kind !== "transfer") {
      return NextResponse.json(
        { error: "kind must be 'expense', 'income', or 'transfer', or set approve:true" },
        { status: 400 },
      );
    }

    const client = requireV3Database();
    const found = await setTransactionKind(client, String(workspaceId), numericId, body.kind);
    if (!found) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  },
);
