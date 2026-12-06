// Scrubs things that must never reach a log line or a cloud AI prompt.
// Order matters: secrets that contain digits go before the generic number rules.
const KEYS = "password|pass|otp|token|apiKey|api_key|id|userCode|card6Digits|cardSuffix|num";
const RULES: [RegExp, string][] = [
  [/\bsk-[A-Za-z0-9_-]{16,}/g, "[key]"], // Anthropic / OpenAI style API keys
  [/(?:\b|bot)\d{6,}:[A-Za-z0-9_-]{30,}/g, "[token]"], // Telegram bot tokens, also inside api.telegram.org/bot<token>
  [/\b(bearer|authorization)\b\s*[:=]?\s*(?:bearer\s+)?\S+/gi, "$1 [redacted]"], // "Authorization: Bearer x" too
  [new RegExp(`"(${KEYS})"\\s*:\\s*"[^"]*"`, "gi"), '"$1":"[redacted]"'],
  [new RegExp(`\\b(${KEYS})\\s*=\\s*[^\\s&]+`, "gi"), "$1=[redacted]"],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]"],
  [/\b\d{4}(?:[ -]\d{4}){2,3}\b/g, "[number]"], // card numbers written in groups
  [/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g, "[iban]"],
  [/(?<!\d)0\d{1,2}-?\d{3}-?\d{4}(?!\d)/g, "[phone]"], // 054-123-4567, 054-1234567, 03-1234567
  [/(?<!\d)\d{5,}(?!\d)/g, "[number]"], // ID, account and card digits, also glued to letters; dates and amounts stay
];

export function redact(text: string): string {
  return RULES.reduce((out, [re, rep]) => out.replace(re, rep), text);
}

/**
 * Replaces stored secrets verbatim. A bank's own error text can echo a password without
 * naming it ("login failed for 12345678/Passw0rd"), which the pattern rules cannot spot.
 */
export function redactKnownSecrets(text: string, secrets: string[]): string {
  let out = text;
  const seen = new Set<string>();
  for (const secret of secrets) {
    if (!secret || seen.has(secret)) continue;
    seen.add(secret);
    if (secret.length >= 4) {
      out = out.split(secret).join("[redacted]");
      continue;
    }
    // A short credential is still a credential, but replacing it inside ordinary words would
    // mangle the message. Only a standalone token is safe; a one-character secret would match
    // common letters, so it is masked only when it is the whole value.
    if (secret.length === 1) {
      if (out === secret) out = "[redacted]";
      continue;
    }
    const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "gu"),
      "[redacted]",
    );
  }
  return out;
}

/** Error -> short, redacted string. Stack traces are dropped: some libraries put request bodies in them. */
export function redactError(err: unknown): string {
  return redact(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
}
