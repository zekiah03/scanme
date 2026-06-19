"use client";

import { useState } from "react";
import { createRevealLink, revokeRevealLink } from "../../actions";
import { publicEnv } from "@/lib/env";
import type { TemporaryRevealLink } from "@/lib/types";

const FIELDS: { key: string; label: string; medical?: boolean }[] = [
  { key: "callback_number", label: "Callback number" },
  { key: "nickname", label: "Name to use" },
  { key: "handling_instructions", label: "How to help" },
  { key: "handover_instructions", label: "Handover instructions" },
  { key: "severe_allergies", label: "Severe allergies", medical: true },
  { key: "critical_medication", label: "Critical medication", medical: true },
  { key: "emergency_steps", label: "Emergency steps", medical: true },
];

export default function RevealLinkCreator({
  dependentId,
  existingLinks,
}: {
  dependentId: string;
  existingLinks: TemporaryRevealLink[];
}) {
  const [kind, setKind] = useState<"general" | "medical">("general");

  return (
    <section className="card flex flex-col gap-4">
      <div>
        <h2 className="font-semibold">Approved disclosure (reveal link)</h2>
        <p className="text-sm text-slate-600">
          Create a temporary, expiring link that shares <em>only</em> the fields
          you choose — never the full profile. Send it to the finder (e.g. read
          it out, or text the link). It expires and is revocable.
        </p>
      </div>

      <form action={createRevealLink} className="flex flex-col gap-4">
        <input type="hidden" name="dependent_id" value={dependentId} />

        <div className="flex gap-2 text-sm">
          <label className="flex items-center gap-1">
            <input type="radio" name="kind" value="general" checked={kind === "general"}
              onChange={() => setKind("general")} />
            General
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name="kind" value="medical" checked={kind === "medical"}
              onChange={() => setKind("medical")} />
            Medical emergency
          </label>
        </div>

        <div className="grid gap-3">
          {FIELDS.filter((f) => kind === "medical" || !f.medical).map((f) => (
            <div key={f.key}>
              <label className="label" htmlFor={`field_${f.key}`}>
                {f.label}
                {f.medical && (
                  <span className="ml-1 text-xs text-amber-700">(medical)</span>
                )}
              </label>
              <input
                id={`field_${f.key}`}
                name={`field_${f.key}`}
                className="input"
                placeholder="Leave blank to omit"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="ttl_minutes">Expires in (minutes)</label>
            <input id="ttl_minutes" name="ttl_minutes" type="number" min={5} max={1440}
              defaultValue={60} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="max_views">Max views</label>
            <input id="max_views" name="max_views" type="number" min={1} max={100}
              defaultValue={10} className="input" />
          </div>
        </div>

        <button className="btn-primary w-auto px-5">Create reveal link</button>
      </form>

      {existingLinks.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
          <h3 className="text-sm font-semibold text-slate-700">Active links</h3>
          {existingLinks.map((l) => {
            const url = `${publicEnv.appUrl}/reveal/${l.link_token}`;
            const expired = new Date(l.expires_at) < new Date() || l.revoked;
            return (
              <div
                key={l.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"
              >
                <div className="min-w-0">
                  <code className="block truncate">{url}</code>
                  <span className="text-slate-500">
                    {l.kind} · {Object.keys(l.payload).length} field(s) ·{" "}
                    {l.revoked
                      ? "revoked"
                      : expired
                        ? "expired"
                        : `expires ${new Date(l.expires_at).toLocaleString()}`}{" "}
                    · {l.view_count}/{l.max_views} views
                  </span>
                </div>
                {!expired && (
                  <form action={revokeRevealLink.bind(null, l.id, dependentId)}>
                    <button className="rounded bg-white px-2 py-1 text-danger ring-1 ring-danger/30">
                      Revoke
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
