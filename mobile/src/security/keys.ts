import * as Crypto from "expo-crypto";
import { deriveKeyPair, type DeviceKeyPair } from "./signing";
import { base64urlDecode, base64urlEncode } from "./encoding";

/** Access token lives in memory only, never in persisted storage or logs. */
let accessTokenMemory: string | null = null;

export function getAccessTokenInMemory(): string | null {
  return accessTokenMemory;
}

export function setAccessTokenInMemory(token: string | null): void {
  accessTokenMemory = token;
}

export function clearAccessTokenInMemory(): void {
  accessTokenMemory = null;
}

export function randomBytes(length: number): Uint8Array {
  return Crypto.getRandomBytes(length);
}

export function createNonce(): string {
  return base64urlEncode(randomBytes(18));
}

export function createKeyId(): string {
  return `k-${base64urlEncode(randomBytes(9))}`;
}

export function generateDeviceKeyPair(): DeviceKeyPair {
  return deriveKeyPair(randomBytes(32), createKeyId());
}

export function exportPrivateKey(key: DeviceKeyPair): string {
  return base64urlEncode(key.privateKey);
}

export function importPrivateKey(encoded: string, keyId: string): DeviceKeyPair {
  return deriveKeyPair(base64urlDecode(encoded), keyId);
}
