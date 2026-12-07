import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { ensureOllamaRunning, listOllamaModels } from "@/server/ai/ollama-manager";
import { getGlobalSetting } from "@/server/db/queries/settings";
import { demoBlockedResponse, demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const GET = handle("ai/ollama/models", async (request: Request) => {
  const blocked = demoBlockedResponse();
  if (blocked) return blocked;
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;

  const { searchParams } = new URL(request.url);
  const url =
    searchParams.get("url") ?? getGlobalSetting("ai_ollama_url") ?? "http://localhost:11434";

  const status = await ensureOllamaRunning(url);
  if (!status.ok) {
    return NextResponse.json({ models: [], error: status.error }, { status: 503 });
  }

  const models = await listOllamaModels(url);
  return NextResponse.json({ models });
});
