import {
  companionPairRequestSchema,
  companionPairResponseSchema,
  companionSnapshotSchema,
  companionTokenResponseSchema,
  type CompanionPairResponse,
  type CompanionSnapshot,
  type CompanionTokenResponse,
} from "@penny/contracts";
import type { DeviceKeyPair } from "../security/signing";
import {
  buildSignedRequestHeaders,
  signPairingChallenge,
  signRefreshRequest,
} from "../security/signing";

export const REQUEST_TIMEOUT_MS = 8_000;
export const SNAPSHOT_PATH = "/api/v3/companion/snapshot";

export type ApiFailureKind =
  "offline" | "unauthorized" | "locked" | "revoked" | "rate_limited" | "http" | "validation";

export class ApiFailure extends Error {
  constructor(
    readonly kind: ApiFailureKind,
    message: string,
    readonly status?: number,
    readonly retryAfterMs?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiFailure";
  }
}

export type SnapshotFetchResult =
  | { kind: "ok"; snapshot: CompanionSnapshot; etag: string | null }
  | { kind: "not_modified"; etag: string | null };

export interface FetchLike {
  (input: string, init?: RequestInit): Promise<Response>;
}

export interface Clock {
  now(): number;
  nonce(): string;
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return undefined;
}

async function request(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      redirect: "error",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-store",
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiFailure("offline", "The Core could not be reached");
  } finally {
    clearTimeout(timer);
  }
}

function failureFromResponse(response: Response, body: unknown): ApiFailure {
  const code =
    body && typeof body === "object" && typeof (body as { code?: unknown }).code === "string"
      ? (body as { code: string }).code
      : undefined;
  if (response.status === 401)
    return new ApiFailure("unauthorized", "Unauthorized", 401, undefined, code);
  if (response.status === 403 && code === "revoked") {
    return new ApiFailure("revoked", "This phone was revoked", 403, undefined, code);
  }
  if (response.status === 423 || code === "core_locked") {
    return new ApiFailure(
      "locked",
      "The Penny Core is locked",
      response.status,
      undefined,
      "core_locked",
    );
  }
  if (response.status === 429) {
    return new ApiFailure(
      "rate_limited",
      "Too many requests",
      429,
      parseRetryAfterMs(response.headers.get("retry-after")),
      "rate_limited",
    );
  }
  return new ApiFailure(
    "http",
    `Request failed (${response.status})`,
    response.status,
    undefined,
    code,
  );
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export interface PairInput {
  host: string;
  baseUrl: string;
  challenge: string;
  code: string;
  name: string;
  platform: "ios" | "android";
  key: DeviceKeyPair;
}

export async function pairWithCore(
  fetchImpl: FetchLike,
  input: PairInput,
): Promise<CompanionPairResponse> {
  const body = companionPairRequestSchema.parse({
    host: input.host,
    challenge: input.challenge,
    code: input.code,
    name: input.name,
    platform: input.platform,
    keyId: input.key.keyId,
    publicKey: input.key.publicKeyBase64Url,
    signature: signPairingChallenge(input.key.privateKey, input.challenge, input.code),
  });
  const response = await request(fetchImpl, `${input.baseUrl}/api/v3/companion/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await readJson(response);
  if (!response.ok) throw failureFromResponse(response, json);
  const parsed = companionPairResponseSchema.safeParse(json);
  if (!parsed.success) throw new ApiFailure("validation", "Unexpected pairing response");
  if (!parsed.data.scopes.every((scope) => scope === "companion:read")) {
    throw new ApiFailure("validation", "Unexpected pairing scope");
  }
  return parsed.data;
}

export interface RefreshInput {
  baseUrl: string;
  keyId: string;
  privateKey: Uint8Array;
  refreshToken: string;
  clock: Clock;
}

export async function refreshWithCore(
  fetchImpl: FetchLike,
  input: RefreshInput,
): Promise<CompanionTokenResponse> {
  const timestamp = new Date(input.clock.now()).toISOString();
  const nonce = input.clock.nonce();
  const body = {
    refreshToken: input.refreshToken,
    keyId: input.keyId,
    timestamp,
    nonce,
    signature: signRefreshRequest(input.privateKey, { keyId: input.keyId, timestamp, nonce }),
  };
  const response = await request(fetchImpl, `${input.baseUrl}/api/v3/companion/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await readJson(response);
  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiFailure("revoked", "The pairing is no longer valid", 401);
    }
    throw failureFromResponse(response, json);
  }
  const parsed = companionTokenResponseSchema.safeParse(json);
  if (!parsed.success) throw new ApiFailure("validation", "Unexpected token response");
  return parsed.data;
}

export interface SnapshotInput {
  baseUrl: string;
  accessToken: string;
  privateKey: Uint8Array;
  etag: string | null;
  clock: Clock;
}

export async function fetchSnapshot(
  fetchImpl: FetchLike,
  input: SnapshotInput,
): Promise<SnapshotFetchResult> {
  const timestamp = new Date(input.clock.now()).toISOString();
  const nonce = input.clock.nonce();
  const signed = buildSignedRequestHeaders({
    privateKey: input.privateKey,
    method: "GET",
    path: SNAPSHOT_PATH,
    body: "",
    timestamp,
    nonce,
  });
  const response = await request(fetchImpl, `${input.baseUrl}${SNAPSHOT_PATH}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "X-Penny-Timestamp": signed.timestamp,
      "X-Penny-Nonce": signed.nonce,
      "X-Penny-Signature": signed.signature,
      ...(input.etag ? { "If-None-Match": input.etag } : {}),
    },
  });
  const etag = response.headers.get("etag");
  if (response.status === 304) return { kind: "not_modified", etag };
  const json = await readJson(response);
  if (!response.ok) throw failureFromResponse(response, json);
  const parsed = companionSnapshotSchema.safeParse(json);
  if (!parsed.success) throw new ApiFailure("validation", "Unexpected snapshot response");
  return { kind: "ok", snapshot: parsed.data, etag };
}
