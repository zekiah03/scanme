import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { qrDataUrl, scanUrl } from "@/lib/qr";
import type { QrToken } from "@/lib/types";

export const dynamic = "force-dynamic";

// Print-friendly tag layout. Deliberately neutral: it shows the QR and a generic
// instruction, with NO name, photo, or condition — so a printed wristband or
// card never advertises that the wearer is vulnerable.
export default async function PrintPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createClient();
  const { data: dep } = await supabase
    .from("dependent_profiles")
    .select("id, internal_display_name")
    .eq("id", params.id)
    .single();
  if (!dep) notFound();

  const { data: token } = await supabase
    .from("qr_tokens")
    .select("*")
    .eq("dependent_id", params.id)
    .eq("status", "active")
    .maybeSingle<QrToken>();
  if (!token) notFound();

  const qrImg = await qrDataUrl(token.token);

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <div style={{ maxWidth: 640, margin: "0 auto", padding: 24 }}>
          <p className="no-print" style={{ color: "#64748b", fontSize: 13 }}>
            Print this page (Ctrl/Cmd+P). Cut out a layout below. The internal
            label is shown only for your reference and is on the no-print line —
            it will not appear on the printed tags.
          </p>
          <p className="no-print" style={{ color: "#94a3b8", fontSize: 12 }}>
            For: {dep.internal_display_name}
          </p>

          {/* Card layout */}
          <div style={card}>
            <img src={qrImg} alt="" style={{ width: 180, height: 180 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 18 }}>If I need help, scan this</div>
              <div style={{ color: "#475569", marginTop: 6, fontSize: 14 }}>
                Scanning notifies my guardian. No app needed. You will not see any
                personal information.
              </div>
              <div style={{ color: "#94a3b8", marginTop: 8, fontSize: 11, wordBreak: "break-all" }}>
                {scanUrl(token.token)}
              </div>
            </div>
          </div>

          {/* Wristband layout (narrow) */}
          <div style={{ ...card, maxWidth: 360 }}>
            <img src={qrImg} alt="" style={{ width: 96, height: 96 }} />
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              Scan to notify my guardian
            </div>
          </div>

          {/* Sticker layout (QR only) */}
          <div style={{ ...card, justifyContent: "center", maxWidth: 200 }}>
            <img src={qrImg} alt="" style={{ width: 150, height: 150 }} />
          </div>
        </div>

        <style
          dangerouslySetInnerHTML={{
            __html: `@media print { .no-print { display: none !important; } }`,
          }}
        />
      </body>
    </html>
  );
}

const card: React.CSSProperties = {
  display: "flex",
  gap: 16,
  alignItems: "center",
  border: "2px dashed #cbd5e1",
  borderRadius: 12,
  padding: 16,
  marginTop: 16,
};
