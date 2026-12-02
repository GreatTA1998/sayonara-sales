import type { Metadata, Viewport } from "next";
import AppShell from "@/components/app-shell";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Sayonara Sales",
  description: "効率的なお引越しセール",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Sayonara Sales",
    locale: "ja_JP",
    title: "Sayonara Sales",
    description: "効率的なお引越しセール",
  },
  twitter: {
    card: "summary",
    title: "Sayonara Sales",
    description: "効率的なお引越しセール",
  },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
