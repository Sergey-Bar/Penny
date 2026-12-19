import { z } from "zod";

/**
 * Opaque cursor: base64url of the last item's sort key (for transactions: date + id). A client
 * passes it back unchanged; the server validates it and falls back to offset when absent.
 */
export const cursorSchema = z
  .string()
  .min(1)
  .max(512)
  .regex(/^[A-Za-z0-9_-]+$/, "cursor must be base64url");

export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  cursor: cursorSchema.optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const pageMetaSchema = z.object({
  nextCursor: cursorSchema.nullable(),
  hasMore: z.boolean(),
});

export interface CursorCodec<Key extends readonly unknown[]> {
  encode(key: Key): string;
  decode(cursor: string): Key | null;
}

function toBase64Url(text: string): string {
  if (typeof Buffer !== "undefined") return Buffer.from(text, "utf8").toString("base64url");
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  if (typeof Buffer !== "undefined") return Buffer.from(value, "base64url").toString("utf8");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function createJsonCursorCodec<Key extends readonly unknown[]>(): CursorCodec<Key> {
  return {
    encode(key) {
      return toBase64Url(JSON.stringify(key));
    },
    decode(cursor) {
      try {
        const parsed = JSON.parse(fromBase64Url(cursor)) as unknown;
        return Array.isArray(parsed) ? (parsed as unknown as Key) : null;
      } catch {
        return null;
      }
    },
  };
}

export type PageQuery = z.infer<typeof pageQuerySchema>;
export type PageMeta = z.infer<typeof pageMetaSchema>;
