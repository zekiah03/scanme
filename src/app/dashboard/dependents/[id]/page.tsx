import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { qrDataUrl, scanUrl } from "@/lib/qr";
import {
  updateDependent,
  updateLostModeForm,
  rotateTokenForm,
  revokeTokenForm,
  deleteDependentForm,
} from "../../actions";
import RevealLinkCreator from "./RevealLinkCreator";
import type { DependentProfile, QrToken, TemporaryRevealLink } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DependentPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createClient();

  const { data: dep } = await supabase
    .from("dependent_profiles")
    .select("*")
    .eq("id", params.id)
    .single<DependentProfile>();
  if (!dep) notFound();

  const [{ data: token }, { data: links }, { data: pending }] = await Promise.all([
    supabase
      .from("qr_tokens")
      .select("*")
      .eq("dependent_id", dep.id)
      .eq("status", "active")
      .maybeSingle<QrToken>(),
    supabase
      .from("temporary_reveal_links")
      .select("*")
      .eq("dependent_id", dep.id)
      .order("created_at", { ascending: false })
      .limit(10)
      .returns<TemporaryRevealLink[]>(),
    supabase
      .from("reveal_requests")
      .select("id, kind, created_at")
      .eq("dependent_id", dep.id)
      .eq("state", "pending"),
  ]);

  const qrImg = token ? await qrDataUrl(token.token) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/dashboard" className="text-sm text-brand">← Dependents</Link>
          <h1 className="mt-1 text-2xl font-bold">{dep.internal_display_name}</h1>
        </div>
      </div>

      {pending && pending.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
          🔔 A finder has requested{" "}
          {pending.some((p) => p.kind === "medical") ? "emergency medical " : ""}
          information. Review the request and, if appropriate, create a reveal
          link below. Nothing is shared until you do.
        </div>
      )}

      {/* ── QR + token ──────────────────────────────────────────────────── */}
      <section className="card flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col items-center gap-2">
          {qrImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrImg} alt="QR code" className="h-44 w-44" />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-slate-100 text-center text-sm text-slate-500">
              No active QR. Rotate to issue one.
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-3">
          <div>
            <div className="label">Scan URL</div>
            <code className="block break-all rounded bg-slate-100 p-2 text-xs">
              {token ? scanUrl(token.token) : "—"}
            </code>
            <p className="mt-1 text-xs text-slate-500">
              This page shows finders only a neutral support message — never any
              private data.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {token && (
              <Link
                href={`/dashboard/dependents/${dep.id}/print`}
                className="btn-neutral w-auto px-4 text-base"
                target="_blank"
              >
                🖨️ Print tag
              </Link>
            )}
            <form action={rotateTokenForm}>
              <input type="hidden" name="dependent_id" value={dep.id} />
              <button className="btn-neutral w-auto px-4 text-base">🔁 Rotate token</button>
            </form>
            {token && (
              <form action={revokeTokenForm}>
                <input type="hidden" name="dependent_id" value={dep.id} />
                <button className="btn-neutral w-auto border-danger/40 px-4 text-base text-danger">
                  ⛔ Revoke
                </button>
              </form>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Rotating issues a new QR and invalidates the old one immediately.
          </p>
        </div>
      </section>

      {/* ── Lost mode ──────────────────────────────────────────────────── */}
      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">Lost mode</h2>
        <p className="text-sm text-slate-600">
          Lost mode raises alert priority and notifies emergency contacts. The
          public page never says &ldquo;lost&rdquo; or names any condition — it
          shows only a safe, neutral message.
        </p>
        <form action={updateLostModeForm} className="flex flex-col gap-3">
          <input type="hidden" name="dependent_id" value={dep.id} />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              name="enabled"
              value="true"
              defaultChecked={dep.lost_mode_enabled}
            />
            Lost mode {dep.lost_mode_enabled ? "is ON" : "is off"}
          </label>
          <div>
            <label className="label" htmlFor="safe_message">
              Safe public message (shown to finders when lost mode is on)
            </label>
            <textarea
              id="safe_message"
              name="safe_message"
              className="input min-h-[80px]"
              defaultValue={dep.lost_mode_safe_message ?? ""}
              placeholder="The guardian has been notified. If it's safe, please stay with this person in a safe public place…"
            />
          </div>
          <button className="btn-primary w-auto px-5">Save lost mode</button>
        </form>
      </section>

      {/* ── Approved disclosure (reveal links) ─────────────────────────── */}
      <RevealLinkCreator dependentId={dep.id} existingLinks={links ?? []} />

      {/* ── Edit private profile ───────────────────────────────────────── */}
      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">Private profile</h2>
        <form
          action={updateDependent.bind(null, dep.id)}
          className="flex flex-col gap-4"
        >
          <div>
            <label className="label" htmlFor="name">Internal label / name</label>
            <input id="name" name="internal_display_name" className="input"
              defaultValue={dep.internal_display_name} />
          </div>
          <div>
            <label className="label" htmlFor="allergies">Severe allergies</label>
            <input id="allergies" name="allergies" className="input"
              defaultValue={dep.allergies ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="medications">Critical medications</label>
            <input id="medications" name="medications" className="input"
              defaultValue={dep.medications ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="critical_medical_notes">Critical medical notes</label>
            <textarea id="critical_medical_notes" name="critical_medical_notes"
              className="input min-h-[80px]" defaultValue={dep.critical_medical_notes ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="emergency_instructions">Emergency / handling instructions</label>
            <textarea id="emergency_instructions" name="emergency_instructions"
              className="input min-h-[80px]" defaultValue={dep.emergency_instructions ?? ""} />
          </div>
          <button className="btn-primary w-auto px-5">Save profile</button>
        </form>
      </section>

      {/* ── Danger zone ────────────────────────────────────────────────── */}
      <section className="card border-danger/30">
        <h2 className="font-semibold text-danger">Delete dependent</h2>
        <p className="mb-3 text-sm text-slate-600">
          Permanently deletes this dependent and all associated tokens, scans,
          and reveal links. This cannot be undone.
        </p>
        <form action={deleteDependentForm}>
          <input type="hidden" name="dependent_id" value={dep.id} />
          <button className="btn-neutral w-auto border-danger/40 px-5 text-danger">
            Delete permanently
          </button>
        </form>
      </section>
    </div>
  );
}
