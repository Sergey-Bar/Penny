/**
 * Pure rules for the local email inbox: who may write, which attachments are accepted, and whether
 * an alert body is a card charge. The IMAP client and the database live in `src/server/email`.
 */
import { parseBankSms, type CapturedCharge } from "./quick-add";

const EMAIL =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const MAX_ALLOWLIST = 100;

/** One address per line or comma; an entry may be a full address or `@domain`. Invalid entries are dropped. */
export function parseSenderAllowlist(raw: string): string[] {
  const entries = raw
    .split(/[\n,;]+/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const valid = entries.filter((value) =>
    value.startsWith("@") ? EMAIL.test(`inbox${value}`) : EMAIL.test(value),
  );
  return [...new Set(valid)].slice(0, MAX_ALLOWLIST);
}

const addressOf = (from: string): string => {
  const angle = /<([^<>]+)>/.exec(from);
  return (angle?.[1] ?? from).trim().toLowerCase();
};

/** Exact address or a domain entry (`@bank.co.il`) matches; a display name never grants access. */
export function senderAllowed(allowlist: readonly string[], from: string): boolean {
  const address = addressOf(from);
  if (!EMAIL.test(address)) return false;
  const domain = address.slice(address.lastIndexOf("@"));
  return allowlist.some((entry) => (entry.startsWith("@") ? entry === domain : entry === address));
}

export interface AttachmentPolicy {
  maxBytes: number;
  maxCount: number;
  extensions: readonly string[];
}

export const EMAIL_ATTACHMENT_POLICY: AttachmentPolicy = {
  maxBytes: 10 * 1024 * 1024,
  maxCount: 5,
  extensions: [".pdf", ".csv", ".xlsx", ".xls", ".ofx", ".qif"],
};

export function attachmentAllowed(
  name: string,
  size: number,
  policy: AttachmentPolicy = EMAIL_ATTACHMENT_POLICY,
): boolean {
  const lower = name.trim().toLowerCase();
  const extension = lower.slice(lower.lastIndexOf("."));
  return (
    size > 0 &&
    size <= policy.maxBytes &&
    policy.extensions.includes(extension) &&
    !/\.(exe|js|mjs|cmd|bat|ps1|scr|zip|rar|7z)$/i.test(lower)
  );
}

/** A forwarded bank alert parses with the same rules as a pasted text message. */
export function alertFromEmail(text: string, today: string): CapturedCharge | null {
  return parseBankSms(text ?? "", today);
}

/** Errors leaving the poll must name the step, never the body or the credentials. */
export function emailErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.replace(/[\r\n]+/g, " ").slice(0, 300);
}
