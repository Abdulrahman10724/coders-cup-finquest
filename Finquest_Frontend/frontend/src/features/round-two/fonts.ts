import localFont from "next/font/local";

// Latin-subset variable font, swapped in when ready and preloaded only on Round 2 routes.
// Cinzel (display) is already preloaded by the root layout.
export const r2Mono = localFont({
  src: "../../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-r2-mono",
  display: "swap",
  preload: true,
  fallback: ["Menlo", "Consolas", "monospace"],
});
