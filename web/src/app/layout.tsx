import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/**
 * Dastkhat (دستخط) — https://github.com/dastyar-io/dastkhat-font
 * SIL OFL 1.1 · based on Vazirmatn · geometric dots UI face.
 * FaNum maps Latin 0-9 glyphs to Persian digits for HUD/stats.
 */
const dastkhat = localFont({
  src: "../fonts/DastkhatFaNum-Variable.woff2",
  weight: "100 900",
  variable: "--font-dastkhat",
  display: "swap",
});

/** Same family, Bar style for brand/display Latin+Persian headlines. */
const dastkhatDisplay = localFont({
  src: "../fonts/DastkhatBar-Variable.woff2",
  weight: "100 900",
  variable: "--font-dastkhat-display",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "فوتبالیکا | Footballica",
  description: "پروتوتایپ Game UI کوییز فوتبال نوبتی — Ship MVP v1.1",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#111B28",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${dastkhat.variable} ${dastkhatDisplay.variable} h-full`}
    >
      <body className={`${dastkhat.className} min-h-full antialiased`}>{children}</body>
    </html>
  );
}
