import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const cinzel = localFont({ src: "../../node_modules/@fontsource-variable/cinzel/files/cinzel-latin-wght-normal.woff2", variable: "--font-display", display: "swap" });
const inter = localFont({ src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "FinQuest — The Gringotts Chronicles", template: "%s | FinQuest" },
  description: "Enter Gringotts as a financial investigator. Uncover a cursed ledger, follow the gold, and defend the wizarding economy in a FinTech and Data Science competition.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${cinzel.variable} ${inter.variable}`}>
    <body><a href="#main-content" className="skip-link">Skip to content</a>{children}</body>
  </html>;
}
