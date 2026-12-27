import fs from "node:fs";
import path from "node:path";
import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import {
  deleteInboxDocument,
  getInboxDocumentDetail,
  rejectInboxDocument,
  setInboxDocumentKind,
} from "@penny/db";
import { dataDir } from "@/server/lib/data-dir";
import { processInboxDocument } from "@/server/documents/service";
import { approveInbox, undoInbox, type ApproveEdits } from "@/server/documents/apply";
import { requireV3Database, v3WorkspaceId } from "@/server/v3/db";
import type { DocumentKind } from "@/lib/documents";

export const dynamic = "force-dynamic";

const KINDS: DocumentKind[] = [
  "statement",
  "pension_report",
  "insurance_policy",
  "receipt",
  "tax_form",
  "other",
];

const idOf = async (params: Promise<{ id: string }>) => {
  const { id } = await params;
  return positiveIdString(id);
};

/** GET /api/inbox/[id] — the proposal, its extraction and what approval created. */
export const GET = handle(
  "inbox/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = v3WorkspaceId(request);
    const docId = await idOf(params);
    if (!docId) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const client = requireV3Database();
    const detail = await getInboxDocumentDetail(client, workspaceId, docId);
    return detail
      ? NextResponse.json(detail)
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);

interface PatchBody {
  action?: unknown;
  consent?: unknown;
  kind?: unknown;
  edits?: ApproveEdits;
}

/** PATCH /api/inbox/[id] — extract, approve, reject or correct the kind; approve is idempotent. */
export const PATCH = handle(
  "inbox/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceKey = v3WorkspaceId(request);
    const workspaceId = Number(workspaceKey);
    const docId = await idOf(params);
    if (!docId) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const parsed = await request.json().catch(() => null);
    const body = (parsed && typeof parsed === "object" ? parsed : {}) as PatchBody;
    const action = body.action;
    if (
      action !== "extract" &&
      action !== "approve" &&
      action !== "reject" &&
      action !== "undo" &&
      action !== "kind"
    )
      return NextResponse.json({ error: "invalid action" }, { status: 400 });
    if (action === "kind" && !KINDS.includes(body.kind as DocumentKind))
      return NextResponse.json({ error: "invalid kind" }, { status: 400 });
    const client = requireV3Database();

    if (action === "kind") {
      await setInboxDocumentKind(client, workspaceKey, docId, body.kind as DocumentKind);
      await processInboxDocument(workspaceId, docId, {
        consent: body.consent === true,
        force: true,
      });
    } else if (action === "extract") {
      await processInboxDocument(workspaceId, docId, {
        consent: body.consent === true,
        force: true,
      });
    } else if (action === "approve") {
      await approveInbox(workspaceId, docId, body.edits ?? {});
    } else if (action === "undo") {
      await undoInbox(workspaceId, docId);
    } else {
      await rejectInboxDocument(client, workspaceKey, docId);
    }

    const detail = await getInboxDocumentDetail(client, workspaceKey, docId);
    return detail
      ? NextResponse.json(detail)
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);

/** DELETE /api/inbox/[id] — remove a pending/rejected proposal and its local file. */
export const DELETE = handle(
  "inbox/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceKey = v3WorkspaceId(request);
    const workspaceId = Number(workspaceKey);
    const docId = await idOf(params);
    if (!docId) return NextResponse.json({ error: "bad id" }, { status: 400 });
    const client = requireV3Database();
    const fileName = await deleteInboxDocument(client, workspaceKey, docId);
    if (!fileName) return NextResponse.json({ error: "not found or approved" }, { status: 404 });
    try {
      const dir = path.resolve(dataDir(), "inbox", String(workspaceId));
      const file = path.resolve(dir, fileName);
      if (file.startsWith(dir + path.sep)) fs.rmSync(file, { force: true });
    } catch {
      // The row is gone; a leftover local file is harmless.
    }
    return NextResponse.json({ success: true });
  },
);
