import Link from "next/link";

export function BankSeal({ className = "" }: { className?: string }) {
  return <svg className={className} width="46" height="52" viewBox="0 0 46 52" fill="none" aria-hidden="true">
    <path d="M23 2 43 13.5v25L23 50 3 38.5v-25Z" stroke="currentColor" />
    <path d="M23 7 38 16v20L23 45 8 36V16Z" stroke="currentColor" strokeOpacity=".45" />
    <path d="M14 21h18M16 24v10m7-10v10m7-10v10M13 36h20M13 19l10-6 10 6" stroke="currentColor" strokeWidth="1.5" />
  </svg>;
}

export function Brand() {
  return <Link href="/" className="brand" aria-label="FinQuest home">
    <BankSeal /><span><strong>FinQuest</strong><small>The Gringotts Chronicles</small></span>
  </Link>;
}

export function Wordmark() {
  return <span className="wordmark"><strong>FinQuest</strong><small>The Gringotts Chronicles</small></span>;
}
