import { describe, expect, it } from "vitest";
import { redact, redactError, redactKnownSecrets } from "@/server/lib/redact";
import {
  incrementCounter,
  metricsSnapshot,
  renderPrometheusMetrics,
  resetV3Metrics,
  setGauge,
} from "@/server/v3/ops/metrics";

describe("backend redaction and metric label hygiene", () => {
  it("redacts secrets, credentials, emails, cards and ids from log text", () => {
    const text = redact(
      'Authorization: Bearer pna_secret token=abc123 password="hunter2" user@example.com 4111 1111 1111 1111 123456789',
    );
    expect(text).not.toContain("pna_secret");
    expect(text).not.toContain("hunter2");
    expect(text).not.toContain("user@example.com");
    expect(text).not.toContain("4111 1111 1111 1111");
    expect(text).not.toContain("123456789");
    expect(redactKnownSecrets("login failed for 12345678/Passw0rd", ["Passw0rd"])).toBe(
      "login failed for 12345678/[redacted]",
    );
    expect(redactError(new Error("Bearer secret token=abc password=topsecret"))).not.toContain(
      "topsecret",
    );
  });

  it("drops unknown and household-looking labels from v3 metrics", () => {
    resetV3Metrics();
    incrementCounter("v3_http_requests_total", {
      route: "v3/transactions",
      method: "GET",
      status: 200,
      description: "groceries at Tel Aviv",
    } as never);
    setGauge("v3_worker_heartbeat_age_seconds", 2, {
      queue: "outbox_dispatch",
      account: "secret",
    } as never);
    const snapshot = metricsSnapshot();
    const rendered = renderPrometheusMetrics();
    expect(rendered).toContain('route="v3/transactions"');
    expect(rendered).toContain('method="GET"');
    expect(rendered).not.toContain("groceries");
    expect(rendered).not.toContain("secret");
    expect(
      snapshot.every((sample) =>
        Object.keys(sample.labels).every((key) => !["description", "account"].includes(key)),
      ),
    ).toBe(true);
    resetV3Metrics();
  });
});
