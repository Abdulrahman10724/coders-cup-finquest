"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Sidebar } from "@/components/navigation/Sidebar";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import {
  Coins,
  ShieldAlert,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Film
} from "lucide-react";

interface LoanApplicant {
  id: string;
  name: string;
  title: string;
  purpose: string;
  requested: number;
  income: string;
  collateral: string;
  riskRating: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  isFrontEntity: boolean;
  avatar: string;
}

const APPLICANTS: LoanApplicant[] = [
  {
    id: "hagrid",
    name: "Rubeus Hagrid",
    title: "Keeper of Keys, Hogwarts",
    purpose: "Repairs & magical containment wards for creature sanctuary",
    requested: 75,
    income: "25 G / month (Hogwarts stipend)",
    collateral: "Forbidden Forest boundary deeds",
    riskRating: "LOW",
    isFrontEntity: false,
    avatar: "RH"
  },
  {
    id: "hermione",
    name: "Hermione Granger",
    title: "Arithmancy Researcher",
    purpose: "Magical archive digitisation & ancient runes library fund",
    requested: 60,
    income: "45 G / month (Ministry grant)",
    collateral: "Ministry research patents",
    riskRating: "LOW",
    isFrontEntity: false,
    avatar: "HG"
  },
  {
    id: "weasleys",
    name: "Fred & George Weasley",
    title: "Weasleys' Wizard Wheezes",
    purpose: "Inventory expansion & Diagon Alley wholesale supply chain",
    requested: 80,
    income: "95 G / month (Retail cashflow)",
    collateral: "Diagon Alley store leasehold",
    riskRating: "MEDIUM",
    isFrontEntity: false,
    avatar: "WW"
  },
  {
    id: "malfoy",
    name: "Draco Malfoy",
    title: "Malfoy Enterprises",
    purpose: "Apothecary import expansion & rare potion ingredient vaults",
    requested: 150,
    income: "350 G / month (Estate dividends)",
    collateral: "Malfoy Manor treasury bonds",
    riskRating: "HIGH",
    isFrontEntity: false,
    avatar: "DM"
  },
  {
    id: "morsmordre",
    name: "Morsmordre Magical Holdings",
    title: "Preservation Syndicate",
    purpose: "Acquisition of ancient magical artifacts & private vault leases",
    requested: 185,
    income: "Undisclosed overseas deposits",
    collateral: "Unregistered foreign bearer notes",
    riskRating: "CRITICAL",
    isFrontEntity: true,
    avatar: "MM"
  },
  {
    id: "stmungos",
    name: "St. Mungo's Hospital",
    title: "Magical Maladies Ward",
    purpose: "Emergency antivenom brewing facility & spell damage clinic",
    requested: 100,
    income: "80 G / month (Public wizarding contributions)",
    collateral: "Hospital foundation trust fund",
    riskRating: "LOW",
    isFrontEntity: false,
    avatar: "SM"
  }
];

const TOTAL_POOL = 400;

export default function Round2Page() {
  // Visual Story plays first before entering Round 2
  const [showVisualStory, setShowVisualStory] = useState(true);

  const [allocations, setAllocations] = useState<Record<string, number>>({
    hagrid: 75,
    hermione: 60,
    weasleys: 80,
    malfoy: 85,
    morsmordre: 0,
    stmungos: 100
  });

  const [flaggedFront, setFlaggedFront] = useState<Record<string, boolean>>({
    morsmordre: true
  });

  const [submitted, setSubmitted] = useState(false);

  const totalAllocated = Object.values(allocations).reduce((a, b) => a + b, 0);
  const remaining = TOTAL_POOL - totalAllocated;

  const handleSlider = (id: string, value: number) => {
    setAllocations((prev) => ({ ...prev, [id]: value }));
  };

  const toggleFlag = (id: string) => {
    setFlaggedFront((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (showVisualStory) {
    return (
      <RoundVisualStory
        round={2}
        onComplete={() => setShowVisualStory(false)}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#090c10] text-[#f0ede6]">
      {/* Shared Navigation Sidebar */}
      <Sidebar />

      {/* Main Round 2 Decision Workspace */}
      <main className="flex-1 p-8 lg:p-10 overflow-y-auto space-y-8 max-w-6xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#c9a24a]/15 pb-6">
          <div>
            <span className="inline-block px-3 py-1 rounded text-xs font-cinzel font-semibold tracking-widest bg-[#c9a24a]/15 text-[#ebcf86] border border-[#c9a24a]/30 mb-2">
              Round 2 · Strategic Lending Board
            </span>
            <h1 className="font-cinzel text-2xl md:text-3xl font-bold tracking-[0.15em] text-[#ebcf86]">
              THE GOBLIN&apos;S GAMBIT
            </h1>
            <p className="mt-1 font-spectral text-sm text-[#a99f88]">
              Allocate Gringotts&apos; limited 400 Galleon reserve. Beware of Voldemort&apos;s hidden shell entity.
            </p>
          </div>

          <div className="flex items-center gap-4">
            {/* Replay Visual Story Button */}
            <button
              onClick={() => setShowVisualStory(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded border border-[#c9a24a]/30 bg-[#161c24] hover:bg-[#1f2733] text-[#ebcf86] text-xs font-cinzel transition"
            >
              <Film size={13} className="text-[#c9a24a]" />
              <span>Replay Story</span>
            </button>

            {/* Budget Status Meter */}
            <div className="flex items-center gap-4 p-3 rounded-lg bg-[#0e131a] border border-[#c9a24a]/25 shrink-0">
              <Coins size={22} className="text-[#c9a24a]" />
              <div>
                <p className="text-[10px] font-mono uppercase text-[#7b8794]">Pool Status</p>
                <p className="font-cinzel font-bold text-sm text-[#ebcf86]">
                  {totalAllocated} G / {TOTAL_POOL} G
                </p>
              </div>
              <div className={`px-2.5 py-1 rounded text-xs font-mono font-bold ${
                remaining < 0 ? "bg-[#d64545]/20 text-[#d64545]" : "bg-[#55c57a]/20 text-[#55c57a]"
              }`}>
                {remaining < 0 ? `Over by ${Math.abs(remaining)} G` : `${remaining} G left`}
              </div>
            </div>
          </div>
        </div>

        {/* Snape's Cryptic Warning Card */}
        <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/30 p-6 flex flex-col md:flex-row items-center gap-6 shadow-xl">
          <div className="relative w-28 h-28 rounded-lg overflow-hidden border border-[#c9a24a]/30 shrink-0">
            <Image
              src="/assets/r2-shadow.jpg"
              alt="Severus Snape in shadows"
              fill
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090c10]/70 to-transparent" />
          </div>
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2 text-xs font-cinzel text-[#ebcf86]">
              <Sparkles size={14} className="text-[#c9a24a]" />
              <span className="font-semibold">Severus Snape&apos;s Confidential Advisory</span>
            </div>
            <p className="font-spectral text-sm italic text-[#eadfc4]/90 leading-relaxed">
              &ldquo;The Dark Lord isn&apos;t trying to steal gold from Gringotts. He is trying to control where the gold goes.
              Look past the respectable parchment and examine who controls the siphon.&rdquo;
            </p>
            <p className="text-[11px] font-mono text-[#c9a24a]">
              Tip: Flag any organization connected to the Morsmordre transaction network discovered in Round 1.
            </p>
          </div>
        </div>

        {/* Loan Applications Grid */}
        <div className="space-y-4">
          <h2 className="font-cinzel text-lg font-bold text-[#ebcf86] tracking-wider">
            Applicant Dossiers (650 G Requested across 6 Applicants)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {APPLICANTS.map((applicant) => {
              const allocated = allocations[applicant.id] || 0;
              const isFlagged = flaggedFront[applicant.id];

              return (
                <div
                  key={applicant.id}
                  className={`rounded-xl p-5 border transition-all duration-200 ${
                    isFlagged
                      ? "bg-[#181112] border-[#d64545]/50 shadow-[0_0_15px_rgba(214,69,69,0.15)]"
                      : "bg-[#0e131a] border-[#c9a24a]/20 hover:border-[#c9a24a]/40"
                  }`}
                >
                  {/* Top Applicant Header */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#18202b] border border-[#c9a24a]/30 flex items-center justify-center font-cinzel text-xs font-bold text-[#ebcf86]">
                        {applicant.avatar}
                      </div>
                      <div>
                        <h3 className="font-cinzel text-sm font-bold text-[#f0ede6]">
                          {applicant.name}
                        </h3>
                        <p className="text-[11px] font-spectral text-[#a99f88]">{applicant.title}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                        applicant.riskRating === "LOW"
                          ? "bg-[#55c57a]/15 text-[#55c57a]"
                          : applicant.riskRating === "MEDIUM"
                          ? "bg-[#d97706]/15 text-[#d97706]"
                          : "bg-[#d64545]/15 text-[#d64545]"
                      }`}
                    >
                      {applicant.riskRating} RISK
                    </span>
                  </div>

                  {/* Purpose */}
                  <p className="font-spectral text-xs text-[#eadfc4]/85 mb-3 leading-relaxed">
                    {applicant.purpose}
                  </p>

                  {/* Financial Stats */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-[#a99f88] bg-[#11161d] p-2.5 rounded mb-4">
                    <div>
                      <span className="text-[#7b8794] block text-[10px]">Income</span>
                      <span className="text-[#f0ede6] truncate block">{applicant.income}</span>
                    </div>
                    <div>
                      <span className="text-[#7b8794] block text-[10px]">Requested</span>
                      <span className="text-[#c9a24a] font-bold block">{applicant.requested} G</span>
                    </div>
                  </div>

                  {/* Slider Allocation */}
                  <div className="space-y-1.5 mb-4">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#a99f88]">Allocated:</span>
                      <span className="text-[#ebcf86] font-bold">{allocated} G</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={applicant.requested}
                      value={allocated}
                      onChange={(e) => handleSlider(applicant.id, Number(e.target.value))}
                      className="w-full accent-[#c9a24a] h-1.5 bg-[#1a222c] rounded-lg cursor-pointer"
                    />
                  </div>

                  {/* Flag as Front Entity Button */}
                  <div className="pt-2 border-t border-[#c9a24a]/10 flex items-center justify-between">
                    <button
                      onClick={() => toggleFlag(applicant.id)}
                      className={`flex items-center gap-1.5 text-xs font-cinzel transition px-2.5 py-1 rounded ${
                        isFlagged
                          ? "bg-[#d64545] text-white font-semibold"
                          : "text-[#a99f88] hover:text-[#d64545] hover:bg-[#1a1416]"
                      }`}
                    >
                      <ShieldAlert size={13} />
                      <span>{isFlagged ? "Flagged: Dark Lord Front ⚠" : "Flag as Suspicious Entity"}</span>
                    </button>

                    {applicant.isFrontEntity && isFlagged && (
                      <span className="text-[10px] font-mono text-[#55c57a] flex items-center gap-1">
                        <CheckCircle2 size={11} /> Correct Flag
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Action Submission */}
        <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/25 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="font-cinzel text-sm font-semibold text-[#ebcf86]">
              Finalise Round 2 Allocations
            </h3>
            <p className="font-spectral text-xs text-[#a99f88]">
              Ensure your budget total does not exceed 400 Galleons before proceeding to Round 3.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setSubmitted(true)}
              disabled={remaining < 0}
              className="px-6 py-2.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] disabled:opacity-40 text-[#090c10] font-cinzel font-semibold text-xs tracking-wider transition shadow-md"
            >
              {submitted ? "Allocations Saved ✓" : "Confirm Lending"}
            </button>
            <Link
              href="/round-3"
              className="flex items-center gap-2 px-6 py-2.5 rounded bg-[#161c24] hover:bg-[#1f2733] border border-[#c9a24a]/30 text-xs font-cinzel text-[#ebcf86] transition"
            >
              <span>Proceed to Round 3</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
