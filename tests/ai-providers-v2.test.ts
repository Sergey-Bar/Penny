import { beforeEach, describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({ calls: [] as { url: string; init: RequestInit }[] }));
vi.mock("@/server/lib/fetch-external", () => ({
  fetchExternal: (url: string, init: RequestInit) => {
    holder.calls.push({ url, init });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"mappings":[]}' } }],
          candidates: [{ content: { parts: [{ text: '{"mappings":[]}' }] } }],
          content: [{ text: '{"mappings":[]}' }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  },
}));

import { OpenAIProvider } from "@/server/ai/providers/openai";
import { GeminiProvider } from "@/server/ai/providers/gemini";
import { VertexProvider } from "@/server/ai/providers/vertex";
import { BedrockProvider } from "@/server/ai/providers/bedrock";

const categories = [{ name: "Food", description: null }];
const transactions = [{ description: "Cafe", amount: 12, currency: "ILS" }];

describe("native AI providers", () => {
  beforeEach(() => {
    holder.calls.length = 0;
  });

  it("sends an OpenAI-compatible request to the configured base URL", async () => {
    const provider = new OpenAIProvider("key", "model-x", "https://api.example.com/v1/");
    await provider.categorize(transactions, categories);
    expect(holder.calls[0].url).toBe("https://api.example.com/v1/chat/completions");
    expect((holder.calls[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer key",
    );
    const body = JSON.parse(String(holder.calls[0].init.body)) as { model: string };
    expect(body.model).toBe("model-x");
  });

  it("sends a native Gemini generateContent request and reads every part", async () => {
    const provider = new GeminiProvider("g-key", "gemini-1.5-flash");
    await provider.categorize(transactions, categories);
    expect(holder.calls[0].url).toContain("/models/gemini-1.5-flash:generateContent");
    expect(holder.calls[0].url).toContain("key=g-key");
    const body = JSON.parse(String(holder.calls[0].init.body)) as {
      contents: { parts: { text: string }[] }[];
    };
    expect(body.contents[0].parts[0].text).toContain("Cafe");
  });

  it("sends a Vertex request with a bearer token and project/region URL", async () => {
    const provider = new VertexProvider("token", "my-project", "europe-west1", "gemini-1.5-flash");
    await provider.categorize(transactions, categories);
    expect(holder.calls[0].url).toContain(
      "/projects/my-project/locations/europe-west1/publishers/google/models/gemini-1.5-flash:generateContent",
    );
    expect((holder.calls[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer token",
    );
  });

  it("signs a Bedrock invoke with SigV4 and sends an Anthropic body", async () => {
    const provider = new BedrockProvider("AKID", "SECRET", "us-east-1", "model-x");
    await provider.categorize(transactions, categories);
    expect(holder.calls[0].url).toBe(
      "https://bedrock-runtime.us-east-1.amazonaws.com/model/model-x/invoke",
    );
    const headers = holder.calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKID\/\d{8}\/us-east-1\/bedrock\/aws4_request, SignedHeaders=/,
    );
    expect(headers["x-amz-content-sha256"]).toHaveLength(64);
    const body = JSON.parse(String(holder.calls[0].init.body)) as {
      anthropic_version: string;
      messages: unknown[];
    };
    expect(body.anthropic_version).toBe("bedrock-2023-05-31");
    expect(body.messages).toHaveLength(1);
  });
});
