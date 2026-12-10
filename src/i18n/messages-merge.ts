type Messages = Record<string, unknown>;

const isObject = (value: unknown): value is Messages =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Russian ships the reviewed core now and falls back to English for the rest. Merging by namespace
 * means a new English key never renders as a raw key, and the reviewer can add RU keys gradually.
 */
export function mergeMessages(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = out[key];
    out[key] = isObject(current) && isObject(value) ? mergeMessages(current, value) : value;
  }
  return out;
}
