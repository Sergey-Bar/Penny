import { getLegacyNotes, saveLegacyNotes } from "@penny/db";
import { domainMessage } from "@/server/lib/api-error";
import { EMPTY_NOTES, parseLegacyNotes } from "@/lib/legacy";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/legacy",
  method: "GET",
  handler: async ({ client, workspace }) => {
    const raw = await getLegacyNotes(client, workspace.workspaceId);
    try {
      return raw ? parseLegacyNotes(JSON.parse(raw)) : EMPTY_NOTES;
    } catch {
      return EMPTY_NOTES;
    }
  },
});

export const PUT = defineRoute({
  route: "v3/legacy",
  method: "PUT",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    let notes;
    try {
      notes = parseLegacyNotes(body);
    } catch (error) {
      const message = domainMessage(error);
      if (message == null) throw error;
      throw new ApiError(message, 400, "bad_request");
    }
    await saveLegacyNotes(client, workspace.workspaceId, JSON.stringify(notes));
    return notes;
  },
});
