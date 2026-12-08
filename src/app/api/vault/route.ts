import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { readBoundedFormData } from "@/server/lib/import/request";
import {
  addVaultDocument,
  listVaultDocuments,
  MAX_VAULT_FILE,
  VAULT_CATEGORIES,
  type VaultCategory,
} from "@/server/vault/storage";

export const dynamic = "force-dynamic";

export const GET = handle("vault", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({ documents: listVaultDocuments(workspaceId) });
});

/** Multipart: file, an optional category and an optional display name. */
export const POST = handle("vault", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const form = await readBoundedFormData(request, MAX_VAULT_FILE + 1024 * 1024);
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "a file is required" }, { status: 400 });
  }
  if (file.size === 0) return NextResponse.json({ error: "empty file" }, { status: 400 });
  if (file.size > MAX_VAULT_FILE) {
    return NextResponse.json({ error: "file is too large" }, { status: 413 });
  }
  const categoryValue = String(form.get("category") ?? "other");
  const category = VAULT_CATEGORIES.includes(categoryValue as VaultCategory)
    ? (categoryValue as VaultCategory)
    : "other";
  const name = String(form.get("name") ?? file.name ?? "document");
  const document = addVaultDocument(
    workspaceId,
    {
      name,
      mime: file.type || "application/octet-stream",
      data: Buffer.from(await file.arrayBuffer()),
    },
    category,
  );
  if (!document) {
    return NextResponse.json({ error: "unsupported file type" }, { status: 415 });
  }
  return NextResponse.json(document, { status: 201 });
});
