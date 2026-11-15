import Image from "next/image";
import Link from "next/link";
import { Clock, ArrowRight, Target, ClipboardList, Database, Film } from "lucide-react";

export default function BriefingPage() {
  return (
    <div className="flex min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      {/* Main Content (Screen 2) */}
      <main className="flex-1 p-8 lg:p-10 mx-auto flex flex-col justify-between overflow-y-auto w-full max-w-6xl">
        <div className="space-y-8">
          {/* Top Header Card */}
          <div className="relative rounded-lg bg-[var(--surface)] border border-[var(--gold)]/20 p-8 overflow-hidden shadow-xl flex flex-col md:flex-row justify-between gap-8 items-start">
            {/* Header copy */}
            <div className="max-w-xl z-10">
              <span className="inline-block px-3 py-1 rounded text-xs font-cinzel font-semibold tracking-widest bg-[var(--gold)]/15 text-[var(--gold-light)] border border-[var(--gold)]/30 mb-3">
                Round 1
              </span>
              <h1 className="font-cinzel text-3xl md:text-4xl font-bold tracking-[0.15em] text-[var(--gold-light)]">
                THE CURSED LEDGER
              </h1>
              <p className="mt-4 font-spectral text-[var(--parchment)]/85 text-base leading-relaxed">
                The bank&apos;s records appear perfect. But something doesn&apos;t add up. Your task is to investigate
                corrupted banking records, identify data irregularities, and uncover suspicious transactions.
              </p>
            </div>

            {/* Top-Right Timer & Artwork Card */}
            <div className="flex flex-col items-end gap-3 z-10 shrink-0 self-stretch md:self-auto justify-between">
              {/* Timer Pill */}
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface-interactive)] border border-[var(--gold)]/30 text-xs font-mono text-[var(--gold-light)]">
                <Clock size={13} className="text-[var(--gold)]" />
                <span className="text-[var(--muted)]">Competition format</span>
                <span className="font-semibold text-[var(--foreground)]">2 hours</span>
              </div>

              {/* Artwork Card with Watch Story Prompt */}
              <div className="relative w-52 h-32 rounded-md overflow-hidden border border-[var(--gold)]/30 shadow-lg group">
                <Image
                  src="/assets/ledger.jpg"
                  alt="The Cursed Ledger and ancient magnifying glass"
                  fill
                  className="object-cover group-hover:scale-105 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--background)]/90 via-[var(--background)]/40 to-transparent" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-cinzel tracking-wider text-[var(--gold-light)]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Film size={12} className="text-[var(--gold)]" /> Story after sign-in
                  </span>
                  <span className="text-[10px] text-[var(--gold)] group-hover:translate-x-0.5 transition">▶</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Information Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Objectives */}
            <div className="rounded-lg bg-[var(--surface)] border border-[var(--gold)]/20 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[var(--gold-light)] mb-4">
                  <Target size={18} className="text-[var(--gold)]" />
                  <h2 className="font-cinzel text-sm font-semibold tracking-wider">Objectives</h2>
                </div>
                <ul className="space-y-3 font-spectral text-sm text-[var(--parchment)]/80">
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--gold)]">•</span>
                    <span>Analyse customer, loan, repayment and transaction data</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--gold)]">•</span>
                    <span>Identify suspicious borrowers and transactions</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--gold)]">•</span>
                    <span>Submit evidence-backed findings</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Deliverables */}
            <div className="rounded-lg bg-[var(--surface)] border border-[var(--gold)]/20 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[var(--gold-light)] mb-4">
                  <ClipboardList size={18} className="text-[var(--gold)]" />
                  <h2 className="font-cinzel text-sm font-semibold tracking-wider">Deliverables</h2>
                </div>
                <ul className="space-y-3 font-spectral text-sm text-[var(--parchment)]/80">
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--gold)]">•</span>
                    <span>List of suspicious records</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--gold)]">•</span>
                    <span>Identified inconsistencies</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--gold)]">•</span>
                    <span>Supporting evidence</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Dataset */}
            <div className="rounded-lg bg-[var(--surface)] border border-[var(--gold)]/20 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[var(--gold-light)] mb-4">
                  <Database size={18} className="text-[var(--gold)]" />
                  <h2 className="font-cinzel text-sm font-semibold tracking-wider">Dataset</h2>
                </div>
                <ul className="space-y-2.5 font-mono text-xs text-[var(--muted)]">
                  <li className="flex items-center justify-between p-2 rounded bg-[var(--surface-elevated)]">
                    <span>Customer Data.csv</span>
                    <span className="text-[10px] text-[var(--muted-quiet)]">Authorized after sign-in</span>
                  </li>
                  <li className="flex items-center justify-between p-2 rounded bg-[var(--surface-elevated)]">
                    <span>Loan Data.csv</span>
                    <span className="text-[10px] text-[var(--muted-quiet)]">Round-controlled</span>
                  </li>
                  <li className="flex items-center justify-between p-2 rounded bg-[var(--surface-elevated)]">
                    <span>Transaction Data.csv</span>
                    <span className="text-[10px] text-[var(--muted-quiet)]">Round-controlled</span>
                  </li>
                  <li className="flex items-center justify-between p-2 rounded bg-[var(--surface-elevated)]">
                    <span>Metadata.pdf</span>
                    <span className="text-[10px] text-[var(--muted-quiet)]">Round-controlled</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Action Buttons + Pagination */}
        <div className="mt-10 pt-6 border-t border-[var(--gold)]/15 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="inline-flex items-center gap-3 px-8 py-3 rounded bg-[var(--gold)] hover:bg-[var(--gold-light)] text-[var(--background)] font-cinzel font-semibold text-sm tracking-wider transition shadow-lg shadow-[var(--gold)]/20"
            >
              Sign in to participate <ArrowRight size={16} />
            </Link>

            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded border border-[var(--gold)]/40 bg-[var(--surface-interactive)] hover:bg-[var(--color-surface-hover)] text-xs font-cinzel text-[var(--gold-light)] transition"
            >
              <Film size={14} className="text-[var(--gold)]" />
              <span>Open participant briefing</span>
            </Link>
          </div>

          <div className="flex items-center gap-3 text-xs font-spectral text-[var(--muted)]">
            <span>Round 1 of 3</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--gold)]" />
              <span className="w-2 h-2 rounded-full bg-[var(--surface-selected)]" />
              <span className="w-2 h-2 rounded-full bg-[var(--surface-selected)]" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
