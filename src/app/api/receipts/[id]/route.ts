import { handle } from "@/server/lib/api-error";
import fs from "node:fs";
import { NextResponse } from "next/server";
import { deleteReceipt, getReceipt, receiptFile } from "@/server/db/queries/receipts";
import { FILE_MIME } from "@/server/db/queries/insurance";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

/** Streams the stored receipt inline. The path comes from the row, never from the request. */
export const GET = handle(
  "receipts/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const ws = getWorkspaceIdFromRequest(request);
    const id = safePositiveInt((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const r = getReceipt(ws, id);
    const file = r && receiptFile(ws, r);
    if (!r || !file) return NextResponse.json({ error: "not found" }, { status: 404 });
    // A restored backup may carry any mime. Never let it render as HTML in the app's origin:
    // unknown types are downloaded as opaque bytes, never opened inline.
    const inline = Object.prototype.hasOwnProperty.call(FILE_MIME, r.mime);
    return new NextResponse(new Uint8Array(fs.readFileSync(file)), {
      headers: {
        "content-type": inline ? r.mime : "application/octet-stream",
        "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(r.originalName)}`,
        "cache-control": "private, no-store",
      },
    });
  },
);

export const DELETE = handle(
  "receipts/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const id = safePositiveInt((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    return deleteReceipt(getWorkspaceIdFromRequest(request), id)
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
