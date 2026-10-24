"use client";

import { useState } from "react";
import Link from "next/link";
import { Sidebar } from "@/components/navigation/Sidebar";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import {
  ShieldAlert,
  Flame,
  AlertOctagon,
  Award,
  ArrowRight,
  Landmark,
  Film
} from "lucide-react";

export default function Round3Page() {
  // Visual Story plays first before entering Round 3
  const [showVisualStory, setShowVisualStory] = useState(true);

  const [bondsIssued, setBondsIssued] = useState(true);
  const [hogwartsFund, setHogwartsFund] = useState<"full" | "partial" | "none">("full");
  const [freezeMorsmordre, setFreezeMorsmordre] = useState(true);
  const [freezeMalfoy, setFreezeMalfoy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Live Gringotts Stability Score Calculation
  let financialHealth = 20;
  let riskManagement = 15;
  let customerProtection = 18;
  let liquidity = 12;
  let strategicDecisions = 8;
  let wizardProtection = 8;

  if (bondsIssued) {
    liquidity += 3;
    financialHealth += 2;
  }
  if (freezeMorsmordre) {
    riskManagement += 5;
    strategicDecisions += 2;
  }
  if (hogwartsFund === "full") {
    wizardProtection = 10;
    customerProtection += 2;
  } else if (hogwartsFund === "partial") {
    wizardProtection = 6;
  } else {
    wizardProtection = 0;
  }

  const stabilityScore =
    financialHealth +
    riskManagement +
    customerProtection +
    liquidity +
    strategicDecisions +
    wizardProtection;

  if (showVisualStory) {
    return (
      <RoundVisualStory
        round={3}
        onComplete={() => setShowVisualStory(false)}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#090c10] text-[#f0ede6]">
      {/* Shared Navigation Sidebar */}
      <Sidebar />

      {/* Main Round 3 War Room */}
      <main className="flex-1 p-8 lg:p-10 overflow-y-auto space-y-8 max-w-6xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#c9a24a]/15 pb-6">
          <div>
            <span className="inline-block px-3 py-1 rounded text-xs font-cinzel font-semibold tracking-widest bg-[#8c2225]/20 text-[#d64545] border border-[#8c2225]/40 mb-2">
              Round 3 · Final Crisis War Room
            </span>
            <h1 className="font-cinzel text-2xl md:text-3xl font-bold tracking-[0.15em] text-[#ebcf86] flex items-center gap-3">
              <Flame size={26} className="text-[#d64545]" />
              THE SIEGE OF GRINGOTTS
            </h1>
            <p className="mt-1 font-spectral text-sm text-[#a99f88]">
              Voldemort has attacked the financial foundation of the wizarding world. Defend Gringotts and safeguard Hogwarts.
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

            {/* Gringotts Stability Score Card */}
            <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#0e131a] border border-[#c9a24a]/30 shrink-0 shadow-lg">
              <Award size={26} className="text-[#c9a24a]" />
              <div>
                <p className="text-[10px] font-mono uppercase text-[#7b8794]">Stability Score</p>
                <p className="font-cinzel font-bold text-xl text-[#ebcf86]">{stabilityScore} / 100</p>
              </div>
              <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-[#55c57a]/20 text-[#55c57a]">
                STABLE
              </span>
            </div>
          </div>
        </div>

        {/* 3 Simultaneous Crises Grid */}
        <div className="space-y-4">
          <h2 className="font-cinzel text-lg font-bold text-[#ebcf86] tracking-wider flex items-center gap-2">
            <AlertOctagon size={18} className="text-[#d64545]" />
            Three Simultaneous Systemic Crises
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Crisis 1: Loan Defaults */}
            <div className="rounded-xl bg-[#0e131a] border border-[#d64545]/30 p-5 shadow-lg flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#d64545] font-bold">
                  Crisis 1 · Loan Defaults
                </span>
                <h3 className="font-cinzel text-sm font-bold text-[#f0ede6] mt-1 mb-2">
                  Morsmordre Payment Freeze
                </h3>
                <p className="font-spectral text-xs text-[#eadfc4]/80 leading-relaxed">
                  Borrowers tied to Voldemort&apos;s syndicate have halted loan repayments across Diagon Alley, causing a 65 G sudden capital write-off.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#c9a24a]/10 flex items-center justify-between text-xs font-mono text-[#d64545]">
                <span>Loss Exposure:</span>
                <span className="font-bold">-65 Galleons</span>
              </div>
            </div>

            {/* Crisis 2: Bank Run */}
            <div className="rounded-xl bg-[#0e131a] border border-[#d97706]/30 p-5 shadow-lg flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#d97706] font-bold">
                  Crisis 2 · Bank Run
                </span>
                <h3 className="font-cinzel text-sm font-bold text-[#f0ede6] mt-1 mb-2">
                  Panic Withdrawals
                </h3>
                <p className="font-spectral text-xs text-[#eadfc4]/80 leading-relaxed">
                  Rumors in the Daily Prophet report that the lower vaults are cursed. Thousands of witches and wizards are queuing to empty their gold.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#c9a24a]/10 flex items-center justify-between text-xs font-mono text-[#d97706]">
                <span>Liquidity Drop:</span>
                <span className="font-bold">18.6% → 11.2%</span>
              </div>
            </div>

            {/* Crisis 3: Hogwarts Defense */}
            <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/30 p-5 shadow-lg flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#c9a24a] font-bold">
                  Crisis 3 · Defense Request
                </span>
                <h3 className="font-cinzel text-sm font-bold text-[#f0ede6] mt-1 mb-2">
                  Dumbledore&apos;s Urgent Appeal
                </h3>
                <p className="font-spectral text-xs text-[#eadfc4]/80 leading-relaxed">
                  Hogwarts requires urgent emergency funding to repair its protective boundary wards and shield student families from the Death Eaters.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#c9a24a]/10 flex items-center justify-between text-xs font-mono text-[#c9a24a]">
                <span>Required Grant:</span>
                <span className="font-bold">120 Galleons</span>
              </div>
            </div>
          </div>
        </div>

        {/* War Room Decision Matrix */}
        <div className="space-y-4">
          <h2 className="font-cinzel text-lg font-bold text-[#ebcf86] tracking-wider flex items-center gap-2">
            <Landmark size={18} className="text-[#c9a24a]" />
            Strategic Defense Directives
          </h2>

          <div className="space-y-4">
            {/* Directive 1: Liquidity */}
            <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-cinzel text-sm font-bold text-[#f0ede6]">
                  Directive 1: Liquidity Stabilization
                </h3>
                <p className="font-spectral text-xs text-[#a99f88] mt-0.5">
                  Choose between issuing Goblin Emergency Reserve Bonds or liquidating dragon collateral.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setBondsIssued(true)}
                  className={`px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    bondsIssued
                      ? "bg-[#c9a24a] text-[#090c10] font-bold"
                      : "bg-[#161c24] text-[#a99f88] hover:text-[#f0ede6]"
                  }`}
                >
                  Issue Goblin Bonds (+15% Liq)
                </button>
                <button
                  onClick={() => setBondsIssued(false)}
                  className={`px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    !bondsIssued
                      ? "bg-[#c9a24a] text-[#090c10] font-bold"
                      : "bg-[#161c24] text-[#a99f88] hover:text-[#f0ede6]"
                  }`}
                >
                  Liquidate Dragon Assets
                </button>
              </div>
            </div>

            {/* Directive 2: Hogwarts Funding */}
            <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-cinzel text-sm font-bold text-[#f0ede6]">
                  Directive 2: Hogwarts Defensive Grant
                </h3>
                <p className="font-spectral text-xs text-[#a99f88] mt-0.5">
                  Protecting students and boundary defenses vs preserving gold reserves.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setHogwartsFund("full")}
                  className={`px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    hogwartsFund === "full"
                      ? "bg-[#c9a24a] text-[#090c10] font-bold"
                      : "bg-[#161c24] text-[#a99f88] hover:text-[#f0ede6]"
                  }`}
                >
                  Full Defense (120 G)
                </button>
                <button
                  onClick={() => setHogwartsFund("partial")}
                  className={`px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    hogwartsFund === "partial"
                      ? "bg-[#c9a24a] text-[#090c10] font-bold"
                      : "bg-[#161c24] text-[#a99f88] hover:text-[#f0ede6]"
                  }`}
                >
                  Partial (60 G)
                </button>
                <button
                  onClick={() => setHogwartsFund("none")}
                  className={`px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    hogwartsFund === "none"
                      ? "bg-[#c9a24a] text-[#090c10] font-bold"
                      : "bg-[#161c24] text-[#a99f88] hover:text-[#f0ede6]"
                  }`}
                >
                  Decline (0 G)
                </button>
              </div>
            </div>

            {/* Directive 3: Asset Freeze */}
            <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-cinzel text-sm font-bold text-[#f0ede6]">
                  Directive 3: Emergency Asset Freeze
                </h3>
                <p className="font-spectral text-xs text-[#a99f88] mt-0.5">
                  Seize and freeze accounts connected to Voldemort&apos;s financial front.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => setFreezeMorsmordre(!freezeMorsmordre)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    freezeMorsmordre
                      ? "bg-[#d64545] text-white font-bold"
                      : "bg-[#161c24] text-[#a99f88]"
                  }`}
                >
                  <ShieldAlert size={12} />
                  <span>{freezeMorsmordre ? "Morsmordre Frozen ✓" : "Freeze Morsmordre"}</span>
                </button>

                <button
                  onClick={() => setFreezeMalfoy(!freezeMalfoy)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-mono transition ${
                    freezeMalfoy
                      ? "bg-[#d97706] text-white font-bold"
                      : "bg-[#161c24] text-[#a99f88]"
                  }`}
                >
                  <ShieldAlert size={12} />
                  <span>{freezeMalfoy ? "Malfoy Vault Frozen" : "Freeze Malfoy Vault"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Submission Action */}
        <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/25 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="font-cinzel text-sm font-semibold text-[#ebcf86]">
              Submit Final Defense Strategy
            </h3>
            <p className="font-spectral text-xs text-[#a99f88]">
              Your choices will determine the survival of Gringotts and the wizarding economy.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setSubmitted(true)}
              className="px-6 py-2.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-cinzel font-semibold text-xs tracking-wider transition shadow-md"
            >
              {submitted ? "Strategy Executed ✓" : "Execute Strategy"}
            </button>
            <Link
              href="/leaderboard"
              className="flex items-center gap-2 px-6 py-2.5 rounded bg-[#161c24] hover:bg-[#1f2733] border border-[#c9a24a]/30 text-xs font-cinzel text-[#ebcf86] transition"
            >
              <span>View Tournament Leaderboard</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
