import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashedClientIp } from "@/lib/hash";
import { isWellFormedToken } from "@/lib/tokens";
import { publicEnv } from "@/lib/env";
import { t } from "@/lib/i18n";
import type { SafeScanPayload } from "@/lib/types";
import { headers } from "next/headers";
import ScanActions from "./ScanActions";

export const dynamic = "force-dynamic"; // never cache a scan response

// This page is the ONLY anonymous-facing profile surface. It receives ONLY the
// whitelisted safe payload from public_scan_payload(). There is no code path
// here — or anywhere reachable from the browser — to fetch the dependent's
// name, photo, medical data, or address.
export default async function ScanPage({
  params,
}: {
  params: { token: string };
}) {
  const token = params.token;
  if (!isWellFormedToken(token)) notFound();

  const ipHash = hashedClientIp();
  const userAgent = headers().get("user-agent")?.slice(0, 255) ?? null;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("public_scan_payload", {
    p_token: token,
    p_ip_hash: ipHash,
    p_user_agent: userAgent,
  });

  const payload = (data ?? { status: "invalid" }) as SafeScanPayload;

  if (error || payload.status === "invalid" || payload.status === "inactive") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-5xl">🔒</div>
        <h1 className="text-2xl font-bold">{t("scan.inactive")}</h1>
        <p className="text-slate-600">
          This QR tag is not active. If someone needs help, please contact local
          emergency services.
        </p>
        <a href={`tel:${publicEnv.emergencyNumber}`} className="btn-emergency mt-2">
          📞 {t("scan.callEmergency")} ({publicEnv.emergencyNumber})
        </a>
      </main>
    );
  }

  if (payload.status === "rate_limited") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold">Please try again in a moment.</h1>
        <a href={`tel:${publicEnv.emergencyNumber}`} className="btn-emergency mt-2">
          📞 {t("scan.callEmergency")} ({publicEnv.emergencyNumber})
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 p-5">
      <header className="pt-6 text-center">
        <div className="mb-2 text-4xl" aria-hidden>
          🤝
        </div>
        <h1 className="text-2xl font-bold leading-tight">{t("scan.headline")}</h1>
        <p className="mt-2 text-tap text-slate-600">{t("scan.subtext")}</p>
      </header>

      {payload.lost_mode && payload.lost_mode_message && (
        <div
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900"
          role="status"
        >
          {payload.lost_mode_message}
        </div>
      )}

      {/* Emergency services is ALWAYS prominent and never gated behind any
          approval — a finder must never be stuck waiting on a guardian. */}
      <a
        href={`tel:${publicEnv.emergencyNumber}`}
        className="btn-emergency"
        aria-label={`Call emergency services ${publicEnv.emergencyNumber}`}
      >
        📞 {t("scan.callEmergency")} ({publicEnv.emergencyNumber})
      </a>

      <ScanActions token={token} actions={payload.actions!} />

      <footer className="mt-auto pt-6 text-center text-xs text-slate-400">
        SafeRelay QR · No personal or medical information is shown on this page.
        The guardian decides what to share.
      </footer>
    </main>
  );
}
