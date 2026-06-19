import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardHome() {
  const supabase = createClient();

  const [{ data: dependents }, { data: unresolved }] = await Promise.all([
    supabase
      .from("dependent_profiles")
      .select("id, internal_display_name, lost_mode_enabled, active_qr_status")
      .order("created_at", { ascending: false }),
    supabase
      .from("scan_events")
      .select("id")
      .eq("resolved", false),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Your dependents</h1>
        <Link href="/dashboard/dependents/new" className="btn-primary w-auto px-5">
          + Add dependent
        </Link>
      </div>

      {unresolved && unresolved.length > 0 && (
        <Link
          href="/dashboard/events"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 font-medium text-amber-900"
        >
          🔔 {unresolved.length} unresolved alert
          {unresolved.length === 1 ? "" : "s"} — review now →
        </Link>
      )}

      {!dependents || dependents.length === 0 ? (
        <div className="card text-center text-slate-600">
          <p className="mb-3">No dependents yet.</p>
          <Link href="/dashboard/dependents/new" className="btn-primary mx-auto w-auto px-6">
            Add your first dependent
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {dependents.map((d) => (
            <li key={d.id}>
              <Link
                href={`/dashboard/dependents/${d.id}`}
                className="card flex items-center justify-between hover:border-brand"
              >
                <div>
                  <div className="font-semibold">{d.internal_display_name}</div>
                  <div className="mt-1 flex gap-2 text-xs">
                    {d.lost_mode_enabled && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                        Lost mode on
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        d.active_qr_status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      QR {d.active_qr_status}
                    </span>
                  </div>
                </div>
                <span aria-hidden>→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
