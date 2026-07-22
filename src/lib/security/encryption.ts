import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "@/lib/env.server";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const VERSION = "v1";

function getKey(): Buffer {
  return Buffer.from(env.GOOGLE_TOKEN_ENCRYPTION_KEY, "base64");
}

/** Encrypts a plaintext string with AES-256-GCM. Format: `v1:<iv>.<ciphertext>.<authTag>` (base64). */
export function encrypt(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    VERSION,
    [iv.toString("base64"), ciphertext.toString("base64"), authTag.toString("base64")].join("."),
  ].join(":");
}

/** Decrypts a string produced by {@link encrypt}. Throws if the payload is malformed or the auth tag doesn't verify. */
export function decrypt(payload: string): string {
  const [version, body] = payload.split(":", 2);
  if (version !== VERSION || !body) {
    throw new Error("Unsupported or malformed encrypted payload.");
  }

  const [ivB64, ciphertextB64, authTagB64] = body.split(".");
  if (!ivB64 || !ciphertextB64 || !authTagB64) {
    throw new Error("Malformed encrypted payload.");
  }

  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(authTagB64, "base64"));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextB64, "base64")),
    decipher.final(),
  ]);

  return plaintext.toString("utf8");
}
