"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import type { SafeScanPayload } from "@/lib/types";

type Actions = NonNullable<SafeScanPayload["actions"]>;

type Status = "idle" | "sending" | "sent" | "error";

export default function ScanActions({
  token,
  actions,
}: {
  token: string;
  actions: Actions;
}) {
  const [message, setMessage] = useState("");
  const [callback, setCallback] = useState("");
  const [shareLocation, setShareLocation] = useState(false);
  const [coords, setCoords] = useState<GeolocationCoordinates | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [locStatus, setLocStatus] = useState<"idle" | "asking" | "ok" | "denied">("idle");

  // Location is requested ONLY after an explicit opt-in tap + browser consent.
  // It is held in component state and sent in the POST body — NEVER in the URL.
  function requestLocation() {
    if (!navigator.geolocation) {
      setLocStatus("denied");
      return;
    }
    setLocStatus("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords(pos.coords);
        setShareLocation(true);
        setLocStatus("ok");
      },
      () => setLocStatus("denied"),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  async function submit(kind: "general" | "medical") {
    setStatus("sending");
    try {
      const res = await fetch(`/api/scan/${encodeURIComponent(token)}/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.trim() || null,
          callback: callback.trim() || null,
          kind,
          location:
            shareLocation && coords
              ? {
                  lat: coords.latitude,
                  lng: coords.longitude,
                  accuracy: coords.accuracy,
                }
              : null,
        }),
      });
      const json = await res.json();
      setStatus(res.ok && json.ok ? "sent" : "error");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-center text-emerald-900">
        <div className="mb-2 text-3xl">✅</div>
        <p className="text-tap font-semibold">{t("scan.sent")}</p>
        <p className="mt-1 text-sm">
          If this is an emergency, please keep this person safe and call
          emergency services.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-3">
        <label className="label" htmlFor="msg">
          Add a note for the guardian (optional)
        </label>
        <textarea
          id="msg"
          className="input min-h-[88px]"
          placeholder={t("scan.messagePlaceholder")}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1000}
        />
        <input
          className="input"
          placeholder={t("scan.callbackPlaceholder")}
          value={callback}
          onChange={(e) => setCallback(e.target.value)}
          inputMode="tel"
          maxLength={40}
        />

        {actions.share_location && (
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-2 text-sm text-slate-600">{t("scan.locationConsent")}</p>
            {locStatus === "ok" ? (
              <p className="text-sm font-medium text-emerald-700">
                📍 Location ready — it will be sent with your notification.
              </p>
            ) : (
              <button type="button" className="btn-neutral" onClick={requestLocation}>
                📍 {t("scan.shareLocation")}
              </button>
            )}
            {locStatus === "denied" && (
              <p className="mt-2 text-sm text-slate-500">
                No problem — you can still notify the guardian without location.
              </p>
            )}
          </div>
        )}
      </div>

      {actions.notify_guardian && (
        <button
          type="button"
          className="btn-primary"
          disabled={status === "sending"}
          onClick={() => submit("general")}
        >
          {status === "sending" ? "Sending…" : `🔔 ${t("scan.notify")}`}
        </button>
      )}

      {actions.request_medical && (
        <button
          type="button"
          className="btn-neutral border-amber-300 text-amber-900"
          disabled={status === "sending"}
          onClick={() => {
            if (
              confirm(
                t("scan.callEmergencyHint") +
                  "\n\nContinue to notify the guardian and request medical info?",
              )
            ) {
              submit("medical");
            }
          }}
        >
          🚑 {t("scan.requestMedical")}
        </button>
      )}

      {status === "error" && (
        <p className="text-center text-sm text-danger">
          Something went wrong. Please try again, or call emergency services.
        </p>
      )}
    </div>
  );
}
