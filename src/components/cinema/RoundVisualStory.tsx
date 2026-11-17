"use client";

import { useCallback, useState, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { Play, Pause, Volume2, VolumeX, SkipForward, ArrowRight, ArrowLeft, RotateCcw } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { startScore, type Score, type ScoreMode } from "@/lib/score";

export type Cue = {
  at: number;
  kind: "title" | "line" | "whisper";
  text: string;
  who?: string;
  dur?: number;
};

export type Scene = {
  id: number;
  dur: number;
  img?: string;
  motion: "in" | "pan" | "push";
  tint: string;
  intensity: number;
  cues: Cue[];
  fx?: (local: number) => ReactNode;
};

/* =========================================================================
   CINEMATIC FX COMPONENTS (Authentic port from finquest-coderscup)
   ========================================================================= */

export function Dust() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
      {Array.from({ length: 36 }).map((_, i) => (
        <span
          key={i}
          className="absolute block rounded-full bg-[#c9a24a]"
          style={{
            left: `${(i * 37) % 100}%`,
            bottom: `-${(i * 13) % 20}%`,
            width: 2 + (i % 3),
            height: 2 + (i % 3),
            animation: `rise ${14 + (i % 7) * 2}s linear ${-(i * 1.3)}s infinite`,
            filter: "blur(0.5px)",
            opacity: 0.6,
          }}
        />
      ))}
    </div>
  );
}

export function StampText({
  local,
  text,
  at = 2,
  className = "",
}: {
  local: number;
  text: string;
  at?: number;
  className?: string;
}) {
  if (local <= at || local >= at + 2.8) return null;
  return (
    <div
      className={`z-20 font-cinzel font-bold text-[#d64545] tracking-[0.25em] drop-shadow-[0_0_16px_rgba(214,69,69,0.8)] anim-stamp text-xs sm:text-sm md:text-lg border border-[#d64545]/60 bg-[#090c10]/90 px-4 py-2 rounded shadow-2xl ${className}`}
    >
      {text}
    </div>
  );
}

export function RowsFx({
  local,
  rows,
  left = "33%",
  top = "52%",
  rotate = -5,
  className = "",
}: {
  local: number;
  rows: string[];
  left?: string;
  top?: string;
  rotate?: number;
  className?: string;
}) {
  return (
    <div
      className={`absolute z-20 w-[min(420px,84vw)] space-y-2 font-mono text-xs sm:text-sm text-[#ebcf86] p-4 rounded bg-[#090c10]/92 border border-[#c9a24a]/30 shadow-2xl backdrop-blur-sm ${className}`}
      style={{ left, top, transform: `rotate(${rotate}deg)` }}
    >
      <div className="text-[10px] uppercase font-cinzel text-[#a99f88] tracking-widest border-b border-[#c9a24a]/20 pb-1 mb-1">
        Archive Ledger Records
      </div>
      {rows.map((r, i) =>
        local > 3 + i * 1.1 ? (
          <div
            key={i}
            className={`transition-all duration-700 anim-fade-up ${
              i >= rows.length - 2 ? "text-[#d64545] font-bold anim-scramble" : "text-[#ebcf86]"
            }`}
          >
            {r}
          </div>
        ) : null
      )}
    </div>
  );
}

export function TrailFx({
  local,
  text,
  className = "",
}: {
  local: number;
  text: string;
  className?: string;
}) {
  if (local <= 6) return null;
  return (
    <div
      className={`absolute left-1/2 -translate-x-1/2 top-[24%] z-20 w-max max-w-[90vw] text-center font-mono text-xs sm:text-sm md:text-base italic text-[#ebcf86] px-5 py-2.5 rounded-full bg-[#090c10]/92 border border-[#c9a24a]/40 shadow-2xl backdrop-blur-sm anim-fade-up ${className}`}
    >
      <span className="text-[#a99f88] mr-2 font-cinzel text-xs uppercase tracking-wider">
        Audit Trail:
      </span>
      <span className="text-[#ebcf86] font-bold tracking-wider">{text}</span>
    </div>
  );
}

export function RedGlow({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute right-[8%] top-[35%] h-[35vh] w-[20vw] rounded-full anim-red z-10 ${className}`}
      style={{
        background: "radial-gradient(circle, rgba(214, 69, 69, 0.45) 0%, transparent 70%)",
        filter: "blur(24px)",
      }}
    />
  );
}

export function GreenGlow() {
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 h-[45vh] w-[28vw] -translate-x-1/2 -translate-y-1/2 rounded-full anim-red z-10"
      style={{
        background: "radial-gradient(circle, rgba(46, 160, 67, 0.35) 0%, transparent 70%)",
        filter: "blur(28px)",
      }}
    />
  );
}

export function MissionParchment({
  local,
  lines,
  stamp = "G",
}: {
  local: number;
  lines: { at: number; text: string; kind: "small" | "round" | "big" | "body" }[];
  stamp?: string;
}) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center px-6 pt-16 pb-28 sm:pb-32 bg-[#090c10]/65 backdrop-blur-sm">
      {/* Background forensic noise */}
      <div className="absolute inset-0 opacity-15 overflow-hidden font-mono text-xs text-[#ebcf86] select-none pointer-events-none leading-relaxed p-6">
        {Array.from({ length: 32 }).map((_, i) => (
          <div key={i}>
            {`TX-${(i * 7919) % 99999} · Vault ${(i * 131) % 999} · ${(i * 373) % 9999} G · ██████ SYNC CONFIRMED`}
          </div>
        ))}
      </div>

      {/* Ancient Decree Parchment Card */}
      <div
        className="relative w-[min(680px,88vw)] rounded bg-[#eadfc4] text-[#1c1813] px-7 py-10 sm:px-12 sm:py-14 text-center shadow-[0_20px_60px_rgba(0,0,0,0.85)] border-2 border-[#9c7c34] anim-unroll"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at center, rgba(255,255,255,0.4) 0%, rgba(200,180,140,0.6) 100%)",
        }}
      >
        {/* Wax Seal Stamp */}
        <div className="absolute -right-3 -top-3 sm:-right-5 sm:-top-5 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#8c2225] font-cinzel text-2xl sm:text-3xl font-extrabold text-[#eadfc4] shadow-xl border-2 border-[#d64545] anim-stamp">
          {stamp}
        </div>

        {lines.map((l, i) =>
          local > l.at ? (
            <p
              key={i}
              className={`anim-fade-up font-cinzel uppercase transition-opacity duration-700 ${
                l.kind === "big"
                  ? "text-2xl md:text-4xl font-bold tracking-[0.18em] text-[#1c1813] mt-2"
                  : l.kind === "body"
                  ? "mt-6 font-spectral text-lg md:text-2xl normal-case italic text-[#2c241a]"
                  : l.kind === "round"
                  ? "mt-4 text-xs md:text-sm tracking-[0.4em] font-semibold text-[#8c2225]"
                  : "text-xs md:text-sm tracking-[0.35em] text-[#6b5c47]"
              }`}
            >
              {l.text}
            </p>
          ) : null
        )}
      </div>
    </div>
  );
}

export function FinaleText({
  local,
  text,
  sub,
  at = 5,
  subAt = 6.5,
}: {
  local: number;
  text: string;
  sub: string;
  at?: number;
  subAt?: number;
}) {
  if (local < at) return null;
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 text-center px-6 pt-14 pb-28 sm:pb-32 bg-gradient-to-t from-[#090c10]/90 via-[#090c10]/50 to-transparent">
      <h2 className="anim-fade-up font-cinzel text-3xl md:text-5xl uppercase tracking-[0.2em] text-[#ebcf86] gold-glow font-bold">
        {text}
      </h2>
      {local > subAt && (
        <p className="anim-fade-up font-spectral text-xl md:text-2xl italic text-[#f0ede6]/90">
          {sub}
        </p>
      )}
    </div>
  );
}

/* =========================================================================
   CANONICAL SCENE DEFINITIONS (NON-REPEATING, DEDICATED PER ROUND)
   ========================================================================= */

/**
 * ROUND 1: THE CURSED LEDGER
 * Dedicated Assets from finquest-coderscup:
 * r1-opening-bank.jpg, r1-ledger-close.jpg, r1-vault-corridor.jpg,
 * r1-archive-room.jpg, r1-trail-evidence.jpg, r1-investigation-table.jpg,
 * r1-mission-table.jpg, r1-finale-window.jpg
 */
const ROUND_1_SCENES: Scene[] = [
  {
    id: 1,
    dur: 10,
    img: "/assets/r1-opening-bank.jpg",
    motion: "in",
    tint: "rgba(10, 16, 26, 0.25)",
    intensity: 0.2,
    cues: [
      { at: 2, kind: "title", text: "Gringotts Wizarding Bank", dur: 2.6 },
      { at: 5, kind: "title", text: "The Gringotts Chronicles", dur: 2.2 },
      { at: 7.6, kind: "title", text: "Round I — The Cursed Ledger", dur: 2.4 },
    ],
  },
  {
    id: 2,
    dur: 12,
    img: "/assets/r1-ledger-close.jpg",
    motion: "push",
    tint: "rgba(12, 22, 18, 0.22)",
    intensity: 0.35,
    fx: (l) => (
      <>
        <StampText local={l} at={2} text="VAULT 713" className="absolute left-[10%] top-[20%]" />
        <RowsFx
          local={l}
          left="10%"
          top="38%"
          rotate={-2}
          rows={[
            "Vault 312 · 4,120 G",
            "Vault 687 · 1,950 G",
            "Vault 687 · 1,950 G",
            "Vault ███ · —— G",
            "Vault 711 · −∞ G",
          ]}
        />
      </>
    ),
    cues: [],
  },
  {
    id: 3,
    dur: 10,
    img: "/assets/r1-vault-corridor.jpg",
    motion: "pan",
    tint: "rgba(8, 14, 24, 0.28)",
    intensity: 0.5,
    cues: [],
  },
  {
    id: 4,
    dur: 12,
    img: "/assets/r1-archive-room.jpg",
    motion: "push",
    tint: "rgba(14, 12, 8, 0.20)",
    intensity: 0.65,
    fx: (l) => (
      <TrailFx local={l} text="Vault 7·· → ████ → ·· 3,1██ G → ███████" />
    ),
    cues: [
      { at: 6.5, kind: "whisper", who: "Hermione", text: "That's not possible…", dur: 3 },
    ],
  },
  {
    id: 5,
    dur: 14,
    img: "/assets/r1-trail-evidence.jpg",
    motion: "in",
    tint: "rgba(10, 10, 8, 0.28)",
    intensity: 0.55,
    cues: [
      { at: 1, kind: "line", who: "Griphook", text: "Seven vaults have reported discrepancies.", dur: 3 },
      {
        at: 4.5,
        kind: "line",
        who: "Griphook",
        text: "And someone has been moving gold through records that do not add up.",
        dur: 3.4,
      },
      { at: 8.2, kind: "line", who: "Harry", text: "Do you know who's behind it?", dur: 2 },
      { at: 10.4, kind: "line", who: "Griphook", text: "No. …But I know this—", dur: 1.6 },
      {
        at: 12,
        kind: "line",
        who: "Griphook",
        text: "If these records cannot be trusted, neither can the trail they reveal.",
        dur: 2,
      },
    ],
  },
  {
    id: 6,
    dur: 10,
    img: "/assets/r1-investigation-table.jpg",
    motion: "push",
    tint: "rgba(6, 10, 20, 0.35)",
    intensity: 0.8,
    cues: [
      { at: 2, kind: "line", who: "Dumbledore", text: "Then we must begin with the records.", dur: 3 },
      { at: 6, kind: "line", who: "Dumbledore", text: "Find the truth hidden among the numbers.", dur: 4 },
    ],
  },
  {
    id: 7,
    dur: 9,
    img: "/assets/r1-mission-table.jpg",
    motion: "in",
    tint: "rgba(12, 10, 8, 0.30)",
    intensity: 0.7,
    fx: (l) => (
      <MissionParchment
        local={l}
        lines={[
          { at: 1.4, text: "Gringotts Needs Investigators.", kind: "small" },
          { at: 3.2, text: "Round I", kind: "round" },
          { at: 4.4, text: "The Cursed Ledger", kind: "big" },
          { at: 6, text: "The trail begins with the numbers.", kind: "body" },
        ]}
      />
    ),
    cues: [],
  },
  {
    id: 8,
    dur: 9,
    img: "/assets/r1-finale-window.jpg",
    motion: "push",
    tint: "rgba(4, 6, 12, 0.32)",
    intensity: 0.9,
    fx: (l) => (
      <FinaleText local={l} at={6} subAt={7.2} text="Round I Begins." sub="Your first mission awaits." />
    ),
    cues: [],
  },
];

/**
 * ROUND 2: THE GOBLIN'S GAMBIT
 * Dedicated Assets: r2-hall.jpg, r2-parchment.jpg, r2-goblin.jpg, r2-shadow.jpg
 */
const ROUND_2_SCENES: Scene[] = [
  {
    id: 1,
    dur: 10,
    img: "/assets/r2-hall.jpg",
    motion: "in",
    tint: "rgba(10, 16, 26, 0.35)",
    intensity: 0.2,
    cues: [
      { at: 2, kind: "title", text: "The Gringotts Chronicles", dur: 2.2 },
      { at: 5, kind: "title", text: "Round II — The Goblin's Gambit", dur: 2.8 },
    ],
  },
  {
    id: 2,
    dur: 12,
    img: "/assets/r2-parchment.jpg",
    motion: "push",
    tint: "rgba(18, 14, 8, 0.25)",
    intensity: 0.35,
    fx: (l) => (
      <>
        <StampText
          local={l}
          at={2}
          text="650 G REQUESTED · 400 G IN THE VAULTS"
          className="absolute left-[6%] top-[50%]"
        />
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
            "The Dark Arts Preservation Society · 150 G",
          ]}
        />
      </>
    ),
    cues: [
      {
        at: 4.5,
        kind: "line",
        who: "Griphook",
        text: "Every business in the wizarding world needs gold. There is not enough for everyone.",
        dur: 3.4,
      },
    ],
  },
  {
    id: 3,
    dur: 11,
    img: "/assets/r2-goblin.jpg",
    motion: "pan",
    tint: "rgba(8, 14, 24, 0.40)",
    intensity: 0.5,
    cues: [
      {
        at: 1.5,
        kind: "line",
        who: "Griphook",
        text: "Gringotts can lend four hundred Galleons. Six hundred and fifty have been requested.",
        dur: 3.6,
      },
      {
        at: 6,
        kind: "line",
        who: "Griphook",
        text: "There is no interest on Gringotts loans. Only trust.",
        dur: 2.8,
      },
    ],
  },
  {
    id: 4,
    dur: 12,
    img: "/assets/r2-shadow.jpg",
    motion: "push",
    tint: "rgba(8, 14, 10, 0.45)",
    intensity: 0.6,
    fx: (l) => (
      <TrailFx local={l} text="······ ██████ ··· Morsmordre ██" />
    ),
    cues: [
      {
        at: 4,
        kind: "whisper",
        who: "Snape",
        text: "Not every borrower who appears trustworthy serves the interests of the wizarding world.",
        dur: 4,
      },
      {
        at: 9,
        kind: "line",
        who: "Snape",
        text: "Look closer. The clues are hidden inside the applications.",
        dur: 2.8,
      },
    ],
  },
  {
    id: 5,
    dur: 12,
    img: "/assets/r2-parchment.jpg",
    motion: "in",
    tint: "rgba(10, 10, 8, 0.45)",
    intensity: 0.65,
    fx: (l) => (
      <>
        <StampText
          local={l}
          at={2}
          text="150 G · NO COLLATERAL · NO HISTORY"
          className="absolute left-1/2 top-[46%] -translate-x-1/2"
        />
        <RedGlow />
      </>
    ),
    cues: [
      {
        at: 1,
        kind: "line",
        who: "Griphook",
        text: "The Dark Arts Preservation Society requests one hundred and fifty Galleons.",
        dur: 3.6,
      },
      { at: 7.5, kind: "line", who: "Harry", text: "Who are they really borrowing for?", dur: 2.4 },
    ],
  },
  {
    id: 6,
    dur: 11,
    img: "/assets/r2-hall.jpg",
    motion: "push",
    tint: "rgba(6, 10, 20, 0.55)",
    intensity: 0.7,
    cues: [
      {
        at: 3,
        kind: "line",
        who: "Hermione",
        text: "The patterns from the cursed ledger are repeating. The same names. The same flows.",
        dur: 3.6,
      },
    ],
  },
  {
    id: 7,
    dur: 10,
    img: "/assets/r2-shadow.jpg",
    motion: "in",
    tint: "rgba(6, 12, 10, 0.50)",
    intensity: 0.8,
    fx: () => <GreenGlow />,
    cues: [
      {
        at: 1.5,
        kind: "line",
        who: "Snape",
        text: "The Dark Lord isn't trying to steal gold from Gringotts.",
        dur: 3.4,
      },
      {
        at: 5.5,
        kind: "line",
        who: "Snape",
        text: "He is trying to control where the gold goes.",
        dur: 3.6,
      },
    ],
  },
  {
    id: 8,
    dur: 10,
    img: "/assets/r2-hall.jpg",
    motion: "push",
    tint: "rgba(4, 6, 12, 0.50)",
    intensity: 0.9,
    fx: (l) => (
      <FinaleText
        local={l}
        at={5}
        subAt={6.5}
        text="Round II Begins."
        sub="Four hundred Galleons. Choose your borrowers."
      />
    ),
    cues: [],
  },
];

/**
 * ROUND 3: THE BATTLE FOR THE VAULT
 * Dedicated Assets: r3-vault.jpg, r3-run.jpg, bank.jpg, r3-finale.jpg
 */
const ROUND_3_SCENES: Scene[] = [
  {
    id: 1,
    dur: 10,
    img: "/assets/r3-vault.jpg",
    motion: "in",
    tint: "rgba(16, 10, 8, 0.40)",
    intensity: 0.3,
    cues: [
      { at: 2, kind: "title", text: "The Gringotts Chronicles", dur: 2.2 },
      { at: 5, kind: "title", text: "Round III — The Battle for the Vault", dur: 2.8 },
    ],
  },
  {
    id: 2,
    dur: 12,
    img: "/assets/r3-run.jpg",
    motion: "pan",
    tint: "rgba(18, 8, 6, 0.30)",
    intensity: 0.6,
    fx: () => <RedGlow />,
    cues: [
      { at: 2, kind: "whisper", who: "The Crowd", text: "Gringotts is no longer safe!", dur: 2.6 },
      {
        at: 6,
        kind: "line",
        who: "Griphook",
        text: "Thousands are demanding their gold. The vaults are emptying by the hour.",
        dur: 3.4,
      },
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
        <StampText
          local={l}
          at={2}
          text="CRISIS 1 — LOAN DEFAULTS"
          className="absolute left-[38%] top-[46%]"
        />
        <TrailFx local={l} text="Borrower 7██ · DEFAULT · −150 G" />
      </>
    ),
    cues: [
      {
        at: 4,
        kind: "line",
        who: "Griphook",
        text: "The borrowers who vanished have taken our gold with them.",
        dur: 3,
      },
    ],
  },
  {
    id: 4,
    dur: 12,
    img: "/assets/bank.jpg",
    motion: "in",
    tint: "rgba(10, 16, 26, 0.35)",
    intensity: 0.65,
    fx: (l) => (
      <StampText
        local={l}
        at={2}
        text="CRISIS 3 — HOGWARTS NEEDS FUNDING"
        className="absolute left-1/2 top-[42%] -translate-x-1/2"
      />
    ),
    cues: [
      {
        at: 2,
        kind: "line",
        who: "Dumbledore",
        text: "Hogwarts needs gold — for the students, for the defenses, for the families.",
        dur: 3.6,
      },
      {
        at: 6.4,
        kind: "line",
        who: "Dumbledore",
        text: "You cannot save everyone with the resources you have.",
        dur: 3.6,
      },
    ],
  },
  {
    id: 5,
    dur: 11,
    img: "/assets/r3-run.jpg",
    motion: "push",
    tint: "rgba(8, 10, 20, 0.55)",
    intensity: 0.8,
    fx: (l) => (
      <TrailFx local={l} text="1 → 2 → 3 · · · ██████" />
    ),
    cues: [
      {
        at: 3,
        kind: "line",
        who: "Hermione",
        text: "The ledger. The loans. The defaults. It was always one network.",
        dur: 3.6,
      },
      { at: 7.5, kind: "whisper", who: "Snape", text: "Now you see it all.", dur: 2 },
    ],
  },
  {
    id: 6,
    dur: 13,
    img: "/assets/r3-finale.jpg",
    motion: "push",
    tint: "rgba(4, 12, 10, 0.55)",
    intensity: 0.9,
    fx: () => <GreenGlow />,
    cues: [
      { at: 2, kind: "line", text: "His plan was never to steal Gringotts' gold.", dur: 3.4 },
      { at: 6, kind: "line", text: "It was to make the bank depend on him.", dur: 3.6 },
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
          { at: 1.4, text: "The Final Task.", kind: "small" },
          { at: 3.2, text: "Round III", kind: "round" },
          { at: 4.4, text: "Save Gringotts", kind: "big" },
          { at: 6, text: "Protect the vaults. Defend Hogwarts. Decide who is saved.", kind: "body" },
        ]}
      />
    ),
    cues: [],
  },
  {
    id: 8,
    dur: 10,
    img: "/assets/r3-vault.jpg",
    motion: "push",
    tint: "rgba(4, 6, 12, 0.50)",
    intensity: 1,
    fx: (l) => (
      <FinaleText
        local={l}
        at={5}
        subAt={6.5}
        text="The Battle for the Vault."
        sub="Present your strategy. Save the wizarding world."
      />
    ),
    cues: [],
  },
];

/* =========================================================================
   MAIN ROUND VISUAL STORY CONTAINER
   ========================================================================= */

interface RoundVisualStoryProps {
  round: 1 | 2 | 3;
  onComplete: () => void;
}

export function RoundVisualStory({ round, onComplete }: RoundVisualStoryProps) {
  const scenes = round === 1 ? ROUND_1_SCENES : round === 2 ? ROUND_2_SCENES : ROUND_3_SCENES;
  const scoreMode: ScoreMode = round === 1 ? "ledger" : round === 2 ? "gambit" : "war";
  const reduceMotion = useReducedMotion();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [localTime, setLocalTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(() => !reduceMotion);
  const [isMuted, setIsMuted] = useState(false);
  const [sceneEpoch, setSceneEpoch] = useState(0);

  const scoreRef = useRef<Score | null>(null);
  const onCompleteRef = useRef(onComplete);
  const localTimeRef = useRef(0);
  const timerGeneration = useRef(0);
  const navigationLocked = useRef(false);
  const unlockTimer = useRef<number | undefined>(undefined);
  const completed = useRef(false);
  const scene = scenes[currentIdx]!;

  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  // Initialize Web Audio score
  useEffect(() => {
    try {
      scoreRef.current = startScore(scoreMode);
    } catch {
      // Audio autoplay policy fallback
    }

    return () => {
      scoreRef.current?.stop();
    };
  }, [scoreMode]);

  // Sync intensity with score engine
  useEffect(() => {
    scoreRef.current?.setScene(scene.id, scene.intensity);
  }, [scene.id, scene.intensity]);

  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    timerGeneration.current += 1;
    scoreRef.current?.stop();
    onCompleteRef.current();
  }, []);

  const goToScene = useCallback((nextIndex: number) => {
    if (navigationLocked.current) return;
    navigationLocked.current = true;
    timerGeneration.current += 1;
    completed.current = false;
    setCurrentIdx(nextIndex);
    localTimeRef.current = 0;
    setLocalTime(0);
    setSceneEpoch((value) => value + 1);
    window.clearTimeout(unlockTimer.current);
    unlockTimer.current = window.setTimeout(() => { navigationLocked.current = false; }, 180);
  }, []);

  // This effect owns the only automatic scene-advance deadline. The interval
  // updates visual progress only and can never change the active scene.
  useEffect(() => {
    if (!isPlaying) return;

    const generation = timerGeneration.current;
    const startedAt = performance.now() - localTimeRef.current * 1000;
    const remaining = Math.max(0, (scene.dur - localTimeRef.current) * 1000);
    const progressTimer = window.setInterval(() => {
      if (timerGeneration.current !== generation) return;
      const elapsed = Math.min(scene.dur, (performance.now() - startedAt) / 1000);
      localTimeRef.current = elapsed;
      setLocalTime(elapsed);
    }, 50);
    const advanceTimer = window.setTimeout(() => {
      if (timerGeneration.current !== generation) return;
      timerGeneration.current += 1;
      window.clearInterval(progressTimer);
      if (currentIdx === scenes.length - 1) {
        localTimeRef.current = scene.dur;
        setLocalTime(scene.dur);
        finish();
        return;
      }
      setCurrentIdx(currentIdx + 1);
      localTimeRef.current = 0;
      setLocalTime(0);
      setSceneEpoch((value) => value + 1);
    }, remaining);

    return () => {
      window.clearInterval(progressTimer);
      window.clearTimeout(advanceTimer);
    };
  }, [currentIdx, finish, isPlaying, scene.dur, sceneEpoch, scenes.length]);

  useEffect(() => () => {
    timerGeneration.current += 1;
    window.clearTimeout(unlockTimer.current);
  }, []);

  const toggleSound = () => {
    if (isMuted) {
      scoreRef.current?.setVolume(0.3);
      setIsMuted(false);
    } else {
      scoreRef.current?.setVolume(0);
      setIsMuted(true);
    }
  };

  const handleNext = () => currentIdx < scenes.length - 1 ? goToScene(currentIdx + 1) : finish();

  const handlePrev = () => { if (currentIdx > 0) goToScene(currentIdx - 1); };

  const replay = () => {
    navigationLocked.current = false;
    goToScene(0);
    setIsPlaying(!reduceMotion);
  };

  const togglePlayback = () => {
    timerGeneration.current += 1;
    setIsPlaying((value) => !value);
  };

  const isFinalScene = currentIdx === scenes.length - 1;

  // Find active cues for the current timestamp
  const activeCues = scene.cues.filter(
    (c) => localTime >= c.at && localTime < c.at + (c.dur ?? 3)
  );
  const titleCue = activeCues.find((c) => c.kind === "title");
  const speechCue = activeCues.find((c) => c.kind === "line" || c.kind === "whisper");

  const motionClass =
    scene.motion === "in"
      ? "anim-in"
      : scene.motion === "pan"
      ? "anim-pan"
      : "anim-push";

  return (
    <div className="fixed inset-0 z-50 bg-[#090c10] text-[#f0ede6] overflow-hidden flex flex-col justify-between select-none">
      {/* 
        LAYER 1: FULLSCREEN ARTWORK (Unobstructed, authentic ken-burns motion)
        Center 80%+ of the viewport is completely unobstructed so artwork is primary!
      */}
      <div className="absolute inset-0 z-0">
        {scene.img ? (
          <Image
            key={scene.img}
            src={scene.img}
            alt={`Round ${round} Scene ${scene.id}`}
            fill
            priority
            sizes="100vw"
            style={{ "--dur": `${scene.dur}s` } as CSSProperties}
            className={`object-cover object-center ${motionClass}`}
          />
        ) : (
          <div className="absolute inset-0 bg-[#090c10]" />
        )}

        {/* Scene Tint Layer */}
        <div className="absolute inset-0 pointer-events-none" style={{ background: scene.tint }} />

        {/* Cinematic Vignette */}
        <div className="absolute inset-0 vignette pointer-events-none" />

        {/* Rising Dust Embers */}
        <Dust />
      </div>

      {/* LAYER 2: INTERACTIVE FX OVERLAYS (Rows, Stamps, Trails, Glows) */}
      <div className="pointer-events-none absolute inset-0 z-10">
        {scene.fx?.(localTime)}
      </div>

      {/* 
        LAYER 3: TOP LETTERBOX BAR (7vh)
      */}
      <header className="relative z-40 h-[7vh] min-h-[52px] px-6 md:px-10 flex items-center justify-between bg-gradient-to-b from-[#090c10]/95 via-[#090c10]/80 to-transparent">
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 rounded-full bg-[#c9a24a] animate-ping" />
          <span className="font-cinzel text-xs uppercase tracking-[0.25em] text-[#ebcf86] font-semibold">
            Round {round} · Scene {currentIdx + 1} of {scenes.length}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Sound Toggle */}
          <button
            onClick={toggleSound}
            aria-label={isMuted ? "Unmute audio" : "Mute audio"}
            className="grid h-11 w-11 place-items-center rounded-full bg-[#11161d]/85 border border-[#c9a24a]/30 text-[#ebcf86] hover:bg-[#1a222c] transition shadow"
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          {/* Pause / Play */}
          <button
            onClick={togglePlayback}
            aria-label={isPlaying ? "Pause visual story" : "Play visual story"}
            className="grid h-11 w-11 place-items-center rounded-full bg-[#11161d]/85 border border-[#c9a24a]/30 text-[#ebcf86] hover:bg-[#1a222c] transition shadow"
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            onClick={replay}
            className="flex min-h-11 items-center gap-2 rounded border border-[#c9a24a]/30 bg-[#11161d]/85 px-3 text-xs font-cinzel text-[#ebcf86] transition hover:bg-[#1a222c]"
          >
            <RotateCcw size={13} aria-hidden="true" /> Replay story
          </button>

          {/* Direct Skip to Workspace Button */}
          <button
            onClick={finish}
            className="flex min-h-11 items-center gap-2 px-3.5 py-1.5 rounded bg-[#161c24]/90 hover:bg-[#222b38] border border-[#c9a24a]/40 text-xs font-cinzel text-[#ebcf86] tracking-wider transition shadow-md"
          >
            <span>Skip to Workspace</span>
            <SkipForward size={12} />
          </button>
        </div>
      </header>

      {/* 
        LAYER 4: TITLE CUE IN CENTER (Only when title cue is active)
      */}
      <div className="relative z-20 flex-1 flex items-center justify-center pointer-events-none px-6">
        {titleCue && (
          <div className="text-center max-w-3xl anim-fade-up">
            <h1 className="font-cinzel text-2xl sm:text-3xl md:text-5xl font-bold uppercase tracking-[0.25em] text-[#ebcf86] gold-glow drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
              {titleCue.text}
            </h1>
          </div>
        )}
      </div>

      {/* 
        LAYER 5: BOTTOM LETTERBOX - DIALOGUE & SUBTITLES
        Strictly anchored at the bottom (bottom-[12vh]), ensuring 80%+ unobstructed view of the artwork!
      */}
      <footer className="relative z-40 bg-gradient-to-t from-[#090c10] via-[#090c10]/95 to-transparent pt-10 pb-6 px-6 md:px-12 flex flex-col justify-end space-y-4">
        {/* Dialogue / Whisper Subtitle */}
        <div className="max-w-3xl mx-auto w-full text-center min-h-[58px] flex flex-col items-center justify-center pointer-events-none">
          {speechCue && (
            <div className="anim-fade-up space-y-1">
              {speechCue.who && (
                <span className="font-cinzel text-xs uppercase tracking-[0.4em] text-[#c9a24a] font-semibold block">
                  {speechCue.who}
                </span>
              )}
              <p
                className={`font-spectral text-lg md:text-2xl text-[#f0ede6] leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
                  speechCue.kind === "whisper" ? "italic text-[#ebcf86]/90" : ""
                }`}
              >
                “{speechCue.text}”
              </p>
            </div>
          )}
        </div>

        {/* Progress Timeline Scrubber */}
        <div className="max-w-4xl mx-auto w-full">
          <div className="w-full bg-[#161c24] h-1.5 rounded-full overflow-hidden border border-[#c9a24a]/20">
            <div
              className="h-full bg-gradient-to-r from-[#c9a24a] to-[#ebcf86] transition-all duration-100 ease-linear shadow-[0_0_8px_rgba(201,162,74,0.6)]"
              style={{ width: `${Math.min(100, (localTime / scene.dur) * 100)}%` }}
            />
          </div>
        </div>

        {/* Navigation Controls Bar */}
        <div className="max-w-4xl mx-auto w-full flex items-center justify-between text-xs font-cinzel text-[#a99f88] pt-1">
          <button
            onClick={handlePrev}
            disabled={currentIdx === 0}
            className="flex min-h-11 items-center gap-1.5 px-3.5 py-1.5 rounded border border-[#c9a24a]/20 hover:text-[#ebcf86] hover:border-[#c9a24a]/40 disabled:opacity-20 transition"
          >
            <ArrowLeft size={12} />
            <span>Previous</span>
          </button>

          {/* Dots Indicator for all 8 Scenes */}
          <div className="flex items-center gap-2">
            {scenes.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => goToScene(idx)}
                aria-current={idx === currentIdx ? "step" : undefined}
                className="grid h-11 min-w-8 place-items-center"
                aria-label={`Jump to scene ${idx + 1}`}
              ><span className={`block h-2 rounded-full transition-all ${idx === currentIdx ? "w-6 bg-[#ebcf86] shadow-[0_0_8px_rgba(201,162,74,0.8)]" : "w-2 bg-[#1c2430] hover:bg-[#c9a24a]/50"}`} /></button>
            ))}
          </div>

          <button
            onClick={handleNext}
            className="flex min-h-11 items-center gap-2 px-5 py-2 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-semibold tracking-wider transition shadow-md shadow-[#c9a24a]/25"
          >
            <span>
              {isFinalScene ? `Enter Round ${round} Workspace` : "Next Scene"}
            </span>
            <ArrowRight size={13} />
          </button>
        </div>
      </footer>
    </div>
  );
}
