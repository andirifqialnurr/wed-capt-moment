import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const serif = localFont({ src: "../../public/fonts/cormorant-garamond.woff2", variable: "--font-serif", weight: "400 600", display: "swap" });
const sans = localFont({ src: "../../public/fonts/source-sans-3.woff2", variable: "--font-sans", weight: "400 600", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Alya & Raka | Demo Undangan Ivory Botanical", template: "%s | Alya & Raka · Demo" },
  description: "Contoh undangan pernikahan floral dengan berbagi momen dan studio twibbon. Data acara dan foto adalah demo.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fbf7ef" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body className={`${serif.variable} ${sans.variable}`}><a className="skip-link" href="#main">Lewati ke konten</a>{children}</body></html>;
}
