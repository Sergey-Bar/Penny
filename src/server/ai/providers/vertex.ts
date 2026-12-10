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
 * Google Vertex AI, native generateContent. The caller supplies a short-lived OAuth access token
 * (from `gcloud auth print-access-token` or a service account); Penny never stores a service
 * account key. The region and project are part of the URL.
 */
export class VertexProvider implements AIProvider {
  constructor(
    private accessToken: string,
    private project: string,
    private region: string,
    private model: string,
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
    const url = `https://${this.region}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(this.project)}/locations/${encodeURIComponent(this.region)}/publishers/google/models/${encodeURIComponent(this.model)}:generateContent`;
    const res = await fetchExternal(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      },
      120_000,
    );
    if (!res.ok) throw new Error(`Vertex request failed: ${res.status}`);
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
