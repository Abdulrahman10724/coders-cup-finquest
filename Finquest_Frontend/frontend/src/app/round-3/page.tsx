"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, RotateCcw, ShieldCheck, CheckCircle2 } from "lucide-react";
import {
  Cinema,
  StampText,
  RedGlow,
  GreenGlow,
  TrailFx,
  MissionParchment,
  FinaleText,
  type Scene,
} from "@/components/cinema/Cinema";

const SCENES: Scene[] = [
  {
    id: 1,
    dur: 10,
    img: "/assets/r3-vault.jpg",
    motion: "in",
    tint: "rgba(16, 10, 6, 0.4)",
    intensity: 0.3,
    cues: [
      { at: 1.5, kind: "title", text: "Finquest", dur: 2.2 },
      { at: 4.8, kind: "title", text: "Round III — The Battle for the Vault", dur: 2.8 },
    ],
  },
  {
    id: 2,
    dur: 12,
    img: "/assets/r3-run.jpg",
    motion: "pan",
    tint: "rgba(20, 8, 6, 0.3)",
    intensity: 0.6,
    fx: () => <RedGlow />,
    cues: [
      { at: 2, kind: "whisper", who: "The Panicking Crowd", text: "Gringotts is no longer safe!", dur: 2.6 },
      { at: 5.8, kind: "line", who: "Griphook", text: "Thousands are demanding their gold. The vaults are emptying by the hour.", dur: 3.6 },
    ],
  },
  {
    id: 3,
    dur: 11,
    img: "/assets/r3-vault.jpg",
    motion: "push",
    tint: "rgba(14, 8, 6, 0.45)",
    intensity: 0.7,
    fx: (l) => (
      <>
        <StampText local={l} at={2} text="CRISIS 1 — MASS WITHDRAWALS & LOAN DEFAULTS" className="absolute left-[30%] top-[46%]" />
        <TrailFx local={l} text="Morsmordre Holdings · DEFAULT · −200 G" />
      </>
    ),
    cues: [
      { at: 3.5, kind: "line", who: "Griphook", text: "The borrowers who vanished have taken our gold with them.", dur: 3 },
    ],
  },
  {
    id: 4,
    dur: 12,
    img: "/assets/bank.jpg",
    motion: "in",
    tint: "rgba(10, 16, 26, 0.35)",
    intensity: 0.65,
    fx: (l) => <StampText local={l} at={2} text="CRISIS 2 — HOGWARTS NEEDS EMERGENCY GOLD" className="absolute left-1/2 top-[42%] -translate-x-1/2" />,
    cues: [
      { at: 2, kind: "line", who: "Albus Dumbledore", text: "Hogwarts needs gold — for the students, the defenses, and the families.", dur: 3.6 },
      { at: 6.4, kind: "line", who: "Albus Dumbledore", text: "You cannot save everyone with the resources you have. Prioritize wisely.", dur: 3.8 },
    ],
  },
  {
    id: 5,
    dur: 11,
    img: "/assets/r3-run.jpg",
    motion: "push",
    tint: "rgba(8, 12, 22, 0.55)",
    intensity: 0.8,
    fx: (l) => <TrailFx local={l} text="Ledgers → Loans → Siege · · · Voldemort" />,
    cues: [
      { at: 2.5, kind: "line", who: "Hermione Granger", text: "The ledger. The loans. The defaults. It was always one connected network.", dur: 3.6 },
      { at: 7, kind: "whisper", who: "Severus Snape", text: "Now you see it all.", dur: 2 },
    ],
  },
  {
    id: 6,
    dur: 13,
    img: "/assets/r3-finale.jpg",
    motion: "push",
    tint: "rgba(6, 12, 10, 0.55)",
    intensity: 0.9,
    fx: () => <GreenGlow />,
    cues: [
      { at: 2, kind: "line", text: "His plan was never to steal Gringotts' gold.", dur: 3.4 },
      { at: 6, kind: "line", text: "It was to make the entire wizarding world depend on him.", dur: 3.6 },
    ],
  },
  {
    id: 7,
    dur: 9,
    motion: "in",
    tint: "transparent",
    intensity: 0.85,
    fx: (l) => (
      <MissionParchment
        local={l}
        lines={[
          { at: 1.4, text: "The Final Crisis.", kind: "small" },
          { at: 3.2, text: "Round III", kind: "round" },
          { at: 4.4, text: "Save Gringotts", kind: "big" },
          { at: 6, text: "Protect the vaults. Defend Hogwarts. Restore liquidity.", kind: "body" },
        ]}
      />
    ),
    cues: [],
  },
  {
    id: 8,
    dur: 8,
    img: "/assets/r3-finale.jpg",
    motion: "push",
    tint: "rgba(6, 10, 18, 0.6)",
    intensity: 0.95,
    fx: (l) => (
      <FinaleText local={l} at={3.5} subAt={5} text="Save Gringotts." sub="The fate of the wizarding economy is in your hands." />
    ),
    cues: [],
  },
];

interface ActionOption {
  id: string;
  name: string;
  description: string;
  cashEffect: number;
  futureObligation: string;
  selected: boolean;
}

export default function Round3Page() {
  const [viewingCinema, setViewingCinema] = useState(true);
  const [selectedActions, setSelectedActions] = useState<Record<string, boolean>>({
    emergency_funding: true,
    secure_vaults: true,
  });

  const toggleAction = (id: string) => {
    setSelectedActions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Base financial position: 200 liquid, -140 withdrawals = 60 remaining. Min required = 100. Shortfall = 40.
  let cash = 60;
  if (selectedActions["emergency_funding"]) cash += 50;
  if (selectedActions["sell_investments"]) cash += 45;
  if (selectedActions["recover_loans"]) cash += 30;
  if (selectedActions["secure_vaults"]) cash -= 30;

  const reserveMet = cash >= 100;

  if (viewingCinema) {
    return (
      <Cinema
        mode="war"
        scenes={SCENES}
        card={{
          eyebrow: "A FinTech Investigation · The Siege",
          title: "Finquest",
          subtitle: "Round III — The Battle for the Vault",
          button: "Begin Round III",
          hint: "Sound on · ~86 seconds cinematic finale",
          bg: "/assets/r3-vault.jpg",
        }}
        end={{
          heading: "The Siege of Gringotts.",
          sub: "Customer bank run underway. Restore minimum reserves (100 G), support Hogwarts, and secure the vaults.",
          next: {
            label: "Open Crisis Action Board →",
            onClick: () => setViewingCinema(false),
          },
        }}
        onComplete={() => setViewingCinema(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0d10] text-[#f5f1e8] font-sans pb-24">
      {/* Header */}
      <header className="border-b border-[#465346]/40 bg-[#111712]/90 backdrop-blur-md sticky top-0 z-40 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="font-display font-semibold tracking-widest text-[#d4af37] text-xl">
              FINQUEST
            </Link>
            <span className="text-[#667563]">|</span>
            <span className="text-xs uppercase tracking-[0.3em] font-mono text-[#f0a096] bg-[#35211f] px-3 py-1 rounded border border-[#c0392b]">
              Round III: The Siege of Gringotts
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewingCinema(true)}
              className="text-xs font-mono uppercase tracking-wider text-[#d4af37] border border-[#d4af37]/40 hover:bg-[#d4af37]/10 px-3.5 py-1.5 rounded transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={13} /> Replay Cinematic
            </button>
            <Link
              href="/"
              className="text-xs font-mono uppercase tracking-wider bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] px-4 py-1.5 rounded font-semibold transition-all flex items-center gap-1.5"
            >
              Bank Entrance <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 pt-8 space-y-8">
        {/* Dumbledore Final Briefing */}
        <section className="bg-gradient-to-r from-[#1f1717] via-[#261818] to-[#1f1717] border border-[#c0392b] rounded-xl p-6 shadow-2xl relative overflow-hidden">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-12 h-12 rounded-full border border-[#f0a096] bg-[#35211f] flex items-center justify-center font-display text-xl text-[#f0a096] shrink-0">
              ⚔️
            </div>
            <div className="space-y-3 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.3em] text-[#f0a096]">
                  Emergency Directive · Albus Dumbledore
                </span>
                <span className="font-mono text-xs text-[#98a092]">Bank Status: Critical Liquidity Shock</span>
              </div>
              <p className="font-serif text-lg text-[#ede2cb] italic leading-relaxed">
                “Voldemort has triggered a run on Gringotts. Customer withdrawals have drained 140 Galleons from the vaults.
                Our starting reserves have collapsed to 60 Galleons, but Gringotts regulation requires at least 100 Galleons in liquid cash.
                Select your financial emergency actions to restore liquidity and protect the wizarding world from complete collapse.”
              </p>
            </div>
          </div>
        </section>

        {/* Liquidity Calculation Board */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-[#141a15] border border-[#465346] rounded-xl p-5">
            <span className="text-xs font-mono text-[#98a092] block mb-1">Starting Cash</span>
            <span className="text-2xl font-mono font-bold text-[#ede2cb]">60 G</span>
            <span className="text-[10px] text-[#98a092] block mt-1">(200 G reserves − 140 G run)</span>
          </div>
          <div className="bg-[#141a15] border border-[#465346] rounded-xl p-5">
            <span className="text-xs font-mono text-[#98a092] block mb-1">Minimum Reserve</span>
            <span className="text-2xl font-mono font-bold text-[#f1c27b]">100 G</span>
            <span className="text-[10px] text-[#98a092] block mt-1">Regulatory floor</span>
          </div>
          <div className="bg-[#141a15] border border-[#465346] rounded-xl p-5">
            <span className="text-xs font-mono text-[#98a092] block mb-1">Current Liquidity</span>
            <span className={`text-2xl font-mono font-bold ${reserveMet ? "text-[#a3d2ae]" : "text-[#f0a096]"}`}>
              {cash} G
            </span>
            <span className="text-[10px] text-[#98a092] block mt-1">{reserveMet ? "✓ Reserve satisfied" : "❌ Shortfall"}</span>
          </div>
          <div className="bg-[#141a15] border border-[#465346] rounded-xl p-5">
            <span className="text-xs font-mono text-[#98a092] block mb-1">Vault Status</span>
            <span className="text-sm font-serif font-bold text-[#d4af37] flex items-center gap-1.5 mt-2">
              <ShieldCheck size={16} /> {selectedActions["secure_vaults"] ? "Wards Activated" : "Exposed to Raid"}
            </span>
          </div>
        </div>

        {/* Emergency Action Board */}
        <section className="space-y-4">
          <h3 className="font-display text-lg uppercase tracking-wider text-[#d4af37]">
            Available Emergency Actions
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Action A */}
            <div
              onClick={() => toggleAction("emergency_funding")}
              className={`border rounded-xl p-5 cursor-pointer transition-all ${
                selectedActions["emergency_funding"]
                  ? "bg-[#18261d] border-[#7ca98a]"
                  : "bg-[#141a15] border-[#465346]/60 hover:border-[#7ca98a]/50"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-display uppercase tracking-wider text-sm text-[#d4af37]">
                  Action A · Emergency Ministry Support
                </h4>
                <span className="font-mono text-sm font-bold text-[#a3d2ae]">+50 G Cash</span>
              </div>
              <p className="text-xs text-[#c2c5b8] mb-2">
                Request emergency liquidity from trusted institutions. Interest-free, but creates a 50 G future repayment obligation.
              </p>
              <span className="text-[10px] font-mono text-[#98a092]">
                {selectedActions["emergency_funding"] ? "✓ Action Selected" : "Click to select"}
              </span>
            </div>

            {/* Action B */}
            <div
              onClick={() => toggleAction("sell_investments")}
              className={`border rounded-xl p-5 cursor-pointer transition-all ${
                selectedActions["sell_investments"]
                  ? "bg-[#18261d] border-[#7ca98a]"
                  : "bg-[#141a15] border-[#465346]/60 hover:border-[#7ca98a]/50"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-display uppercase tracking-wider text-sm text-[#d4af37]">
                  Action B · Liquidate Securities
                </h4>
                <span className="font-mono text-sm font-bold text-[#a3d2ae]">+45 G Cash</span>
              </div>
              <p className="text-xs text-[#c2c5b8] mb-2">
                Sell 50 G in liquid gold notes at a fire-sale discount during market panic (realized loss of 5 G).
              </p>
              <span className="text-[10px] font-mono text-[#98a092]">
                {selectedActions["sell_investments"] ? "✓ Action Selected" : "Click to select"}
              </span>
            </div>

            {/* Action C */}
            <div
              onClick={() => toggleAction("recover_loans")}
              className={`border rounded-xl p-5 cursor-pointer transition-all ${
                selectedActions["recover_loans"]
                  ? "bg-[#18261d] border-[#7ca98a]"
                  : "bg-[#141a15] border-[#465346]/60 hover:border-[#7ca98a]/50"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-display uppercase tracking-wider text-sm text-[#d4af37]">
                  Action C · Accelerate Loan Recovery
                </h4>
                <span className="font-mono text-sm font-bold text-[#a3d2ae]">+30 G Cash</span>
              </div>
              <p className="text-xs text-[#c2c5b8] mb-2">
                Call in overdue debts from solvent wizarding merchants to strengthen cash reserves immediately.
              </p>
              <span className="text-[10px] font-mono text-[#98a092]">
                {selectedActions["recover_loans"] ? "✓ Action Selected" : "Click to select"}
              </span>
            </div>

            {/* Action D */}
            <div
              onClick={() => toggleAction("secure_vaults")}
              className={`border rounded-xl p-5 cursor-pointer transition-all ${
                selectedActions["secure_vaults"]
                  ? "bg-[#18261d] border-[#7ca98a]"
                  : "bg-[#141a15] border-[#465346]/60 hover:border-[#7ca98a]/50"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-display uppercase tracking-wider text-sm text-[#d4af37]">
                  Action D · Fortify Sub-Level Vault Wards
                </h4>
                <span className="font-mono text-sm font-bold text-[#f0a096]">−30 G Cost</span>
              </div>
              <p className="text-xs text-[#c2c5b8] mb-2">
                Deploy Curse-Breaker squads to seal Vault 713 and high-security chambers against Death Eater extraction.
              </p>
              <span className="text-[10px] font-mono text-[#98a092]">
                {selectedActions["secure_vaults"] ? "✓ Action Selected" : "Click to select"}
              </span>
            </div>
          </div>
        </section>

        {/* Victory Outcome */}
        <section className="bg-[#141a15] border border-[#d4af37]/60 rounded-xl p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3 text-[#d4af37]">
            <CheckCircle2 size={24} />
            <h3 className="font-display text-xl uppercase tracking-wider">
              Finquest Competition Finale
            </h3>
          </div>
          <p className="font-serif text-base italic text-[#ede2cb] leading-relaxed">
            “You have protected the wizarding economy through all three defining acts: uncovering Voldemort&apos;s hidden
            funnel in Round I, defending the lending reserves in Round II, and stabilizing Gringotts during the siege in Round III.
            The vaults stand intact, Hogwarts is defended, and the Order of the Phoenix commends your financial vigilance.”
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] font-mono text-xs uppercase tracking-wider px-5 py-2.5 rounded font-semibold inline-flex items-center gap-2"
            >
              Return to Bank Entrance <ArrowRight size={14} />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
