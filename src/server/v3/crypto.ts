import "server-only";

import crypto from "node:crypto";
import path from "node:path";
import { dataDir } from "@/server/lib/data-dir";
import { isValidKeyHex, selectKeyStore } from "@/server/lib/key-store";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;

function keyStore() {
  return selectKeyStore("encryption", {
    file: path.join(dataDir(), ".encryption-key"),
    legacyFile: path.join(process.cwd(), "data", ".encryption-key"),
  });
}

function getKey(): Buffer {
  const store = keyStore();
  const stored = store.read();
  if (stored) {
    if (!isValidKeyHex(stored.hex))
      throw new Error(
        "Refusing to use an invalid encryption key; restore the matching key backup.",
      );
    return Buffer.from(stored.hex, "hex");
  }
  const key = crypto.randomBytes(32);
  store.write(key.toString("hex"));
  return key;
}

export interface EncryptedSecret {
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function encryptSecret(plaintext: string): EncryptedSecret {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf-8"), cipher.final()]);
  return { encrypted, iv, authTag: cipher.getAuthTag() };
}

export function encryptSecretHex(plaintext: string): {
  encrypted: string;
  iv: string;
  authTag: string;
} {
  const { encrypted, iv, authTag } = encryptSecret(plaintext);
  return {
    encrypted: encrypted.toString("hex"),
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
  };
}

export function decryptSecret(data: { encrypted: Buffer; iv: Buffer; authTag: Buffer }): string {
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), data.iv);
  decipher.setAuthTag(data.authTag);
  return Buffer.concat([decipher.update(data.encrypted), decipher.final()]).toString("utf-8");
}
