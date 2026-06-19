import Link from "next/link";
import { createDependent } from "../../actions";

export default function NewDependentPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/dashboard" className="text-sm text-brand">← Back</Link>
        <h1 className="mt-2 text-2xl font-bold">Add a dependent</h1>
        <p className="text-slate-600">
          This information is private. None of it is ever shown on the public
          scan page — you decide what to share, case by case.
        </p>
      </div>

      <form action={createDependent} className="card flex flex-col gap-5">
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 font-semibold">Identity (private)</legend>
          <div>
            <label className="label" htmlFor="name">Internal label / name *</label>
            <input id="name" name="internal_display_name" required className="input"
              placeholder="e.g. Lola Maria" />
            <p className="mt-1 text-xs text-slate-500">
              Only you see this. It is never published.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="nickname">Nickname (optional)</label>
            <input id="nickname" name="nickname" className="input" />
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 font-semibold">
            Medical (private — released only with your approval)
          </legend>
          <div>
            <label className="label" htmlFor="allergies">Severe allergies</label>
            <input id="allergies" name="allergies" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="medications">Critical medications</label>
            <input id="medications" name="medications" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="critical_medical_notes">Critical medical notes</label>
            <textarea id="critical_medical_notes" name="critical_medical_notes"
              className="input min-h-[80px]" />
          </div>
          <div>
            <label className="label" htmlFor="emergency_instructions">Emergency / handling instructions</label>
            <textarea id="emergency_instructions" name="emergency_instructions"
              className="input min-h-[80px]" />
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Support modes (internal only)</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="child_safety_mode" value="true" />
            Child safety mode
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="dementia_support_mode" value="true" />
            Dementia support mode
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="medical_alert_mode" value="true" />
            Medical alert mode
          </label>
          <p className="text-xs text-slate-500">
            These adjust internal handling and alert priority. They are never
            shown to a finder and never label the person as vulnerable.
          </p>
        </fieldset>

        <button type="submit" className="btn-primary">Create dependent & generate QR</button>
      </form>
    </div>
  );
}
