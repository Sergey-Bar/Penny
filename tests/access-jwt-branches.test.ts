import { generateKeyPairSync, sign } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// L6 security branches: the JWKS loader may cache, refetch, reject a bad response or fail
// closed, and the verifier must classify every malformed assertion instead of throwing.
const fetchExternal = vi.hoisted(() => vi.fn());
const logError = vi.hoisted(() => vi.fn());

vi.mock("@/server/lib/fetch-external", () => ({ fetchExternal }));
vi.mock("@/server/lib/log", () => ({ logError }));

import {
  clearAccessJwksCache,
  initAccessJwks,
  setAccessJwksForTests,
  verifyAccessJwtSync,
  type Jwk,
} from "@/server/remote-access/access-jwt";

const teamDomain = "team.cloudflareaccess.com";
const aud = "aud-tag-123";
const now = Date.UTC(2026, 0, 1, 12, 0, 0);
const nowSec = Math.floor(now / 1000);

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = publicKey.export({ format: "jwk" }) as Jwk;
jwk.kid = "test-key";
jwk.alg = "RS256";

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function jwt(
  payload: Record<string, unknown> = {},
  header: Record<string, unknown> = { alg: "RS256", kid: "test-key" },
  key = privateKey,
): string {
  const head = encode(header);
  const body = encode({
    iss: `https://${teamDomain}`,
    aud,
    exp: nowSec + 3600,
    sub: "user-1",
    ...payload,
  });
  const signature = sign("RSA-SHA256", Buffer.from(`${head}.${body}`), key).toString("base64url");
  return `${head}.${body}.${signature}`;
}

function verify(token: string, at = now) {
  return verifyAccessJwtSync(token, { teamDomain, aud, now: at });
}

function keysResponse(keys: unknown[]) {
  return new Response(JSON.stringify({ keys }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  clearAccessJwksCache();
  fetchExternal.mockReset();
  logError.mockReset();
});

describe("initAccessJwks", () => {
  it("fetches once, reuses a fresh cache, refetches for force or another domain", async () => {
    fetchExternal.mockImplementation(() => Promise.resolve(keysResponse([jwk])));

    await expect(initAccessJwks(teamDomain)).resolves.toBe(true);
    expect(fetchExternal).toHaveBeenCalledTimes(1);

    await expect(initAccessJwks(teamDomain)).resolves.toBe(true);
    expect(fetchExternal).toHaveBeenCalledTimes(1);

    await expect(initAccessJwks("other.cloudflareaccess.com")).resolves.toBe(true);
    expect(fetchExternal).toHaveBeenCalledTimes(2);

    await expect(initAccessJwks("other.cloudflareaccess.com", true)).resolves.toBe(true);
    expect(fetchExternal).toHaveBeenCalledTimes(3);
  });

  it("refetches a stale cache", async () => {
    fetchExternal.mockImplementation(() => Promise.resolve(keysResponse([jwk])));
    setAccessJwksForTests(teamDomain, [jwk], Date.now() - 2 * 60 * 60_000 - 1);

    await expect(initAccessJwks(teamDomain)).resolves.toBe(true);
    expect(fetchExternal).toHaveBeenCalledTimes(1);
  });

  it("returns a cached empty key set without fetching", async () => {
    setAccessJwksForTests(teamDomain, [], Date.now());

    await expect(initAccessJwks(teamDomain)).resolves.toBe(false);
    expect(fetchExternal).not.toHaveBeenCalled();
  });

  it("fails closed on an error response, a body with no keys or only unusable keys", async () => {
    fetchExternal.mockResolvedValueOnce(new Response("no", { status: 500 }));
    await expect(initAccessJwks(teamDomain)).resolves.toBe(false);

    fetchExternal.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));
    await expect(initAccessJwks(teamDomain)).resolves.toBe(false);

    fetchExternal.mockResolvedValueOnce(
      keysResponse([
        { kty: "EC", kid: "ec", n: "n", e: "AQAB" },
        { kty: "RSA", n: "n", e: "AQAB" },
        { kty: "RSA", kid: "no-modulus", e: "AQAB" },
        { kty: "RSA", kid: "no-exponent", n: "n" },
        { kty: "RSA", kid: "unparseable", n: "AA", e: "AA" },
      ]),
    );
    await expect(initAccessJwks(teamDomain)).resolves.toBe(false);
  });

  it("logs and fails closed when the fetch throws", async () => {
    fetchExternal.mockRejectedValue(new Error("offline"));

    await expect(initAccessJwks(teamDomain)).resolves.toBe(false);
    expect(logError).toHaveBeenCalledWith("remote-access/jwks", expect.any(Error), { teamDomain });
  });
});

describe("verifyAccessJwtSync", () => {
  beforeEach(() => {
    setAccessJwksForTests(teamDomain, [jwk], now);
  });

  it("fails closed with no cache, another domain, no keys or a stale cache", () => {
    clearAccessJwksCache();
    expect(verify(jwt())).toEqual({ ok: false, reason: "jwks_unavailable" });

    setAccessJwksForTests("other.cloudflareaccess.com", [jwk], now);
    expect(verify(jwt())).toEqual({ ok: false, reason: "jwks_unavailable" });

    setAccessJwksForTests(teamDomain, [], now);
    expect(verify(jwt())).toEqual({ ok: false, reason: "jwks_unavailable" });

    setAccessJwksForTests(teamDomain, [jwk], now - 2 * 60 * 60_000 - 1);
    expect(verify(jwt())).toEqual({ ok: false, reason: "jwks_stale" });
  });

  it("rejects a token that does not have three parts", () => {
    expect(verify("not-a-token")).toEqual({ ok: false, reason: "malformed" });
    expect(verify("a.b.c.d")).toEqual({ ok: false, reason: "malformed" });
  });

  it("rejects a bad header: invalid JSON, a non-RS256 alg or a missing kid", () => {
    const badJson = Buffer.from("not json").toString("base64url");
    expect(verify(`${badJson}.body.sig`)).toEqual({ ok: false, reason: "bad_header" });
    expect(verify(jwt({}, { alg: "none", kid: "test-key" }))).toEqual({
      ok: false,
      reason: "bad_header",
    });
    expect(verify(jwt({}, { alg: "HS256", kid: "test-key" }))).toEqual({
      ok: false,
      reason: "bad_header",
    });
    expect(verify(jwt({}, { alg: "RS256" }))).toEqual({ ok: false, reason: "bad_header" });
  });

  it("rejects an unknown key id and a bad signature", () => {
    expect(verify(jwt({}, { alg: "RS256", kid: "other" }))).toEqual({
      ok: false,
      reason: "unknown_kid",
    });
    expect(verify(jwt({}, { alg: "RS256", kid: "test-key" }, other.privateKey))).toEqual({
      ok: false,
      reason: "bad_signature",
    });

    const [head, body] = jwt().split(".");
    expect(verify(`${head}.${body}.AAAA`)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a signed token whose payload is not JSON", () => {
    const head = encode({ alg: "RS256", kid: "test-key" });
    const body = Buffer.from("not json").toString("base64url");
    const signature = sign("RSA-SHA256", Buffer.from(`${head}.${body}`), privateKey).toString(
      "base64url",
    );

    expect(verify(`${head}.${body}.${signature}`)).toEqual({ ok: false, reason: "bad_payload" });
  });

  it("treats a missing or old exp as expired and allows the documented skew", () => {
    expect(verify(jwt({ exp: undefined }))).toEqual({ ok: false, reason: "expired" });
    expect(verify(jwt({ exp: nowSec - 61 }))).toEqual({ ok: false, reason: "expired" });
    expect(verify(jwt({ exp: nowSec - 60 })).ok).toBe(true);
  });

  it("rejects a not-yet-valid token outside the skew and allows it inside", () => {
    expect(verify(jwt({ nbf: nowSec + 61 }))).toEqual({ ok: false, reason: "not_yet_valid" });
    expect(verify(jwt({ nbf: nowSec + 60 })).ok).toBe(true);
  });

  it("checks the issuer and both audience shapes", () => {
    expect(verify(jwt({ iss: undefined }))).toEqual({ ok: false, reason: "bad_issuer" });
    expect(verify(jwt({ iss: "https://evil.example" }))).toEqual({
      ok: false,
      reason: "bad_issuer",
    });

    expect(verify(jwt({ aud: undefined }))).toEqual({ ok: false, reason: "bad_audience" });
    expect(verify(jwt({ aud: [] }))).toEqual({ ok: false, reason: "bad_audience" });
    expect(verify(jwt({ aud: ["another-app"] }))).toEqual({
      ok: false,
      reason: "bad_audience",
    });

    expect(verify(jwt({ aud: "aud-tag-123", email: "owner@example.com" }))).toMatchObject({
      ok: true,
      payload: { aud: "aud-tag-123", email: "owner@example.com" },
    });
    expect(verify(jwt({ aud: ["another-app", aud] })).ok).toBe(true);
  });
});
