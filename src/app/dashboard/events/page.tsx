import { createClient } from "@/lib/supabase/server";
import { resolveEvent } from "../actions";
import type { ScanEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const supabase = createClient();

  const { data: events } = await supabase
    .from("scan_events")
    .select(
      "id, created_at, is_lost_mode, priority, resolved, finder_message, finder_callback, finder_lat, finder_lng, dependent_id",
    )
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<ScanEvent[]>();

  // Map dependent ids → labels (guardian-only, RLS-scoped).
  const ids = Array.from(new Set((events ?? []).map((e) => e.dependent_id)));
  const { data: deps } = ids.length
    ? await supabase
        .from("dependent_profiles")
        .select("id, internal_display_name")
        .in("id", ids)
    : { data: [] as { id: string; internal_display_name: string }[] };
  const label = new Map((deps ?? []).map((d) => [d.id, d.internal_display_name]));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Alerts</h1>

      {!events || events.length === 0 ? (
        <div className="card text-slate-600">No scans yet.</div>
      ) : (
        <ul className="flex flex-col gap-3">
          {events.map((e) => (
            <li
              key={e.id}
              className={`card flex flex-col gap-2 ${
                e.resolved ? "opacity-60" : ""
              } ${e.is_lost_mode ? "border-amber-300" : ""}`}
            >
              <div className="flex items-center justify-between">
                <div className="font-semibold">
                  {label.get(e.dependent_id) ?? "Dependent"}
                  {e.is_lost_mode && (
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                      Lost mode
                    </span>
                  )}
                </div>
                <time className="text-xs text-slate-500">
                  {new Date(e.created_at).toLocaleString()}
                </time>
              </div>

              {e.finder_message && (
                <p className="text-sm">
                  <span className="text-slate-500">Message: </span>
                  {e.finder_message}
                </p>
              )}
              {e.finder_callback && (
                <p className="text-sm">
                  <span className="text-slate-500">Callback: </span>
                  <a href={`tel:${e.finder_callback}`} className="text-brand">
                    {e.finder_callback}
                  </a>
                </p>
              )}
              {e.finder_lat != null && e.finder_lng != null && (
                <a
                  href={`https://www.google.com/maps?q=${e.finder_lat},${e.finder_lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-brand"
                >
                  📍 Open shared location in Google Maps
                </a>
              )}

              <div className="flex items-center gap-3 pt-1">
                <a
                  href={`/dashboard/dependents/${e.dependent_id}`}
                  className="text-sm text-brand"
                >
                  Manage / create reveal link →
                </a>
                {!e.resolved && (
                  <form action={resolveEvent.bind(null, e.id)} className="ml-auto">
                    <button className="text-sm text-slate-500 hover:text-safe">
                      ✓ Mark resolved
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
