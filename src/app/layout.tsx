import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SafeRelay QR",
  description:
    "Privacy-first emergency relay. Notify a guardian without revealing any personal or medical information. Relay, not Reveal.",
  robots: { index: false, follow: false }, // scan pages must never be indexed
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1d4ed8",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
