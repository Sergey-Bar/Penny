/**
 * Every AI provider Penny can talk to, in one table: OpenAI-compatible endpoints and presets,
 * native Gemini, AWS Bedrock, Google Vertex and the existing Claude/Ollama/CLI paths.
 *
 * A local provider (LM Studio, llama.cpp, vLLM, LocalAI, Ollama) never sends data off the machine
 * and needs no consent. A cloud provider requires the existing consent gate. Keys are encrypted by
 * the settings layer and are never returned by this module or any API.
 */

export type AIProviderType =
  "claude" | "openai" | "openai_compatible" | "gemini" | "bedrock" | "vertex" | "ollama" | "cli";

export interface AIProviderPreset {
  id: string;
  label: string;
  type: AIProviderType;
  /** Base URL for an OpenAI-compatible endpoint. */
  baseUrl: string;
  /** A sensible first model; the settings card can list the provider's models. */
  model: string;
  /** Local providers never leave the machine and skip consent. */
  local: boolean;
  /** A short note shown on the card. */
  note: string;
  /** Where the user gets a key, when there is one. */
  keyUrl?: string;
}

export const AI_PRESETS: AIProviderPreset[] = [
  {
    id: "openai",
    label: "OpenAI",
    type: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "provider default",
    local: false,
    note: "Cloud provider. Your consent is required before a request leaves the machine.",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    type: "openai_compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o",
    local: false,
    note: "Cloud gateway. Penny sends the model and the minimized facts only.",
    keyUrl: "https://openrouter.ai/keys",
  },
  {
    id: "groq",
    label: "Groq",
    type: "openai_compatible",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.1-70b-versatile",
    local: false,
    note: "Cloud provider with an OpenAI-compatible endpoint.",
    keyUrl: "https://console.groq.com/keys",
  },
  {
    id: "mistral",
    label: "Mistral",
    type: "openai_compatible",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-large-latest",
    local: false,
    note: "Cloud provider with an OpenAI-compatible endpoint.",
    keyUrl: "https://console.mistral.ai/api-keys",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    type: "openai_compatible",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    local: false,
    note: "Cloud provider with an OpenAI-compatible endpoint.",
    keyUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "together",
    label: "Together",
    type: "openai_compatible",
    baseUrl: "https://api.together.xyz/v1",
    model: "meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo",
    local: false,
    note: "Cloud provider with an OpenAI-compatible endpoint.",
    keyUrl: "https://api.together.ai/settings/api-keys",
  },
  {
    id: "fireworks",
    label: "Fireworks",
    type: "openai_compatible",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    model: "accounts/fireworks/models/llama-v3p1-70b-instruct",
    local: false,
    note: "Cloud provider with an OpenAI-compatible endpoint.",
    keyUrl: "https://fireworks.ai/account/api-keys",
  },
  {
    id: "xai",
    label: "xAI",
    type: "openai_compatible",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-2-latest",
    local: false,
    note: "Cloud provider with an OpenAI-compatible endpoint.",
    keyUrl: "https://console.x.ai/",
  },
  {
    id: "azure",
    label: "Azure OpenAI",
    type: "openai_compatible",
    baseUrl: "https://YOUR-RESOURCE.openai.azure.com/openai/deployments/YOUR-DEPLOYMENT",
    model: "provider default",
    local: false,
    note: "Use the deployment URL and API version from the Azure portal.",
    keyUrl: "https://portal.azure.com/",
  },
  {
    id: "lmstudio",
    label: "LM Studio",
    type: "openai_compatible",
    baseUrl: "http://127.0.0.1:1234/v1",
    model: "local-model",
    local: true,
    note: "Local model. Nothing leaves the machine; no consent needed.",
  },
  {
    id: "llamacpp",
    label: "llama.cpp",
    type: "openai_compatible",
    baseUrl: "http://127.0.0.1:8080/v1",
    model: "local-model",
    local: true,
    note: "Local model. Nothing leaves the machine; no consent needed.",
  },
  {
    id: "vllm",
    label: "vLLM",
    type: "openai_compatible",
    baseUrl: "http://127.0.0.1:8000/v1",
    model: "local-model",
    local: true,
    note: "Local model. Nothing leaves the machine; no consent needed.",
  },
  {
    id: "localai",
    label: "LocalAI",
    type: "openai_compatible",
    baseUrl: "http://127.0.0.1:8080/v1",
    model: "local-model",
    local: true,
    note: "Local model. Nothing leaves the machine; no consent needed.",
  },
  {
    id: "ollama",
    label: "Ollama",
    type: "ollama",
    baseUrl: "http://localhost:11434",
    model: "llama3.1",
    local: true,
    note: "Local model. Nothing leaves the machine; no consent needed.",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    type: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    model: "gemini-1.5-flash",
    local: false,
    note: "Cloud provider. Consent is required.",
    keyUrl: "https://aistudio.google.com/app/apikey",
  },
  {
    id: "bedrock",
    label: "AWS Bedrock",
    type: "bedrock",
    baseUrl: "https://bedrock-runtime.REGION.amazonaws.com",
    model: "anthropic.claude-3-5-sonnet-20241022-v2:0",
    local: false,
    note: "Uses your AWS account and region. Cloud provider; consent is required.",
  },
  {
    id: "vertex",
    label: "Google Vertex AI",
    type: "vertex",
    baseUrl: "https://REGION-aiplatform.googleapis.com/v1",
    model: "gemini-1.5-flash",
    local: false,
    note: "Uses your Google Cloud project and region. Cloud provider; consent is required.",
  },
  {
    id: "claude",
    label: "Claude",
    type: "claude",
    baseUrl: "https://api.anthropic.com/v1",
    model: "provider default",
    local: false,
    note: "Cloud provider. Consent is required.",
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
];

export function presetById(id: string): AIProviderPreset | null {
  return AI_PRESETS.find((preset) => preset.id === id) ?? null;
}

function isLoopbackBaseUrl(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "0.0.0.0";
  } catch {
    return false;
  }
}

/** Local providers skip the cloud-consent gate; everything else requires it. */
export function requiresConsent(type: AIProviderType | string, baseUrl?: string | null): boolean {
  if (type === "ollama" || type === "cli") return false;
  if (isLoopbackBaseUrl(baseUrl ?? "")) return false;
  return true;
}

export interface AIConfig {
  preset: string | null;
  type: AIProviderType;
  baseUrl: string;
  model: string;
  /** The encrypted key reference, never the key itself. */
  hasKey: boolean;
  local: boolean;
  consentRequired: boolean;
}

/** Resolve stored settings into the factory's config. The key itself is never returned. */
export function resolveAIConfig(settings: {
  aiProvider?: string | null;
  aiPreset?: string | null;
  aiBaseUrl?: string | null;
  aiModel?: string | null;
  hasApiKey?: boolean;
}): AIConfig {
  const preset = settings.aiPreset ? presetById(settings.aiPreset) : null;
  const type = (preset?.type ?? settings.aiProvider ?? "none") as AIProviderType;
  const baseUrl = (settings.aiBaseUrl && settings.aiBaseUrl.trim()) || preset?.baseUrl || "";
  const model = (settings.aiModel && settings.aiModel.trim()) || preset?.model || "";
  return {
    preset: preset?.id ?? null,
    type,
    baseUrl,
    model,
    hasKey: settings.hasApiKey === true,
    local: !requiresConsent(type, baseUrl),
    consentRequired: requiresConsent(type, baseUrl),
  };
}

/** The chat-completions endpoint for an OpenAI-compatible preset. */
export function openAICompatibleEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (/\/chat\/completions$/.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

/** The native Gemini generateContent endpoint. */
export function geminiEndpoint(baseUrl: string, model: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/models/${encodeURIComponent(model)}:generateContent`;
}

/** The Bedrock Runtime invoke URL for a model. */
export function bedrockEndpoint(region: string, model: string): string {
  return `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(model)}/invoke`;
}

/** The Vertex generateContent URL for a project, region and model. */
export function vertexEndpoint(project: string, region: string, model: string): string {
  return `https://${region}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(project)}/locations/${region}/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
}

/** Redact every secret-shaped field before a config is logged or returned. */
export function redactAIConfig(config: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (/key|secret|token|password|credential|authorization/i.test(key))
      out[key] = value ? "•••" : value;
    else out[key] = value;
  }
  return out;
}

/** The provider list for the settings card, with the local/cloud label. */
export function providerOptions(): {
  id: string;
  label: string;
  type: AIProviderType;
  local: boolean;
  note: string;
}[] {
  return AI_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    type: preset.type,
    local: preset.local,
    note: preset.note,
  }));
}
