import { z } from "zod";

/**
 * Shared companion (mobile) contract. The companion API is a read-only, metadata-free snapshot:
 * every field here is an explicit enum, count or decimal amount. Names, account/card numbers,
 * merchant names, transaction descriptions, ids, categories, free text, tokens and identifiers are
 * forbidden and a strict schema rejects any extra key.
 */
export const COMPANION_SCHEMA_VERSION = 1 as const;
export const COMPANION_SCOPE = "companion:read" as const;
export const COMPANION_MAX_AGE_SECONDS = 30;
export const COMPANION_CACHE_WINDOW_MS = 12_000;

/** A decimal money string in major units, never a float or a JS number. */
export const companionDecimalSchema = z.string().regex(/^-?\d{1,18}(\.\d{1,2})?$/);
export const companionCurrencySchema = z.string().regex(/^[A-Z]{3}$/);

export const companionMoneySchema = z
  .object({
    amount: companionDecimalSchema,
    currency: companionCurrencySchema,
  })
  .strict();

export const companionCurrencyViewSchema = z
  .object({
    baseCurrency: z.literal("ILS"),
    netWorth: z
      .object({
        amount: companionDecimalSchema,
        currency: z.literal("ILS"),
      })
      .strict(),
    byCurrency: z.array(companionMoneySchema).max(32),
  })
  .strict();

export const companionMonthSchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    income: companionDecimalSchema,
    expense: companionDecimalSchema,
    net: companionDecimalSchema,
    budget: z
      .object({
        total: companionDecimalSchema,
        remaining: companionDecimalSchema,
      })
      .strict()
      .nullable(),
  })
  .strict();

export const companionGoalsSchema = z
  .object({
    count: z.number().int().nonnegative(),
    saved: companionDecimalSchema,
    target: companionDecimalSchema,
  })
  .strict();

export const COMPANION_ALERT_KINDS = [
  "budget",
  "goals",
  "duplicates",
  "missing_connection",
  "stale_balance",
  "refunds",
  "card_settlement",
  "price",
  "other",
] as const;
export type CompanionAlertKind = (typeof COMPANION_ALERT_KINDS)[number];

export const COMPANION_ALERT_SEVERITIES = ["info", "warning", "critical"] as const;
export type CompanionAlertSeverity = (typeof COMPANION_ALERT_SEVERITIES)[number];

export const companionAlertsSchema = z
  .object({
    byKind: z
      .object(
        Object.fromEntries(
          COMPANION_ALERT_KINDS.map((kind) => [kind, z.number().int().nonnegative()]),
        ) as Record<CompanionAlertKind, z.ZodNumber>,
      )
      .strict(),
    bySeverity: z
      .object({
        info: z.number().int().nonnegative(),
        warning: z.number().int().nonnegative(),
        critical: z.number().int().nonnegative(),
      })
      .strict(),
  })
  .strict();

export const companionSyncSchema = z
  .object({
    state: z.enum(["ok", "syncing", "error", "never"]),
    lastSuccessAt: z.string().datetime().nullable(),
  })
  .strict();

export const companionSnapshotSchema = z
  .object({
    schemaVersion: z.literal(COMPANION_SCHEMA_VERSION),
    revision: z.string().regex(/^[a-f0-9]{16,64}$/),
    generatedAt: z.string().datetime(),
    dataAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sync: companionSyncSchema,
    currencyView: companionCurrencyViewSchema,
    month: companionMonthSchema,
    goals: companionGoalsSchema,
    alerts: companionAlertsSchema,
  })
  .strict();

export type CompanionMoney = z.infer<typeof companionMoneySchema>;
export type CompanionSnapshot = z.infer<typeof companionSnapshotSchema>;

export const COMPANION_LOCKED_CODE = "core_locked" as const;

/** The QR payload shown on the desktop for pairing. It is a one-time grant, never a token. */
export const companionPairingQrSchema = z
  .object({
    v: z.literal(1),
    host: z
      .string()
      .min(4)
      .max(253)
      .regex(/^[a-z0-9.-]+\.ts\.net$/i),
    challenge: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/),
    code: z.string().regex(/^\d{6}$/),
  })
  .strict();
export type CompanionPairingQr = z.infer<typeof companionPairingQrSchema>;

export const companionPairRequestSchema = z
  .object({
    host: z
      .string()
      .min(4)
      .max(253)
      .regex(/^[a-z0-9.-]+\.ts\.net$/i),
    challenge: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/),
    code: z.string().regex(/^\d{6}$/),
    name: z.string().trim().min(1).max(60),
    platform: z.enum(["ios", "android"]),
    keyId: z.string().regex(/^[A-Za-z0-9_.:-]{1,100}$/),
    publicKey: z.string().regex(/^[A-Za-z0-9+/=_-]{40,100}$/),
    signature: z.string().regex(/^[A-Za-z0-9+/=_-]{40,200}$/),
  })
  .strict();
export type CompanionPairRequest = z.infer<typeof companionPairRequestSchema>;

export const companionPairResponseSchema = z
  .object({
    deviceId: z.string().uuid(),
    accessToken: z.string(),
    accessExpiresAt: z.string().datetime(),
    refreshToken: z.string(),
    refreshExpiresAt: z.string().datetime(),
    scopes: z.array(z.literal(COMPANION_SCOPE)),
  })
  .strict();
export type CompanionPairResponse = z.infer<typeof companionPairResponseSchema>;

export const companionRefreshRequestSchema = z
  .object({
    refreshToken: z.string(),
    keyId: z.string().regex(/^[A-Za-z0-9_.:-]{1,100}$/),
    timestamp: z.string().datetime(),
    nonce: z.string().regex(/^[A-Za-z0-9_-]{16,100}$/),
    signature: z.string().regex(/^[A-Za-z0-9+/=_-]{40,200}$/),
  })
  .strict();
export type CompanionRefreshRequest = z.infer<typeof companionRefreshRequestSchema>;

export const companionTokenResponseSchema = z
  .object({
    deviceId: z.string().uuid(),
    accessToken: z.string(),
    accessExpiresAt: z.string().datetime(),
    refreshToken: z.string(),
    refreshExpiresAt: z.string().datetime(),
  })
  .strict();
export type CompanionTokenResponse = z.infer<typeof companionTokenResponseSchema>;

export const companionChallengeResponseSchema = z
  .object({
    v: z.literal(1),
    host: z.string(),
    challenge: z.string(),
    code: z.string(),
    expiresAt: z.string().datetime(),
  })
  .strict();
export type CompanionChallengeResponse = z.infer<typeof companionChallengeResponseSchema>;

/** The closed set of top-level snapshot fields; tests and the server both reference it. */
export const COMPANION_SNAPSHOT_FIELDS = [
  "schemaVersion",
  "revision",
  "generatedAt",
  "dataAsOf",
  "sync",
  "currencyView",
  "month",
  "goals",
  "alerts",
] as const;

/**
 * Builds the canonical string signed for a companion refresh request. The refresh token is a
 * bearer secret and is never part of the signed payload.
 */
export function companionRefreshSignaturePayload(input: {
  keyId: string;
  timestamp: string;
  nonce: string;
}): string {
  return `PENNY-COMPANION-REFRESH\n${input.keyId}\n${input.timestamp}\n${input.nonce}`;
}

/**
 * Builds the canonical string signed for pairing: the challenge plus the short code, so the
 * device had to observe both values from the QR (or manual entry).
 */
export function companionPairSignaturePayload(challenge: string, code: string): string {
  return `PENNY-COMPANION-PAIR\n${challenge}\n${code}`;
}
