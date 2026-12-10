import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  settings: {} as Record<string, string>,
  locked: false,
  killed: false,
  decrypted: "secret",
}));

vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: (key: string) => state.settings[key] ?? null,
}));
vi.mock("@/server/lib/encryption", () => ({
  decrypt: () => state.decrypted,
  isKeyLocked: () => state.locked,
}));
vi.mock("@/server/ai/gate", () => ({ isPipKillSwitch: () => state.killed }));

import { createAIProvider } from "@/server/ai/factory";
import { ClaudeProvider } from "@/server/ai/providers/claude";
import { OpenAIProvider } from "@/server/ai/providers/openai";
import { OllamaProvider } from "@/server/ai/providers/ollama";
import { GeminiProvider } from "@/server/ai/providers/gemini";
import { VertexProvider } from "@/server/ai/providers/vertex";
import { BedrockProvider } from "@/server/ai/providers/bedrock";
import { CliAgentProvider } from "@/server/ai/providers/cli-agent";

const encrypted = {
  ai_api_key_encrypted: "x",
  ai_api_key_iv: "y",
  ai_api_key_auth_tag: "z",
  ai_openai_key_encrypted: "x",
  ai_openai_key_iv: "y",
  ai_openai_key_auth_tag: "z",
  ai_generic_key_encrypted: "x",
  ai_generic_key_iv: "y",
  ai_generic_key_auth_tag: "z",
};

beforeEach(() => {
  state.settings = { ...encrypted };
  state.locked = false;
  state.killed = false;
  state.decrypted = "secret";
});

describe("AI factory for every provider family", () => {
  it("builds each read provider from the stored settings", () => {
    state.settings.ai_provider = "claude";
    expect(createAIProvider()).toBeInstanceOf(ClaudeProvider);
    state.settings.ai_provider = "openai";
    expect(createAIProvider()).toBeInstanceOf(OpenAIProvider);
    state.settings.ai_provider = "ollama";
    expect(createAIProvider()).toBeInstanceOf(OllamaProvider);
    state.settings.ai_provider = "openai_compatible";
    expect(createAIProvider()).toBeInstanceOf(OpenAIProvider);
    state.settings.ai_provider = "gemini_api";
    expect(createAIProvider()).toBeInstanceOf(GeminiProvider);
    state.settings.ai_provider = "vertex";
    state.settings.ai_project = "proj";
    expect(createAIProvider()).toBeInstanceOf(VertexProvider);
    state.settings.ai_provider = "codex";
    expect(createAIProvider()).toBeInstanceOf(CliAgentProvider);
  });

  it("builds Bedrock only with valid JSON credentials", () => {
    state.settings.ai_provider = "bedrock";
    state.decrypted = JSON.stringify({ accessKey: "a", secretKey: "s" });
    expect(createAIProvider()).toBeInstanceOf(BedrockProvider);
    state.decrypted = "not-json";
    expect(createAIProvider()).toBeNull();
    state.decrypted = JSON.stringify({ accessKey: "a" });
    expect(createAIProvider()).toBeNull();
  });

  it("returns null when a key is missing, locked, killed or the provider is unknown", () => {
    state.settings.ai_provider = "openai_compatible";
    state.settings.ai_generic_key_encrypted = "";
    expect(createAIProvider()).toBeNull();
    state.settings.ai_generic_key_encrypted = "x";
    state.locked = true;
    expect(createAIProvider()).toBeNull();
    state.locked = false;
    state.killed = true;
    expect(createAIProvider()).toBeNull();
    state.killed = false;
    state.settings.ai_provider = "unknown";
    expect(createAIProvider()).toBeNull();
    state.settings.ai_provider = "vertex";
    state.settings.ai_project = "";
    expect(createAIProvider()).toBeNull();
  });
});
