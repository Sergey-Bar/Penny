import * as ed from "@noble/ed25519";
import { sha512 } from "@noble/hashes/sha512";
import { sha256 } from "@noble/hashes/sha256";
import {
  companionPairSignaturePayload,
  companionRefreshSignaturePayload,
} from "@penny/contracts";
import { base64urlDecode, base64urlEncode, bytesToHex, utf8 } from "./encoding";

// @noble/ed25519 v2 needs a SHA-512 implementation injected (pure JS, no native crypto needed).
ed.etc.sha512Sync = (...messages: Uint8Array[]) => sha512(ed.etc.concatBytes(...messages));

export interface DeviceKeyPair {
  keyId: string;
  privateKey: Uint8Array;
  publicKey: Uint8Array;
  publicKeyBase64Url: string;
}

export function deriveKeyPair(privateKey: Uint8Array, keyId: string): DeviceKeyPair {
  if (privateKey.length !== 32) throw new Error("device key must be 32 bytes");
  const publicKey = ed.getPublicKey(privateKey);
  return {
    keyId,
    privateKey,
    publicKey,
    publicKeyBase64Url: base64urlEncode(publicKey),
  };
}

export function signBytes(privateKey: Uint8Array, message: Uint8Array): string {
  const signature = ed.sign(message, privateKey);
  return base64urlEncode(signature);
}

export function verifyBytes(
  signatureBase64Url: string,
  message: Uint8Array,
  publicKeyBase64Url: string,
): boolean {
  try {
    const signature = base64urlDecode(signatureBase64Url);
    const publicKey = base64urlDecode(publicKeyBase64Url);
    if (signature.length !== 64 || publicKey.length !== 32) return false;
    return ed.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}

export function signPairingChallenge(
  privateKey: Uint8Array,
  challenge: string,
  code: string,
): string {
  return signBytes(privateKey, utf8(companionPairSignaturePayload(challenge, code)));
}

export function signRefreshRequest(
  privateKey: Uint8Array,
  input: { keyId: string; timestamp: string; nonce: string },
): string {
  return signBytes(privateKey, utf8(companionRefreshSignaturePayload(input)));
}

export function sha256BodyHex(body: string): string {
  return bytesToHex(sha256(utf8(body)));
}

/** Builds the signed request headers; the access token stays in memory only. */
export function buildSignedRequestHeaders(input: {
  privateKey: Uint8Array;
  method: string;
  path: string;
  body: string;
  timestamp: string;
  nonce: string;
}): { timestamp: string; nonce: string; signature: string } {
  const canonicalPath = input.path;
  const payload = `${input.method.toUpperCase()}\n${canonicalPath}\n${sha256BodyHex(input.body)}\n${input.timestamp}\n${input.nonce}`;
  return {
    timestamp: input.timestamp,
    nonce: input.nonce,
    signature: signBytes(input.privateKey, utf8(payload)),
  };
}
