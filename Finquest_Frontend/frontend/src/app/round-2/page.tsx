"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, RotateCcw, AlertOctagon, CheckCircle, ShieldAlert } from "lucide-react";
import {
  Cinema,
  RowsFx,
  StampText,
  RedGlow,
  TrailFx,
  MissionParchment,
  FinaleText,
  type Scene,
} from "@/components/cinema/Cinema";
import { Button } from "@/components/ui/button";

const SCENES: Scene[] = [
  {
    id: 1,
    dur: 10,
    img: "/assets/r2-hall.jpg",
    motion: "in",
    tint: "rgba(10, 16, 26, 0.35)",
    intensity: 0.2,
    cues: [
      { at: 1.5, kind: "title", text: "Finquest", dur: 2.2 },
      { at: 4.8, kind: "title", text: "Round II — The Goblin's Gambit", dur: 2.8 },
    ],
  },
  {
    id: 2,
    dur: 12,
    img: "/assets/r2-parchment.jpg",
    motion: "push",
    tint: "rgba(18, 14, 10, 0.25)",
    intensity: 0.35,
    fx: (l) => (
      <>
        <StampText local={l} at={2} text="650 G REQUESTED · 400 G IN THE VAULTS" className="absolute left-[6%] top-[50%]" />
        <RowsFx
          local={l}
          rotate={-4}
          left="6%"
          top="58%"
          rows={[
            "Hagrid — Creature Sanctuary · 120 G",
            "Hermione — The Library Fund · 80 G",
            "Weasleys' Joke Shop · 90 G",
            "Draco — Family Expansion · 160 G",
            "Dark Arts Preservation / Morsmordre · 200 G",
          ]}
        />
      </>
    ),
    cues: [
      { at: 4.5, kind: "line", who: "Griphook", text: "Every business in the wizarding world needs gold. There is not enough for everyone.", dur: 3.4 },
    ],
  },
  {
    id: 3,
    dur: 11,
    img: "/assets/r2-goblin.jpg",
    motion: "pan",
    tint: "rgba(10, 14, 22, 0.4)",
    intensity: 0.5,
    cues: [
      { at: 1.5, kind: "line", who: "Griphook", text: "Gringotts can lend four hundred Galleons. Six hundred and fifty have been requested.", dur: 3.6 },
      { at: 6, kind: "line", who: "Griphook", text: "There is no interest on Gringotts loans. Only trust.", dur: 2.8 },
    ],
  },
  {
    id: 4,
    dur: 12,
    img: "/assets/r2-shadow.jpg",
    motion: "push",
    tint: "rgba(8, 16, 12, 0.45)",
    intensity: 0.6,
    fx: (l) => <TrailFx local={l} text="······ Front Company ··· Morsmordre Holdings ·· 200 G" />,
    cues: [
      { at: 4, kind: "whisper", who: "Severus Snape", text: "Not every borrower who appears trustworthy serves the interests of the wizarding world.", dur: 4 },
      { at: 9, kind: "line", who: "Severus Snape", text: "Look closer. The clues are hidden inside the applications.", dur: 2.8 },
    ],
  },
  {
    id: 5,
    dur: 11,
    img: "/assets/r2-parchment.jpg",
    motion: "in",
    tint: "rgba(12, 10, 8, 0.45)",
    intensity: 0.65,
    fx: (l) => (
      <>
        <StampText local={l} at={2} text="200 G · NO COLLATERAL · SUSPICIOUS ORIGIN" className="absolute left-1/2 top-[46%] -translate-x-1/2" />
        <RedGlow />
      </>
    ),
    cues: [
      { at: 1, kind: "line", who: "Griphook", text: "The Dark Arts Preservation Society requests two hundred Galleons.", dur: 3.6 },
      { at: 7.5, kind: "line", who: "Harry Potter", text: "Who are they really borrowing for?", dur: 2.4 },
    ],
  },
  {
    id: 6,
    dur: 10,
    img: "/assets/r2-hall.jpg",
    motion: "push",
    tint: "rgba(8, 12, 22, 0.55)",
    intensity: 0.7,
    cues: [
      { at: 1.5, kind: "line", who: "Albus Dumbledore", text: "If you lend to everyone, the bank fails.", dur: 3 },
      { at: 5.5, kind: "line", who: "Albus Dumbledore", text: "If you lend to the wrong applicant, you finance our enemies.", dur: 4 },
    ],
  },
  {
    id: 7,
    dur: 9,
    motion: "in",
    tint: "transparent",
    intensity: 0.75,
    fx: (l) => (
      <MissionParchment
        local={l}
        lines={[
          { at: 1.4, text: "Gringotts Lending Council.", kind: "small" },
          { at: 3.2, text: "Round II", kind: "round" },
          { at: 4.4, text: "The Goblin's Gambit", kind: "big" },
          { at: 6, text: "Four hundred Galleons. Choose wisely.", kind: "body" },
        ]}
      />
    ),
    cues: [],
  },
  {
    id: 8,
    dur: 8,
    img: "/assets/r2-hall.jpg",
    motion: "push",
    tint: "rgba(6, 10, 18, 0.6)",
    intensity: 0.85,
    fx: (l) => (
      <FinaleText local={l} at={3.5} subAt={5} text="Round II Begins." sub="Decide who deserves Gringotts' gold." />
    ),
    cues: [],
  },
];

interface LoanApplicant {
  id: string;
  name: string;
  purpose: string;
  requested: number;
  capacity: string;
  status: "pending" | "approved" | "rejected";
  suspicious?: boolean;
}

const APPLICANTS: LoanApplicant[] = [
  { id: "APP-01", name: "Hagrid's Creature Sanctuary", purpose: "Repair blast-ended skrewt enclosures", requested: 100, capacity: "Low / Ministry stipend backed", status: "pending" },
  { id: "APP-02", name: "Hermione Granger Library Fund", purpose: "Arithmancy and spellbook research archive", requested: 80, capacity: "Moderate / Research grant backed", status: "pending" },
  { id: "APP-03", name: "Weasleys' Wizard Wheezes", purpose: "Diagon Alley storefront inventory expansion", requested: 90, capacity: "High / High retail inventory cashflow", status: "pending" },
  { id: "APP-04", name: "Draco Malfoy Aristocratic Holdings", purpose: "Manor estate liquidation & refinancing", requested: 160, capacity: "High / Large collateral, high dispute risk", status: "pending" },
  { id: "APP-05", name: "Morsmordre Magical Holdings (Dark Arts Society)", purpose: "Independent research facility in Knockturn Alley", requested: 200, capacity: "Unknown / Zero verifiable collateral", status: "pending", suspicious: true },
];

export default function Round2Page() {
  const [viewingCinema, setViewingCinema] = useState(true);
  const [decisions, setDecisions] = useState<Record<string, "approved" | "rejected">>({});

  const totalAllocated = Object.entries(decisions).reduce((sum, [id, dec]) => {
    if (dec === "approved") {
      const app = APPLICANTS.find((a) => a.id === id);
      return sum + (app ? app.requested : 0);
    }
    return sum;
  }, 0);

  const setDecision = (id: string, dec: "approved" | "rejected") => {
    setDecisions((prev) => ({ ...prev, [id]: dec }));
  };

  if (viewingCinema) {
    return (
      <Cinema
        mode="gambit"
        scenes={SCENES}
        card={{
          eyebrow: "A FinTech Investigation · Lending Council",
          title: "Finquest",
          subtitle: "Round II — The Goblin's Gambit",
          button: "Begin Round II",
          hint: "Sound on · ~86 seconds cinematic briefing",
          bg: "/assets/r2-hall.jpg",
        }}
        end={{
          heading: "Round II Begins.",
          sub: "650 Galleons requested. 400 Galleons available. Analyze credit risk and heed Snape's warning.",
          next: {
            label: "Open Lending Decision Board →",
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
            <span className="text-xs uppercase tracking-[0.3em] font-mono text-[#f1c27b] bg-[#302719] px-3 py-1 rounded border border-[#8a7045]">
              Round II: The Goblin&apos;s Gambit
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
              href="/round-3"
              className="text-xs font-mono uppercase tracking-wider bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] px-4 py-1.5 rounded font-semibold transition-all flex items-center gap-1.5"
            >
              Round III Siege <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 pt-8 space-y-8">
        {/* Snape's Sealed Intelligence */}
        <section className="bg-gradient-to-r from-[#171b16] via-[#20251f] to-[#171b16] border border-[#8a7045] rounded-xl p-6 shadow-2xl relative overflow-hidden">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-12 h-12 rounded-full border border-[#f1c27b] bg-[#302719] flex items-center justify-center font-display text-xl text-[#f1c27b] shrink-0">
              📜
            </div>
            <div className="space-y-3 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.3em] text-[#f1c27b]">
                  Sealed Dispatch · Severus Snape
                </span>
                <span className="font-mono text-xs text-[#98a092]">Vault Allocation Limit: 400 Galleons</span>
              </div>
              <p className="font-serif text-lg text-[#ede2cb] italic leading-relaxed">
                “Do not judge an applicant by their name, their lineage, or the gold they already possess.
                Follow the evidence discovered in Round I. Morsmordre Holdings has filed under an alias for 200 Galleons.
                If you fund them, you arm the Dark Lord. If you reject innocent businesses, Diagon Alley collapses.”
              </p>
            </div>
          </div>
        </section>

        {/* Vault Allocation Gauge */}
        <div className="bg-[#141a15] border border-[#465346] rounded-xl p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <h3 className="font-display uppercase tracking-wider text-sm text-[#d4af37]">Lending Pool Capacity</h3>
            <p className="text-xs text-[#98a092]">Maximum available: 400 G · Total requests: 630 G (Interest-free)</p>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-right">
              <span className="text-xs font-mono text-[#98a092]">Allocated: </span>
              <span className={`text-xl font-mono font-bold ${totalAllocated > 400 ? "text-[#f0a096]" : "text-[#a3d2ae]"}`}>
                {totalAllocated} / 400 G
              </span>
            </div>
            {totalAllocated > 400 && (
              <span className="text-xs font-mono px-2 py-1 rounded bg-[#35211f] text-[#f0a096] border border-[#c0392b] flex items-center gap-1">
                <AlertOctagon size={13} /> Vault Overdraw Limit Exceeded!
              </span>
            )}
          </div>
        </div>

        {/* Loan Applications Board */}
        <section className="space-y-4">
          <h3 className="font-display text-lg uppercase tracking-wider text-[#d4af37]">
            Pending Loan Applications
          </h3>

          <div className="grid grid-cols-1 gap-4">
            {APPLICANTS.map((app) => {
              const decision = decisions[app.id];
              return (
                <div
                  key={app.id}
                  className={`border rounded-xl p-5 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                    app.suspicious
                      ? "bg-[#251515]/70 border-[#c0392b]/60"
                      : "bg-[#141a15] border-[#465346]/60 hover:border-[#7ca98a]/50"
                  }`}
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-[#98a092]">{app.id}</span>
                      <h4 className="font-serif text-lg font-bold text-[#ede2cb]">{app.name}</h4>
                      {app.suspicious && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#c0392b]/30 text-[#f0a096] border border-[#c0392b] flex items-center gap-1">
                          <ShieldAlert size={12} /> Round I Morsmordre Link
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#c2c5b8]">{app.purpose}</p>
                    <p className="text-xs font-mono text-[#98a092]">Repayment Capacity: {app.capacity}</p>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 w-full md:w-auto justify-between md:justify-end">
                    <div className="text-right">
                      <span className="text-xs font-mono text-[#98a092] block">Requested</span>
                      <span className="font-mono text-lg font-bold text-[#f1c27b]">{app.requested} G</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setDecision(app.id, "approved")}
                        className={`text-xs font-mono uppercase px-3.5 py-1.5 rounded border transition-all cursor-pointer ${
                          decision === "approved"
                            ? "bg-[#18261d] text-[#a3d2ae] border-[#305b42] font-bold"
                            : "border-[#465346] text-[#98a092] hover:text-[#f5f1e8]"
                        }`}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => setDecision(app.id, "rejected")}
                        className={`text-xs font-mono uppercase px-3.5 py-1.5 rounded border transition-all cursor-pointer ${
                          decision === "rejected"
                            ? "bg-[#35211f] text-[#f0a096] border-[#c0392b] font-bold"
                            : "border-[#465346] text-[#98a092] hover:text-[#f5f1e8]"
                        }`}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Advance Footer */}
        <div className="flex items-center justify-between pt-6 border-t border-[#465346]/40">
          <Link
            href="/round-1"
            className="text-xs font-mono uppercase tracking-wider text-[#98a092] hover:text-[#d4af37] flex items-center gap-1.5"
          >
            <ArrowLeft size={14} /> Back to Round I
          </Link>
          <Link
            href="/round-3"
            className="bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] font-mono text-xs uppercase tracking-wider px-5 py-2.5 rounded font-semibold inline-flex items-center gap-2"
          >
            Proceed to Round III: The Siege of Gringotts <ArrowRight size={14} />
          </Link>
        </div>
      </main>
    </div>
  );
}
