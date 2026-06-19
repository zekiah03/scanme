import "server-only";
import { serverEnv } from "@/lib/env";

/**
 * Lightweight rate limiting for the public endpoints.
 *
 * Two layers, defence in depth:
 *  1. This module — a fast first gate. Uses Upstash Redis if configured
 *     (durable + shared across serverless instances), otherwise falls back to a
 *     best-effort in-memory bucket (per-instance only — fine for dev / low
 *     traffic, but configure Upstash for production).
 *  2. The database RPCs (public_scan_payload / public_record_notification) run
 *     their own SQL-backed anomaly checks (scans per IP, distinct tags per IP).
 *     Even if layer 1 is bypassed, layer 2 still applies.
 */

type Result = { ok: boolean; remaining: number };

const memory = new Map<string, { count: number; resetAt: number }>();

function memoryLimit(key: string, limit: number, windowMs: number): Result {
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt < now) {
    memory.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }
  entry.count += 1;
  return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count) };
}

async function upstashLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<Result | null> {
  const { upstashUrl, upstashToken } = serverEnv();
  if (!upstashUrl || !upstashToken) return null;

  const windowSec = Math.ceil(windowMs / 1000);
  // INCR then set EXPIRE on first hit, via the Upstash REST pipeline.
  const res = await fetch(`${upstashUrl}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${upstashToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", key],
      ["EXPIRE", key, String(windowSec), "NX"],
    ]),
    cache: "no-store",
  });
  if (!res.ok) return null; // fail open to the memory layer + DB checks
  const data = (await res.json()) as Array<{ result: number }>;
  const count = data[0]?.result ?? 1;
  return { ok: count <= limit, remaining: Math.max(0, limit - count) };
}

/**
 * @param bucket logical name, e.g. "scan" or "notify"
 * @param id     caller identity, typically the hashed IP
 */
export async function rateLimit(
  bucket: string,
  id: string,
  limit: number,
  windowMs: number,
): Promise<Result> {
  const key = `srq:rl:${bucket}:${id}`;
  const viaUpstash = await upstashLimit(key, limit, windowMs).catch(() => null);
  return viaUpstash ?? memoryLimit(key, limit, windowMs);
}
