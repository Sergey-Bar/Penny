// A short-lived correlation key, kept only in this page's JS context.
// Never place it in a URL, persistent storage, analytics or a query key.
let tab: string | undefined;
export function otpTabHeaders(): Record<string, string> {
  if (typeof window === "undefined" || !globalThis.crypto?.getRandomValues) return {};
  tab ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return { "x-penny-otp-tab": tab };
}
