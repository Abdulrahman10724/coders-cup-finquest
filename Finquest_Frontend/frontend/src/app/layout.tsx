import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Hollow Ledger — Gringotts Vault Zero Protocol",
  description: "A Harry Potter-themed FinTech & Data Science investigation console inside Gringotts Wizarding Bank.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased dark">
      <body className="min-h-full flex flex-col bg-[var(--hl-bg)] text-[var(--hl-text-primary)]">
        {children}
      </body>
    </html>
  );
}
