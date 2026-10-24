"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Sidebar } from "@/components/navigation/Sidebar";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import { Clock, ArrowRight, Target, ClipboardList, Database, Download, Film, Sparkles } from "lucide-react";

export default function BriefingPage() {
  const [showStory, setShowStory] = useState(false);

  if (showStory) {
    return <RoundVisualStory round={1} onComplete={() => setShowStory(false)} />;
  }

  return (
    <div className="flex min-h-screen bg-[#090c10] text-[#f0ede6]">
      {/* Shared Navigation Sidebar */}
      <Sidebar />

      {/* Main Content (Screen 2) */}
      <main className="flex-1 p-8 lg:p-10 flex flex-col justify-between overflow-y-auto max-w-6xl">
        <div className="space-y-8">
          {/* Top Header Card */}
          <div className="relative rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-8 overflow-hidden shadow-xl flex flex-col md:flex-row justify-between gap-8 items-start">
            {/* Header copy */}
            <div className="max-w-xl z-10">
              <span className="inline-block px-3 py-1 rounded text-xs font-cinzel font-semibold tracking-widest bg-[#c9a24a]/15 text-[#ebcf86] border border-[#c9a24a]/30 mb-3">
                Round 1
              </span>
              <h1 className="font-cinzel text-3xl md:text-4xl font-bold tracking-[0.15em] text-[#ebcf86]">
                THE CURSED LEDGER
              </h1>
              <p className="mt-4 font-spectral text-[#eadfc4]/85 text-base leading-relaxed">
                The bank&apos;s records appear perfect. But something doesn&apos;t add up. Your task is to investigate
                corrupted banking records, identify data irregularities, and uncover suspicious transactions.
              </p>
            </div>

            {/* Top-Right Timer & Artwork Card */}
            <div className="flex flex-col items-end gap-3 z-10 shrink-0 self-stretch md:self-auto justify-between">
              {/* Timer Pill */}
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#161c24] border border-[#c9a24a]/30 text-xs font-mono text-[#ebcf86]">
                <Clock size={13} className="text-[#c9a24a]" />
                <span className="text-[#a99f88]">Time Remaining</span>
                <span className="font-semibold text-[#f0ede6]">01:58:32</span>
              </div>

              {/* Artwork Card with Watch Story Prompt */}
              <div
                onClick={() => setShowStory(true)}
                className="relative w-52 h-32 rounded-md overflow-hidden border border-[#c9a24a]/30 shadow-lg group cursor-pointer"
              >
                <Image
                  src="/assets/ledger.jpg"
                  alt="The Cursed Ledger and ancient magnifying glass"
                  fill
                  className="object-cover group-hover:scale-105 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090c10]/90 via-[#090c10]/40 to-transparent" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-cinzel tracking-wider text-[#ebcf86]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Film size={12} className="text-[#c9a24a]" /> Watch Visual Story
                  </span>
                  <span className="text-[10px] text-[#c9a24a] group-hover:translate-x-0.5 transition">▶</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Information Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Objectives */}
            <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[#ebcf86] mb-4">
                  <Target size={18} className="text-[#c9a24a]" />
                  <h2 className="font-cinzel text-sm font-semibold tracking-wider">Objectives</h2>
                </div>
                <ul className="space-y-3 font-spectral text-sm text-[#eadfc4]/80">
                  <li className="flex items-start gap-2">
                    <span className="text-[#c9a24a]">•</span>
                    <span>Analyse customer, loan, repayment and transaction data</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[#c9a24a]">•</span>
                    <span>Identify suspicious borrowers and transactions</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[#c9a24a]">•</span>
                    <span>Submit evidence-backed findings</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Deliverables */}
            <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[#ebcf86] mb-4">
                  <ClipboardList size={18} className="text-[#c9a24a]" />
                  <h2 className="font-cinzel text-sm font-semibold tracking-wider">Deliverables</h2>
                </div>
                <ul className="space-y-3 font-spectral text-sm text-[#eadfc4]/80">
                  <li className="flex items-start gap-2">
                    <span className="text-[#c9a24a]">•</span>
                    <span>List of suspicious records</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[#c9a24a]">•</span>
                    <span>Identified inconsistencies</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[#c9a24a]">•</span>
                    <span>Supporting evidence</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Dataset */}
            <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[#ebcf86] mb-4">
                  <Database size={18} className="text-[#c9a24a]" />
                  <h2 className="font-cinzel text-sm font-semibold tracking-wider">Dataset</h2>
                </div>
                <ul className="space-y-2.5 font-mono text-xs text-[#a99f88]">
                  <li className="flex items-center justify-between p-2 rounded bg-[#131820] hover:text-[#ebcf86] transition cursor-pointer">
                    <span>Customer Data.csv</span>
                    <Download size={13} className="text-[#c9a24a]" />
                  </li>
                  <li className="flex items-center justify-between p-2 rounded bg-[#131820] hover:text-[#ebcf86] transition cursor-pointer">
                    <span>Loan Data.csv</span>
                    <Download size={13} className="text-[#c9a24a]" />
                  </li>
                  <li className="flex items-center justify-between p-2 rounded bg-[#131820] hover:text-[#ebcf86] transition cursor-pointer">
                    <span>Transaction Data.csv</span>
                    <Download size={13} className="text-[#c9a24a]" />
                  </li>
                  <li className="flex items-center justify-between p-2 rounded bg-[#131820] hover:text-[#ebcf86] transition cursor-pointer">
                    <span>Metadata.pdf</span>
                    <Download size={13} className="text-[#c9a24a]" />
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Action Buttons + Pagination */}
        <div className="mt-10 pt-6 border-t border-[#c9a24a]/15 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/round-1"
              className="inline-flex items-center gap-3 px-8 py-3 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-cinzel font-semibold text-sm tracking-wider transition shadow-lg shadow-[#c9a24a]/20"
            >
              Start Round 1 <ArrowRight size={16} />
            </Link>

            <button
              onClick={() => setShowStory(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded border border-[#c9a24a]/40 bg-[#161c24] hover:bg-[#1f2733] text-xs font-cinzel text-[#ebcf86] transition"
            >
              <Film size={14} className="text-[#c9a24a]" />
              <span>Watch Visual Story</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs font-spectral text-[#a99f88]">
            <span>Round 1 of 3</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#c9a24a]" />
              <span className="w-2 h-2 rounded-full bg-[#1c2430]" />
              <span className="w-2 h-2 rounded-full bg-[#1c2430]" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
