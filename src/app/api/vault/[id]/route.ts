import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { deleteVaultDocument, getVaultDocument, readVaultFile } from "@/server/vault/storage";

export const dynamic = "force-dynamic";

export const GET = handle(
  "vault/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    const document = await getVaultDocument(workspaceId, id);
    const data = await readVaultFile(workspaceId, id);
    if (!document || !data) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    const safeName = document.name.replace(/["\\\r\n]/g, "_");
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": document.mime,
        "Content-Length": String(data.length),
        "Content-Disposition": `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(document.name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
);

export const DELETE = handle(
  "vault/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const id = positiveIdString((await params).id);
    if (id == null) return NextResponse.json({ error: "invalid id" }, { status: 400 });
    if (!(await deleteVaultDocument(workspaceId, id))) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  },
);
