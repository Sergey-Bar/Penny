import { describe, expect, it } from "vitest";
import {
  generateWebhookSecret,
  nextWebhookAttempt,
  normalizeWebhookEvents,
  validateWebhookUrl,
  verifyWebhookSignature,
  webhookSignature,
  WEBHOOK_BACKOFF_SECONDS,
} from "@/lib/webhooks";

describe("webhooks branch coverage", () => {
  it("rejects local, internal, malformed and private-network webhook URLs", () => {
    for (const bad of [
      "not a url",
      "https://foo.local/hook",
      "https://service.internal/hook",
      "https://192.168.1.5/hook",
      "https://172.20.0.1/hook",
      "https://0.0.0.0/hook",
      "https://224.0.0.1/hook",
      "https://[::1]/hook",
      "https://[fc00::1]/hook",
    ]) {
      expect(validateWebhookUrl(bad).ok, bad).toBe(false);
    }
  });

  it("accepts public hostnames, public IPv4 and public IPv6", () => {
    for (const good of [
      "https://hooks.example.com/penny",
      "https://8.8.8.8/hook",
      "https://172.15.0.1/hook",
      "https://172.32.0.1/hook",
      "https://192.169.0.1/hook",
      "https://[2606:4700:4700::1111]/hook",
    ]) {
      expect(validateWebhookUrl(good).ok, good).toBe(true);
    }
  });

  it("normalizes known webhook events and rejects malformed lists", () => {
    expect(normalizeWebhookEvents(null)).toBeNull();
    expect(normalizeWebhookEvents("sync.completed")).toBeNull();
    expect(normalizeWebhookEvents([])).toBeNull();
    expect(normalizeWebhookEvents([123])).toBeNull();
    expect(normalizeWebhookEvents(["goals"])).toBeNull();
    expect(
      normalizeWebhookEvents(["sync.completed", "transaction.created", "sync.completed"]),
    ).toEqual(["transaction.created", "sync.completed"]);
  });

  it("generates unique prefixed webhook secrets", () => {
    const first = generateWebhookSecret();
    const second = generateWebhookSecret();
    expect(first).toMatch(/^whsec_[A-Za-z0-9_-]+$/);
    expect(first).not.toBe(second);
  });

  it("rejects missing, short, malformed and invalid-timestamp signatures", () => {
    const body = '{"a":1}';
    const sig = webhookSignature("secret", body, 1000);
    expect(verifyWebhookSignature("secret", body, sig, 1000)).toBe(true);
    expect(verifyWebhookSignature("secret", body, "t=1000", 1000)).toBe(false);
    expect(verifyWebhookSignature("secret", body, "t=1000,v1=short", 1000)).toBe(false);
    expect(verifyWebhookSignature("secret", body, "t=not-a-number,v1=abc", 1000)).toBe(false);
    expect(verifyWebhookSignature("secret", body, "garbage", 1000)).toBe(false);
  });

  it("advances through the backoff schedule and stops after the last attempt", () => {
    expect(nextWebhookAttempt(0, 0)).toEqual({
      retry: true,
      delaySeconds: 60,
      nextAt: new Date(60_000).toISOString(),
    });
    for (let attempt = 1; attempt < WEBHOOK_BACKOFF_SECONDS.length; attempt++) {
      const delay = WEBHOOK_BACKOFF_SECONDS[attempt - 1];
      expect(nextWebhookAttempt(attempt, 1000)).toEqual({
        retry: true,
        delaySeconds: delay,
        nextAt: new Date(1000 + delay * 1000).toISOString(),
      });
    }
    expect(nextWebhookAttempt(WEBHOOK_BACKOFF_SECONDS.length, 1000)).toEqual({
      retry: false,
      delaySeconds: 0,
      nextAt: null,
    });
    expect(nextWebhookAttempt(WEBHOOK_BACKOFF_SECONDS.length + 1, 1000)).toEqual({
      retry: false,
      delaySeconds: 0,
      nextAt: null,
    });
  });
});
