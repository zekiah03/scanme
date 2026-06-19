import "server-only";
import QRCode from "qrcode";
import { publicEnv } from "@/lib/env";

/** The URL a QR code points at for a given token. */
export function scanUrl(token: string): string {
  return `${publicEnv.appUrl}/scan/${token}`;
}

/** Render a QR code for a token as a PNG data URL (for <img src>). */
export async function qrDataUrl(token: string): Promise<string> {
  return QRCode.toDataURL(scanUrl(token), {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 512,
  });
}
