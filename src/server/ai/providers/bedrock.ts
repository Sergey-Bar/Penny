import "server-only";

import { createHash, createHmac } from "node:crypto";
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

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const hmac = (key: Buffer | string, value: string) =>
  createHmac("sha256", key).update(value).digest();

/**
 * AWS Bedrock Runtime, Anthropic Messages body, signed with SigV4 from an access key and secret the
 * user stored locally. No AWS SDK dependency; the signature is the only AWS-specific code.
 */
export class BedrockProvider implements AIProvider {
  constructor(
    private accessKey: string,
    private secretKey: string,
    private region: string,
    private model: string,
    private sessionToken?: string,
  ) {}

  private signedHeaders(host: string, path: string, body: string, now = new Date()) {
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256(body);
    let canonicalHeaders = `content-type:application/json\nhost:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    let signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
    if (this.sessionToken) {
      canonicalHeaders += `x-amz-security-token:${this.sessionToken}\n`;
      signedHeaders += ";x-amz-security-token";
    }
    const canonicalRequest = ["POST", path, "", canonicalHeaders, signedHeaders, payloadHash].join(
      "\n",
    );
    const scope = `${dateStamp}/${this.region}/bedrock/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
    const kDate = hmac(`AWS4${this.secretKey}`, dateStamp);
    const kRegion = hmac(kDate, this.region);
    const kService = hmac(kRegion, "bedrock");
    const kSigning = hmac(kService, "aws4_request");
    const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
    return {
      "content-type": "application/json",
      host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      ...(this.sessionToken ? { "x-amz-security-token": this.sessionToken } : {}),
      Authorization: `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    };
  }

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
    const host = `bedrock-runtime.${this.region}.amazonaws.com`;
    const path = `/model/${encodeURIComponent(this.model)}/invoke`;
    const body = JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
    });
    const res = await fetchExternal(
      `https://${host}${path}`,
      { method: "POST", headers: this.signedHeaders(host, path, body), body },
      120_000,
    );
    if (!res.ok) throw new Error(`Bedrock request failed: ${res.status}`);
    const data = (await res.json()) as { content?: Array<{ text?: string }> };
    const text = (data.content ?? []).map((part) => part.text ?? "").join("");
    return parseCategoryResponse(
      text,
      categories.map((category) => category.name),
      allowProposals,
    );
  }
}
