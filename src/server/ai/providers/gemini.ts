import "server-only";

import type {
  AIProvider,
  CategoryForCategorization,
  CategoryMapping,
  PastCorrection,
  TransactionForCategorization,
} from "../types";
import { buildCategorizationPrompt, SYSTEM_PROMPT } from "../prompts";
import { fetchExternal } from "@/server/lib/fetch-external";
import { parseCategoryResponse } from "./parse";

/**
 * Google Gemini API, native generateContent. The key travels in the query string exactly as the
 * Gemini API expects; it is never logged here. Vertex AI uses the same body with a bearer token.
 */
export class GeminiProvider implements AIProvider {
  constructor(
    private apiKey: string,
    private model: string,
    private baseUrl = "https://generativelanguage.googleapis.com/v1beta",
  ) {}

  async categorize(
    transactions: TransactionForCategorization[],
    categories: CategoryForCategorization[],
    options?: { allowProposals?: boolean; pastCorrections?: PastCorrection[] },
  ): Promise<CategoryMapping[]> {
    const allowProposals = options?.allowProposals ?? false;
    const prompt = buildCategorizationPrompt(
      transactions,
      categories,
      allowProposals,
      options?.pastCorrections ?? [],
    );
    const base = this.baseUrl.replace(/\/+$/, "");
    const res = await fetchExternal(
      `${base}/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      },
      120_000,
    );
    if (!res.ok) throw new Error(`Gemini request failed: ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("");
    return parseCategoryResponse(
      text,
      categories.map((category) => category.name),
      allowProposals,
    );
  }
}
