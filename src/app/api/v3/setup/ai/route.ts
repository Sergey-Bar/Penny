import { saveAiProviderConfig, SettingsError } from "@penny/db";
import { normalizeOllamaUrl, OLLAMA_URL_ERROR } from "@/lib/url-guard";
import { ApiError } from "@/server/lib/api-error";
import { encryptSecretHex } from "@/server/v3/crypto";
import { defineRoute } from "@/server/v3/http/define-route";
import { cloudUnsupportedResponse, inCloudProfile } from "@/server/runtime/cloud-guard";

export const dynamic = "force-dynamic";

const PROVIDERS = [
  "claude",
  "openai",
  "ollama",
  "openai_compatible",
  "gemini_api",
  "bedrock",
  "vertex",
  "codex",
  "gemini",
  "opencode",
  "kilo",
  "none",
] as const;

type Provider = (typeof PROVIDERS)[number];

interface AiBody {
  provider?: unknown;
  apiKey?: unknown;
  ollamaUrl?: unknown;
  ollamaModel?: unknown;
  baseUrl?: unknown;
  model?: unknown;
  region?: unknown;
  project?: unknown;
  accessKey?: unknown;
  secretKey?: unknown;
  sessionToken?: unknown;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

function secretTriplet(prefix: string, plaintext: string): Record<string, string> {
  const { encrypted, iv, authTag } = encryptSecretHex(plaintext);
  return {
    [`${prefix}_encrypted`]: encrypted,
    [`${prefix}_iv`]: iv,
    [`${prefix}_auth_tag`]: authTag,
  };
}

function optionsFor(provider: Provider, body: AiBody): Record<string, string> {
  const options: Record<string, string> = {};
  const baseUrl = text(body.baseUrl);
  if (baseUrl && ["openai_compatible", "gemini_api", "vertex"].includes(provider)) {
    let valid = false;
    try {
      const parsed = new URL(baseUrl);
      valid = parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      valid = false;
    }
    if (!valid) throw new ApiError("baseUrl must be a URL", 400, "bad_request");
    options.ai_base_url = baseUrl;
  }
  const model = text(body.model);
  if (model && ["openai_compatible", "gemini_api", "vertex", "bedrock"].includes(provider))
    options.ai_model = model;
  const region = text(body.region);
  if (region && ["openai_compatible", "gemini_api", "vertex", "bedrock"].includes(provider))
    options.ai_region = region;
  const project = text(body.project);
  if (project && ["openai_compatible", "gemini_api", "vertex"].includes(provider))
    options.ai_project = project;
  return options;
}

function secretsFor(provider: Provider, body: AiBody): Record<string, string> {
  const secrets: Record<string, string> = {};
  if (provider === "claude" && text(body.apiKey))
    Object.assign(secrets, secretTriplet("ai_api_key", text(body.apiKey)!));
  if (provider === "openai" && text(body.apiKey))
    Object.assign(secrets, secretTriplet("ai_openai_key", text(body.apiKey)!));
  if (
    (provider === "openai_compatible" || provider === "gemini_api" || provider === "vertex") &&
    text(body.apiKey)
  )
    Object.assign(secrets, secretTriplet("ai_generic_key", text(body.apiKey)!));
  if (provider === "bedrock" && text(body.accessKey) && text(body.secretKey))
    Object.assign(
      secrets,
      secretTriplet(
        "ai_generic_key",
        JSON.stringify({
          accessKey: text(body.accessKey),
          secretKey: text(body.secretKey),
          sessionToken: text(body.sessionToken),
        }),
      ),
    );
  return secrets;
}

export const POST = defineRoute({
  route: "v3/setup/ai",
  method: "POST",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as AiBody;
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      typeof raw.provider !== "string" ||
      !(PROVIDERS as readonly string[]).includes(raw.provider)
    )
      throw new ApiError("invalid provider", 400, "bad_request");
    const provider = raw.provider as Provider;
    if (provider === "ollama" && inCloudProfile())
      return cloudUnsupportedResponse("local_ai");
    if (raw.apiKey !== undefined && (typeof raw.apiKey !== "string" || raw.apiKey.length === 0))
      throw new ApiError("apiKey must not be empty", 400, "bad_request");
    if (
      raw.ollamaUrl !== undefined &&
      (typeof raw.ollamaUrl !== "string" || raw.ollamaUrl.length === 0)
    )
      throw new ApiError("ollamaUrl must not be empty", 400, "bad_request");
    if (
      raw.ollamaModel !== undefined &&
      (typeof raw.ollamaModel !== "string" || raw.ollamaModel.length === 0)
    )
      throw new ApiError("ollamaModel must not be empty", 400, "bad_request");
    if (provider === "ollama" && text(raw.ollamaUrl) && !normalizeOllamaUrl(text(raw.ollamaUrl)!))
      throw new ApiError(OLLAMA_URL_ERROR, 400, "bad_request");
    const ollamaUrl = provider === "ollama" ? text(raw.ollamaUrl) : undefined;
    const ollamaModel = provider === "ollama" ? text(raw.ollamaModel) : undefined;
    if (ollamaUrl && !normalizeOllamaUrl(ollamaUrl))
      throw new ApiError(OLLAMA_URL_ERROR, 400, "bad_request");
    try {
      const settings = await saveAiProviderConfig(client, workspace.workspaceId, {
        provider,
        ollamaUrl,
        ollamaModel,
        secrets: secretsFor(provider, raw),
        options: optionsFor(provider, raw),
      });
      return { success: true, provider: settings.aiProvider };
    } catch (error) {
      if (error instanceof SettingsError) throw new ApiError(error.message, 400, "bad_request");
      throw error;
    }
  },
});
