import "server-only";
import { randomBytes } from "crypto";

/**
 * Generate a URL-safe credential token.
 *
 * 32 random bytes = 256 bits of entropy (well above the 128-bit requirement),
 * base64url-encoded with padding stripped. Unguessable and non-sequential.
 */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Tokens accepted by the public RPCs: URL-safe base64, length >= 20. */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,}$/.test(token);
}
