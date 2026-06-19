import "server-only";
import { Resend } from "resend";
import { serverEnv } from "@/lib/env";

export type GuardianAlert = {
  to: string;
  dependentLabel: string; // internal label, only ever shown to the guardian
  scannedAt: Date;
  isLostMode: boolean;
  isMedical: boolean;
  finderMessage?: string | null;
  finderCallback?: string | null;
  mapUrl?: string | null;
  dashboardUrl: string;
};

/**
 * Send a guardian an alert that their dependent's tag was scanned.
 *
 * Note: the *guardian* is the data subject's controller, so the alert email may
 * contain the guardian's own internal label + finder-provided info. It still
 * never contains medical data — that stays behind explicit guardian approval.
 */
export async function sendGuardianAlert(alert: GuardianAlert): Promise<void> {
  const { resendApiKey, resendFrom } = serverEnv();
  if (!resendApiKey || !resendFrom) {
    // In dev without Resend configured we log instead of failing the request.
    console.warn("[email] RESEND not configured — alert not sent:", {
      to: alert.to,
      dependent: alert.dependentLabel,
    });
    return;
  }

  const resend = new Resend(resendApiKey);
  const subject = alert.isLostMode
    ? `🔴 URGENT: ${alert.dependentLabel}'s tag was scanned (Lost Mode)`
    : alert.isMedical
      ? `🟠 Medical info requested for ${alert.dependentLabel}`
      : `🔵 ${alert.dependentLabel}'s tag was scanned`;

  const lines = [
    `<h2 style="margin:0 0 8px">${escapeHtml(subject.replace(/^[^ ]+ /, ""))}</h2>`,
    `<p>A SafeRelay QR tag for <strong>${escapeHtml(alert.dependentLabel)}</strong> was just scanned.</p>`,
    `<p><strong>Time:</strong> ${alert.scannedAt.toLocaleString()}</p>`,
  ];
  if (alert.finderMessage)
    lines.push(`<p><strong>Message from finder:</strong> ${escapeHtml(alert.finderMessage)}</p>`);
  if (alert.finderCallback)
    lines.push(`<p><strong>Finder callback:</strong> ${escapeHtml(alert.finderCallback)}</p>`);
  if (alert.mapUrl)
    lines.push(`<p><strong>Shared location:</strong> <a href="${escapeAttr(alert.mapUrl)}">Open in Google Maps</a></p>`);
  if (alert.isMedical)
    lines.push(`<p>The finder requested emergency medical info. Open the dashboard to review and, if appropriate, approve a limited disclosure.</p>`);
  lines.push(
    `<p style="margin-top:16px"><a href="${escapeAttr(alert.dashboardUrl)}" style="background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Open SafeRelay dashboard</a></p>`,
    `<hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb"/>`,
    `<p style="color:#6b7280;font-size:12px">You control what, if anything, is disclosed. No medical or identifying data is shared with anyone until you approve it. Relay, not Reveal.</p>`,
  );

  await resend.emails.send({
    from: resendFrom,
    to: alert.to,
    subject,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px">${lines.join("")}</div>`,
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/`/g, "&#96;");
}
