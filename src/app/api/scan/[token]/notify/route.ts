import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashedClientIp } from "@/lib/hash";
import { rateLimit } from "@/lib/ratelimit";
import { isWellFormedToken } from "@/lib/tokens";
import { publicEnv } from "@/lib/env";
import { sendGuardianAlert } from "@/lib/notify/email";
import { getSmsProvider } from "@/lib/notify/sms";

export const dynamic = "force-dynamic";

const Body = z.object({
  message: z.string().max(1000).nullish(),
  callback: z.string().max(40).nullish(),
  kind: z.enum(["general", "medical"]).default("general"),
  location: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(100000).optional(),
    })
    .nullish(),
});

export async function POST(
  request: Request,
  { params }: { params: { token: string } },
) {
  const token = params.token;
  if (!isWellFormedToken(token)) {
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 400 });
  }

  const ipHash = hashedClientIp();

  // Layer 1 rate limit: 5 notifications / 5 min per source.
  const rl = await rateLimit("notify", ipHash ?? "anon", 5, 5 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, reason: "rate_limited" }, { status: 429 });
  }

  let parsed: z.infer<typeof Body>;
  try {
    parsed = Body.parse(await request.json());
  } catch {
    return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  }

  const userAgent = request.headers.get("user-agent")?.slice(0, 255) ?? null;
  const admin = createAdminClient();

  // Layer 2: the RPC runs its own SQL-backed checks and writes the audit log.
  const { data, error } = await admin.rpc("public_record_notification", {
    p_token: token,
    p_message: parsed.message ?? null,
    p_callback: parsed.callback ?? null,
    p_lat: parsed.location?.lat ?? null,
    p_lng: parsed.location?.lng ?? null,
    p_accuracy: parsed.location?.accuracy ?? null,
    p_kind: parsed.kind,
    p_ip_hash: ipHash,
    p_user_agent: userAgent,
  });

  const result = data as { ok: boolean; scan_event_id?: string; reason?: string } | null;
  if (error || !result?.ok) {
    const reason = result?.reason ?? "error";
    const code = reason === "rate_limited" ? 429 : reason === "inactive" ? 410 : 400;
    return NextResponse.json({ ok: false, reason }, { status: code });
  }

  // Fire the guardian alert. We read only what the alert needs — the guardian's
  // own notify address + their internal label — via the service-role client.
  // No medical data is read or sent here.
  await dispatchAlert(admin, result.scan_event_id!).catch((err) =>
    console.error("[notify] alert dispatch failed", err),
  );

  return NextResponse.json({ ok: true });
}

async function dispatchAlert(
  admin: ReturnType<typeof createAdminClient>,
  scanEventId: string,
) {
  const { data: ev } = await admin
    .from("scan_events")
    .select(
      "id, created_at, is_lost_mode, finder_message, finder_callback, finder_lat, finder_lng, dependent_id, guardian_id",
    )
    .eq("id", scanEventId)
    .single();
  if (!ev) return;

  const [{ data: guardian }, { data: dep }, { data: reveal }] = await Promise.all([
    admin.from("guardians").select("notify_email, notify_sms, email").eq("id", ev.guardian_id).single(),
    admin.from("dependent_profiles").select("internal_display_name").eq("id", ev.dependent_id).single(),
    admin
      .from("reveal_requests")
      .select("kind")
      .eq("scan_event_id", scanEventId)
      .maybeSingle(),
  ]);

  const to = guardian?.notify_email || guardian?.email;
  if (!to) return;

  const mapUrl =
    ev.finder_lat != null && ev.finder_lng != null
      ? `https://www.google.com/maps?q=${ev.finder_lat},${ev.finder_lng}`
      : null;

  await sendGuardianAlert({
    to,
    dependentLabel: dep?.internal_display_name ?? "your dependent",
    scannedAt: new Date(ev.created_at),
    isLostMode: ev.is_lost_mode,
    isMedical: reveal?.kind === "medical",
    finderMessage: ev.finder_message,
    finderCallback: ev.finder_callback,
    mapUrl,
    dashboardUrl: `${publicEnv.appUrl}/dashboard/events`,
  });

  if (guardian?.notify_sms) {
    await getSmsProvider()
      .send(
        guardian.notify_sms,
        `SafeRelay: ${dep?.internal_display_name ?? "a dependent"}'s tag was scanned${
          ev.is_lost_mode ? " (LOST MODE)" : ""
        }. Open your dashboard.`,
      )
      .catch(() => {});
  }
}
