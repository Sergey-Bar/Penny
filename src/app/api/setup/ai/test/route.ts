import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { z } from "zod";
import { OpenAIProvider } from "@/server/ai/providers/openai";
import { GeminiProvider } from "@/server/ai/providers/gemini";
import { VertexProvider } from "@/server/ai/providers/vertex";
import { BedrockProvider } from "@/server/ai/providers/bedrock";
import type { AIProvider } from "@/server/ai/types";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    provider: z.enum(["openai_compatible", "gemini_api", "bedrock", "vertex"]),
    apiKey: z.string().min(1).optional(),
    baseUrl: z.string().url().optional(),
    model: z.string().min(1).max(200).optional(),
    region: z.string().min(2).max(40).optional(),
    project: z.string().min(1).max(120).optional(),
    accessKey: z.string().min(1).max(200).optional(),
    secretKey: z.string().min(1).max(200).optional(),
    sessionToken: z.string().min(1).max(2000).optional(),
  })
  .strict();

/**
 * POST /api/setup/ai/test — one tiny categorization request with the entered settings, without
 * saving them. A failure returns the provider's status line, never a secret.
 */
export const POST = handle("setup/ai/test", async (request: Request) => {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const body = parsed.data;
  const model = body.model ?? "provider-default";
  let provider: AIProvider | null = null;
  if (body.provider === "openai_compatible") {
    if (!body.apiKey) return NextResponse.json({ error: "apiKey is required" }, { status: 400 });
    provider = new OpenAIProvider(body.apiKey, model, body.baseUrl);
  } else if (body.provider === "gemini_api") {
    if (!body.apiKey) return NextResponse.json({ error: "apiKey is required" }, { status: 400 });
    provider = new GeminiProvider(body.apiKey, model, body.baseUrl);
  } else if (body.provider === "vertex") {
    if (!body.apiKey || !body.project)
      return NextResponse.json({ error: "access token and project are required" }, { status: 400 });
    provider = new VertexProvider(body.apiKey, body.project, body.region ?? "europe-west1", model);
  } else {
    if (!body.accessKey || !body.secretKey)
      return NextResponse.json({ error: "accessKey and secretKey are required" }, { status: 400 });
    provider = new BedrockProvider(
      body.accessKey,
      body.secretKey,
      body.region ?? "us-east-1",
      model,
      body.sessionToken,
    );
  }
  try {
    const result = await provider.categorize(
      [{ description: "Test connection", amount: 1, currency: "ILS" }],
      [{ name: "Food", description: null }],
    );
    return NextResponse.json({ ok: true, mappings: result.length });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "connection failed" },
      { status: 502 },
    );
  }
});
