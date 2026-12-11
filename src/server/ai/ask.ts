import "server-only";

import { fetchExternal } from "@/server/lib/fetch-external";
import Anthropic from "@anthropic-ai/sdk";
import { getGlobalSetting } from "../db/queries/settings";
import { decrypt, isKeyLocked } from "../lib/encryption";
import { normalizeOllamaUrl } from "@/lib/url-guard";
import { isCliAgent, runCliAgent } from "./cli-agent";
import { AI_MODELS } from "./models";
import { isPipKillSwitch } from "./gate";

const CLAUDE_TIMEOUT_MS = 60_000;

const SYSTEM = `You answer questions about a person's own household money, using ONLY the aggregated JSON data given.
Answer in the same language as the question (Hebrew or English), in at most two short, calm sentences, numbers in ₪.
If the data cannot answer the question, say so plainly. Never give investment advice.`;

export type VisionMediaType = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

/** Provider-reported token counts, when the response exposes them. */
export interface AIUsage {
  promptTokens: number;
  completionTokens: number;
}

/** Whether the configured provider reads images. */
export const aiSupportsImages = () => {
  const p = getGlobalSetting("ai_provider");
  return p === "claude" || p === "openai";
};

/** One answer from the user's chosen provider (Ollama, Claude or a CLI agent). Null when none is set up. */
export async function completeAI(
  system: string,
  user: string,
  maxTokens = 300,
  /** Only for a vision-capable provider (see aiSupportsImages); others ignore it. */
  image?: { base64: string; mediaType: VisionMediaType },
  /** Called with the provider's own token counts when it reports them. */
  onUsage?: (usage: AIUsage) => void,
): Promise<string | null> {
  if (isPipKillSwitch()) return null;
  const provider = getGlobalSetting("ai_provider");

  if (provider === "ollama") {
    const base = normalizeOllamaUrl(getGlobalSetting("ai_ollama_url") ?? "http://localhost:11434");
    if (!base) return null;
    const res = await fetchExternal(
      `${base}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: getGlobalSetting("ai_ollama_model") ?? "llama3.1",
          stream: false,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      },
      120_000,
    );
    if (!res.ok) throw new Error(`Ollama request failed: ${res.status}`);
    const data = (await res.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    if (data.prompt_eval_count != null || data.eval_count != null) {
      onUsage?.({
        promptTokens: data.prompt_eval_count ?? 0,
        completionTokens: data.eval_count ?? 0,
      });
    }
    return data.message?.content?.trim() || null;
  }

  if (provider === "claude") {
    const encrypted = getGlobalSetting("ai_api_key_encrypted");
    const iv = getGlobalSetting("ai_api_key_iv");
    const authTag = getGlobalSetting("ai_api_key_auth_tag");
    if (!encrypted || !iv || !authTag || isKeyLocked()) return null;
    const apiKey = decrypt({
      encrypted: Buffer.from(encrypted, "hex"),
      iv: Buffer.from(iv, "hex"),
      authTag: Buffer.from(authTag, "hex"),
    });
    const res = await new Anthropic({ apiKey }).messages.create(
      {
        model: AI_MODELS.claude,
        max_tokens: maxTokens,
        system,
        messages: [
          {
            role: "user",
            content: image
              ? [
                  {
                    type: "image",
                    source: { type: "base64", media_type: image.mediaType, data: image.base64 },
                  },
                  { type: "text", text: user },
                ]
              : user,
          },
        ],
      },
      { timeout: CLAUDE_TIMEOUT_MS, signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS) },
    );
    onUsage?.({
      promptTokens: res.usage.input_tokens,
      completionTokens: res.usage.output_tokens,
    });
    const block = res.content[0];
    return block?.type === "text" ? block.text.trim() || null : null;
  }

  if (provider === "openai") {
    const encrypted = getGlobalSetting("ai_openai_key_encrypted");
    const iv = getGlobalSetting("ai_openai_key_iv");
    const authTag = getGlobalSetting("ai_openai_key_auth_tag");
    if (!encrypted || !iv || !authTag || isKeyLocked()) return null;
    const apiKey = decrypt({
      encrypted: Buffer.from(encrypted, "hex"),
      iv: Buffer.from(iv, "hex"),
      authTag: Buffer.from(authTag, "hex"),
    });
    const res = await fetchExternal(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: AI_MODELS.openai,
          max_tokens: maxTokens,
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: image
                ? [
                    {
                      type: "image_url",
                      image_url: { url: `data:${image.mediaType};base64,${image.base64}` },
                    },
                    { type: "text", text: user },
                  ]
                : user,
            },
          ],
        }),
      },
      120_000,
    );
    if (!res.ok) throw new Error(`OpenAI request failed: ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    if (data.usage) {
      onUsage?.({
        promptTokens: data.usage.prompt_tokens ?? 0,
        completionTokens: data.usage.completion_tokens ?? 0,
      });
    }
    return data.choices?.[0]?.message?.content?.trim() || null;
  }

  if (isCliAgent(provider)) {
    return (
      (await runCliAgent(
        provider,
        `${system}
Do not use any tools or read files.

${user}`,
        120_000,
      )) || null
    );
  }

  return null;
}

/**
 * Free-form answer from the user's chosen provider. `context` must be aggregated numbers only
 * (category/month totals, merchant names with totals) — never raw transactions.
 * Returns null when no provider is configured.
 */
export async function askAI(question: string, context: unknown): Promise<string | null> {
  return completeAI(SYSTEM, `Data:\n${JSON.stringify(context)}\n\nQuestion: ${question}`);
}
