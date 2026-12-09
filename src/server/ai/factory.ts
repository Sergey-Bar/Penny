import "server-only";

import type { AIProvider } from "./types";
import { ClaudeProvider } from "./providers/claude";
import { OpenAIProvider } from "./providers/openai";
import { OllamaProvider } from "./providers/ollama";
import { CliAgentProvider } from "./providers/cli-agent";
import { GeminiProvider } from "./providers/gemini";
import { VertexProvider } from "./providers/vertex";
import { BedrockProvider } from "./providers/bedrock";
import { isCliAgent } from "./cli-agent";
import { getGlobalSetting } from "../db/queries/settings";
import { decrypt, isKeyLocked } from "../lib/encryption";
import { isPipKillSwitch } from "./gate";

/** The one encrypted key for the provider families that do not have a dedicated field. */
function genericKey(): string | null {
  const encrypted = getGlobalSetting("ai_generic_key_encrypted");
  const iv = getGlobalSetting("ai_generic_key_iv");
  const authTag = getGlobalSetting("ai_generic_key_auth_tag");
  if (!encrypted || !iv || !authTag || isKeyLocked()) return null;
  return decrypt({
    encrypted: Buffer.from(encrypted, "hex"),
    iv: Buffer.from(iv, "hex"),
    authTag: Buffer.from(authTag, "hex"),
  });
}

export function createAIProvider(): AIProvider | null {
  if (isPipKillSwitch()) return null;
  const provider = getGlobalSetting("ai_provider");

  if (provider === "openai_compatible") {
    const key = genericKey();
    if (!key) return null;
    return new OpenAIProvider(
      key,
      getGlobalSetting("ai_model") ?? "provider-default",
      getGlobalSetting("ai_base_url") ?? "https://api.openai.com/v1",
    );
  }

  if (provider === "gemini_api") {
    const key = genericKey();
    if (!key) return null;
    return new GeminiProvider(key, getGlobalSetting("ai_model") ?? "gemini-1.5-flash");
  }

  if (provider === "vertex") {
    const token = genericKey();
    if (!token) return null;
    const project = getGlobalSetting("ai_project") ?? "";
    const region = getGlobalSetting("ai_region") ?? "europe-west1";
    if (!project) return null;
    return new VertexProvider(
      token,
      project,
      region,
      getGlobalSetting("ai_model") ?? "gemini-1.5-flash",
    );
  }

  if (provider === "bedrock") {
    const raw = genericKey();
    if (!raw) return null;
    try {
      const credentials = JSON.parse(raw) as {
        accessKey?: string;
        secretKey?: string;
        sessionToken?: string;
      };
      if (!credentials.accessKey || !credentials.secretKey) return null;
      return new BedrockProvider(
        credentials.accessKey,
        credentials.secretKey,
        getGlobalSetting("ai_region") ?? "us-east-1",
        getGlobalSetting("ai_model") ?? "anthropic.claude-3-5-sonnet-20241022-v2:0",
        credentials.sessionToken,
      );
    } catch {
      return null;
    }
  }

  if (provider === "claude") {
    const encryptedKey = getGlobalSetting("ai_api_key_encrypted");
    const iv = getGlobalSetting("ai_api_key_iv");
    const authTag = getGlobalSetting("ai_api_key_auth_tag");

    if (!encryptedKey || !iv || !authTag || isKeyLocked()) return null;

    const apiKey = decrypt({
      encrypted: Buffer.from(encryptedKey, "hex"),
      iv: Buffer.from(iv, "hex"),
      authTag: Buffer.from(authTag, "hex"),
    });

    return new ClaudeProvider(apiKey);
  }

  if (provider === "openai") {
    const encryptedKey = getGlobalSetting("ai_openai_key_encrypted");
    const iv = getGlobalSetting("ai_openai_key_iv");
    const authTag = getGlobalSetting("ai_openai_key_auth_tag");

    if (!encryptedKey || !iv || !authTag || isKeyLocked()) return null;

    const apiKey = decrypt({
      encrypted: Buffer.from(encryptedKey, "hex"),
      iv: Buffer.from(iv, "hex"),
      authTag: Buffer.from(authTag, "hex"),
    });

    return new OpenAIProvider(apiKey);
  }

  if (provider === "ollama") {
    const url = getGlobalSetting("ai_ollama_url") ?? "http://localhost:11434";
    const model = getGlobalSetting("ai_ollama_model") ?? "llama3.1";
    return new OllamaProvider(url, model);
  }

  if (isCliAgent(provider)) return new CliAgentProvider(provider);

  return null;
}
