import {
  applySharedConfigImport,
  previewSharedConfigImport,
  type SharedConfigMode,
  type SqlClient,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";

export interface SharedConfigImportBody {
  snapshot: unknown;
  mode: SharedConfigMode;
}

function isValidationError(error: unknown): error is Error & { status: number } {
  return (
    error instanceof Error &&
    "status" in error &&
    typeof (error as { status?: unknown }).status === "number" &&
    (error as { status: number }).status < 500
  );
}

/** Shared handler for both preview (dry-run) and apply, mapping snapshot validation to 400. */
export async function runSharedConfigImport(
  action: "preview" | "apply",
  client: SqlClient,
  workspaceId: string,
  body: SharedConfigImportBody,
  actor = "user",
): Promise<unknown> {
  try {
    if (action === "preview")
      return await previewSharedConfigImport(client, workspaceId, body.snapshot, body.mode);
    return await applySharedConfigImport(client, workspaceId, body.snapshot, body.mode, actor);
  } catch (error) {
    if (isValidationError(error)) throw new ApiError(error.message, 400, "bad_request");
    throw error;
  }
}
