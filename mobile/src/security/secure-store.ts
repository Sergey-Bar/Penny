import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { base64urlEncode } from "./encoding";

const KEYS = {
  privateKey: "penny.device.privateKey",
  deviceId: "penny.device.id",
  keyId: "penny.device.keyId",
  host: "penny.pairing.host",
  refreshToken: "penny.refresh.token",
  cacheKey: "penny.cache.key",
} as const;

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

async function get(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, OPTIONS);
  } catch {
    return null;
  }
}

async function set(key: string, value: string | null): Promise<void> {
  if (value === null) {
    await SecureStore.deleteItemAsync(key, OPTIONS).catch(() => {});
    return;
  }
  await SecureStore.setItemAsync(key, value, OPTIONS);
}

export interface StoredPairing {
  deviceId: string;
  keyId: string;
  host: string;
  privateKey: string;
  refreshToken: string;
}

export async function loadStoredPairing(): Promise<StoredPairing | null> {
  const [deviceId, keyId, host, privateKey, refreshToken] = await Promise.all([
    get(KEYS.deviceId),
    get(KEYS.keyId),
    get(KEYS.host),
    get(KEYS.privateKey),
    get(KEYS.refreshToken),
  ]);
  if (!deviceId || !keyId || !host || !privateKey || !refreshToken) return null;
  return { deviceId, keyId, host, privateKey, refreshToken };
}

export async function saveStoredPairing(pairing: StoredPairing): Promise<void> {
  await set(KEYS.deviceId, pairing.deviceId);
  await set(KEYS.keyId, pairing.keyId);
  await set(KEYS.host, pairing.host);
  await set(KEYS.privateKey, pairing.privateKey);
  await set(KEYS.refreshToken, pairing.refreshToken);
}

export async function updateStoredRefreshToken(refreshToken: string): Promise<void> {
  await set(KEYS.refreshToken, refreshToken);
}

/** Revocation is best-effort until the device reconnects; the server blocks tokens immediately. */
export async function clearStoredPairing(): Promise<void> {
  await Promise.all([
    set(KEYS.deviceId, null),
    set(KEYS.keyId, null),
    set(KEYS.host, null),
    set(KEYS.privateKey, null),
    set(KEYS.refreshToken, null),
  ]);
}

/** Random 32-byte SQLCipher key kept in OS secure storage; never derived from a passcode. */
export async function getOrCreateCacheKey(): Promise<Uint8Array> {
  const existing = await get(KEYS.cacheKey);
  if (existing) {
    try {
      const decoded = decodeBase64Url(existing);
      if (decoded.length === 32) return decoded;
    } catch {
      // fall through to a fresh random key; the cache is disposable
    }
  }
  const key = Crypto.getRandomBytes(32);
  await set(KEYS.cacheKey, base64urlEncode(key));
  return key;
}

function decodeBase64Url(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const cleaned = value.replace(/=+$/, "");
  const output: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of cleaned) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("invalid");
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(output);
}
