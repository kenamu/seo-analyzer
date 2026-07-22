import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/lib/security/encryption";

describe("encrypt/decrypt", () => {
  it("round-trips a plaintext string", () => {
    const plaintext = "ya29.a0AfH6SMC_example_access_token";
    const encrypted = encrypt(plaintext);
    expect(decrypt(encrypted)).toBe(plaintext);
  });

  it("produces a version-prefixed, non-plaintext ciphertext", () => {
    const plaintext = "super-secret-refresh-token";
    const encrypted = encrypt(plaintext);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(plaintext);
  });

  it("produces different ciphertext for the same plaintext on each call (random IV)", () => {
    const plaintext = "same-input";
    expect(encrypt(plaintext)).not.toBe(encrypt(plaintext));
  });

  it("rejects a malformed payload", () => {
    expect(() => decrypt("not-a-valid-payload")).toThrow();
  });

  it("rejects a payload with an unsupported version", () => {
    expect(() => decrypt("v2:aa.bb.cc")).toThrow();
  });

  it("rejects a tampered ciphertext (auth tag mismatch)", () => {
    const encrypted = encrypt("original-value");
    const [version, body] = encrypted.split(":", 2);
    const [iv, ciphertext, authTag] = body.split(".");
    // Flip the last character of the ciphertext to corrupt it.
    const tamperedCiphertext = ciphertext.slice(0, -1) + (ciphertext.endsWith("A") ? "B" : "A");
    const tampered = `${version}:${iv}.${tamperedCiphertext}.${authTag}`;
    expect(() => decrypt(tampered)).toThrow();
  });
});
