import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashedClientIp } from "@/lib/hash";
import { isWellFormedToken } from "@/lib/tokens";
import { publicEnv } from "@/lib/env";
import { t } from "@/lib/i18n";
import type { RevealPayloadResult } from "@/lib/types";

export const dynamic = "force-dynamic";

// Renders a guardian-approved, time-limited reveal link. The payload is the
// FROZEN SNAPSHOT the guardian chose at creation — never the live profile. The
// RPC enforces expiry, revocation, and the view cap.
const FIELD_LABELS: Record<string, string> = {
  callback_number: "Call this number",
  nickname: "Name to use",
  handling_instructions: "How to help",
  handover_instructions: "Handover instructions",
  severe_allergies: "Severe allergies",
  critical_medication: "Critical medication",
  emergency_steps: "Emergency steps",
};

export default async function RevealPage({
  params,
}: {
  params: { link: string };
}) {
  if (!isWellFormedToken(params.link)) notFound();

  const admin = createAdminClient();
  const { data } = await admin.rpc("public_reveal_payload", {
    p_link_token: params.link,
    p_ip_hash: hashedClientIp(),
  });

  const result = (data ?? { status: "invalid" }) as RevealPayloadResult;

  if (result.status !== "active") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-5xl">⌛</div>
        <h1 className="text-xl font-bold">{t("reveal.expired")}</h1>
        <a href={`tel:${publicEnv.emergencyNumber}`} className="btn-emergency mt-2">
          📞 {t("scan.callEmergency")} ({publicEnv.emergencyNumber})
        </a>
      </main>
    );
  }

  const payload = result.payload ?? {};
  const entries = Object.entries(payload).filter(([, v]) => v);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 p-5">
      <header className="pt-6">
        <p className="text-sm font-medium uppercase tracking-wide text-brand">
          {t("reveal.title")}
        </p>
        <h1 className="text-2xl font-bold">
          {result.kind === "medical" ? "Emergency medical info" : "Shared details"}
        </h1>
        {result.expires_at && (
          <p className="mt-1 text-sm text-slate-500">
            This information expires {new Date(result.expires_at).toLocaleString()}.
          </p>
        )}
      </header>

      {result.kind === "medical" && (
        <div className="rounded-xl border border-danger/30 bg-red-50 p-4 text-danger">
          {t("scan.callEmergencyHint")}
        </div>
      )}

      <div className="card flex flex-col divide-y divide-slate-100">
        {entries.map(([key, value]) => (
          <div key={key} className="py-3 first:pt-0 last:pb-0">
            <div className="text-sm font-medium text-slate-500">
              {FIELD_LABELS[key] ?? key}
            </div>
            {key === "callback_number" ? (
              <a href={`tel:${value}`} className="text-tap font-semibold text-brand">
                {value}
              </a>
            ) : (
              <div className="text-tap text-slate-900">{value}</div>
            )}
          </div>
        ))}
      </div>

      <a href={`tel:${publicEnv.emergencyNumber}`} className="btn-emergency">
        📞 {t("scan.callEmergency")} ({publicEnv.emergencyNumber})
      </a>

      <footer className="mt-auto pt-6 text-center text-xs text-slate-400">
        Shared by the guardian for this situation only. This is not the full
        profile.
      </footer>
    </main>
  );
}
