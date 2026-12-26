import { handle, readJson, domainMessage } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { withWorkspace } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { EMPTY_NOTES, parseLegacyNotes } from "@/lib/legacy";

/** The family document's free-text notes for this workspace. */
export const GET = handle("legacy", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const row = await withWorkspace(requireV3Database(), String(workspaceId), (tx) =>
    tx.get<{ data: string }>("SELECT data FROM legacy_notes WHERE workspace_id = $1", [
      String(workspaceId),
    ]),
  );
  try {
    return NextResponse.json(row ? parseLegacyNotes(JSON.parse(row.data)) : EMPTY_NOTES);
  } catch {
    return NextResponse.json(EMPTY_NOTES);
  }
});

export const PUT = handle("legacy", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  let notes;
  try {
    notes = parseLegacyNotes(await readJson(request));
  } catch (e) {
    const error = domainMessage(e);
    if (error == null) throw e;
    return NextResponse.json({ error }, { status: 400 });
  }
  await withWorkspace(requireV3Database(), String(workspaceId), (tx) =>
    tx.query(
      `INSERT INTO legacy_notes (workspace_id, data) VALUES ($1, $2)
       ON CONFLICT (workspace_id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [String(workspaceId), JSON.stringify(notes)],
    ),
  );
  return NextResponse.json(notes);
});
