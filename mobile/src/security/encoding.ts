const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function base64urlEncode(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    output += ALPHABET[(triple >> 18) & 63];
    output += ALPHABET[(triple >> 12) & 63];
    if (b !== undefined) output += ALPHABET[(triple >> 6) & 63];
    if (c !== undefined) output += ALPHABET[triple & 63];
  }
  return output;
}

export function base64urlDecode(value: string): Uint8Array {
  const cleaned = value.replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]*$/.test(cleaned) || cleaned.length % 4 === 1) {
    throw new Error("invalid base64url");
  }
  const output: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of cleaned) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("invalid base64url");
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(output);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}
