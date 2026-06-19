import { createClient } from "@/lib/supabase/server";
import { updateGuardianSettings, deleteAccount } from "../actions";
import type { Guardian } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: guardian } = await supabase
    .from("guardians")
    .select("*")
    .eq("id", user!.id)
    .single<Guardian>();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <section className="card flex flex-col gap-4">
        <h2 className="font-semibold">Notifications</h2>
        <form action={updateGuardianSettings} className="flex flex-col gap-4">
          <div>
            <label className="label" htmlFor="full_name">Your name</label>
            <input id="full_name" name="full_name" className="input"
              defaultValue={guardian?.full_name ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="notify_email">Alert email</label>
            <input id="notify_email" name="notify_email" type="email" className="input"
              defaultValue={guardian?.notify_email ?? guardian?.email ?? ""} />
            <p className="mt-1 text-xs text-slate-500">Where scan alerts are sent.</p>
          </div>
          <div>
            <label className="label" htmlFor="notify_sms">Alert SMS number (optional)</label>
            <input id="notify_sms" name="notify_sms" className="input" inputMode="tel"
              defaultValue={guardian?.notify_sms ?? ""} />
            <p className="mt-1 text-xs text-slate-500">
              SMS delivery is available once an SMS provider is configured.
            </p>
          </div>
          <button className="btn-primary w-auto px-5">Save settings</button>
        </form>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">Your data (RA 10173)</h2>
        <p className="text-sm text-slate-600">
          Export everything you control as JSON, or permanently delete your
          account and all dependent data.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/export" className="btn-neutral w-auto px-5">⬇️ Export my data</a>
        </div>
      </section>

      <section className="card border-danger/30 flex flex-col gap-3">
        <h2 className="font-semibold text-danger">Delete account</h2>
        <p className="text-sm text-slate-600">
          This permanently deletes your account and every dependent, token, scan,
          and reveal link. This cannot be undone.
        </p>
        <form action={deleteAccount}>
          <button className="btn-neutral w-auto border-danger/40 px-5 text-danger">
            Delete my account permanently
          </button>
        </form>
      </section>
    </div>
  );
}
