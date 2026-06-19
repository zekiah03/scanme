// Minimal i18n layer. English only for now, but all user-facing copy on the
// public scan path routes through this dictionary so a second locale (e.g.
// Filipino) can be added later without touching components.

export type Locale = "en";

export const defaultLocale: Locale = "en";

const dictionaries = {
  en: {
    "scan.headline": "This person may need assistance.",
    "scan.subtext": "You can notify their guardian. No app or login is required.",
    "scan.notify": "Notify guardian",
    "scan.shareLocation": "Share my location",
    "scan.sendMessage": "Send a message",
    "scan.requestMedical": "Medical emergency? Request emergency medical info",
    "scan.callEmergency": "Call emergency services",
    "scan.callEmergencyHint": "If life is at risk, call emergency services immediately.",
    "scan.locationConsent":
      "Sharing your location helps the guardian reach this person. Your location is sent only to the guardian and never stored in a web link.",
    "scan.messagePlaceholder": "Optional: where are you, and how can the guardian reach you?",
    "scan.callbackPlaceholder": "Optional: a phone number the guardian can call back",
    "scan.sent": "Thank you. The guardian has been notified.",
    "scan.inactive": "This tag is not active.",
    "scan.lostModeSafe":
      "The guardian has been notified. If it's safe, please stay with this person in a safe public place and avoid moving them far unless necessary.",
    "reveal.expired": "This information link has expired.",
    "reveal.title": "Shared by the guardian",
  },
} as const;

export type MessageKey = keyof (typeof dictionaries)["en"];

export function t(key: MessageKey, locale: Locale = defaultLocale): string {
  return dictionaries[locale][key] ?? dictionaries.en[key] ?? key;
}
