import "server-only";
import { createHmac } from "crypto";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";

/**
 * We never store raw IP addresses (data minimisation, RA 10173). Instead we
 * keep a salted HMAC so we can still detect abuse patterns (same source hitting
 * many tags) without retaining a directly identifying value.
 */
export function hashIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const { ipHashSalt } = serverEnv();
  return createHmac("sha256", ipHashSalt).update(ip).digest("hex").slice(0, 32);
}

/** Best-effort client IP from common proxy headers (Vercel sets x-forwarded-for). */
export function clientIpFromHeaders(): string | null {
  const h = headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return h.get("x-real-ip");
}

export function hashedClientIp(): string | null {
  return hashIp(clientIpFromHeaders());
}
