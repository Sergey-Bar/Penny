/** Decodes a numeric HTML/XML character reference, keeping malformed values literal. */
export function decodeNumericEntity(whole: string, code: number): string {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return whole;
  if (code >= 0xd800 && code <= 0xdfff) return whole;
  return String.fromCodePoint(code);
}
