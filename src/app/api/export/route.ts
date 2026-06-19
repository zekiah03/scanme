import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

// Guardian-initiated data export (RA 10173 data subject right). Returns all data
// the guardian controls as a single JSON download. RLS guarantees the queries
// only ever return this guardian's own rows.
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const [guardian, dependents, contacts, tokens, scans, reveals, links] =
    await Promise.all([
      supabase.from("guardians").select("*").eq("id", user.id).single(),
      supabase.from("dependent_profiles").select("*"),
      supabase.from("emergency_contacts").select("*"),
      supabase.from("qr_tokens").select("*"),
      supabase.from("scan_events").select("*"),
      supabase.from("reveal_requests").select("*"),
      supabase.from("temporary_reveal_links").select("*"),
    ]);

  const exportPayload = {
    exported_at: new Date().toISOString(),
    guardian: guardian.data,
    dependent_profiles: dependents.data ?? [],
    emergency_contacts: contacts.data ?? [],
    qr_tokens: tokens.data ?? [],
    scan_events: scans.data ?? [],
    reveal_requests: reveals.data ?? [],
    temporary_reveal_links: links.data ?? [],
  };

  await audit({ actor: "guardian", actorId: user.id, action: "data.export" });

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="saferelay-export-${Date.now()}.json"`,
    },
  });
}
