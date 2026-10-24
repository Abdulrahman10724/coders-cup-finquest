"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { Play, Pause, Volume2, VolumeX, SkipForward, ArrowRight, Sparkles } from "lucide-react";
import { startScore, type Score, type ScoreMode } from "@/lib/score";

export interface StoryScene {
  id: number;
  image: string;
  isTitleScene?: boolean;
  eyebrow?: string;
  title?: string;
  speaker?: string;
  avatarText?: string;
  dialogue?: string;
  narration?: string;
  durationSeconds: number;
  overlayFx?: "ledger" | "trail" | "vault-red" | "decree" | "crisis-alert";
}

/* =========================================================================
   ROUND 1: THE CURSED LEDGER (8 FULL SCENES)
   ========================================================================= */
const ROUND_1_SCENES: StoryScene[] = [
  {
    id: 1,
    image: "/assets/bank.jpg",
    isTitleScene: true,
    eyebrow: "Diagon Alley · London · Midnight",
    title: "GRINGOTTS WIZARDING BANK",
    narration: "For centuries, the deep vaults have guarded the wealth of the wizarding world. But beneath the polished marble, the numbers no longer add up.",
    durationSeconds: 8
  },
  {
    id: 2,
    image: "/assets/ledger.jpg",
    eyebrow: "Archival Department · Vault 7",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "Seven vaults. Seven ledgers. Not one of them agrees.",
    narration: "Deposits recorded twice, phantom withdrawals from vaults that do not exist, and balances no honest arithmetic could produce.",
    overlayFx: "ledger",
    durationSeconds: 9
  },
  {
    id: 3,
    image: "/assets/vaults.jpg",
    eyebrow: "Subterranean Railway · Level 9",
    speaker: "Hermione Granger",
    avatarText: "HG",
    dialogue: "The problem isn't that the records are complicated. The problem is that we don't know which records we can trust.",
    narration: "Far beneath London, a cart returns from the high-security caverns lighter than it went down. An unauthorized siphon has opened.",
    overlayFx: "vault-red",
    durationSeconds: 8
  },
  {
    id: 4,
    image: "/assets/records.jpg",
    eyebrow: "Forensic Analysis",
    speaker: "Hermione Granger",
    avatarText: "HG",
    dialogue: "That's not possible… someone has bewitched the books to lie.",
    narration: "Twelve fraudulent transfers, executed across three full moons, all converge on a single unindexed entity: Morsmordre Holdings.",
    overlayFx: "trail",
    durationSeconds: 9
  },
  {
    id: 5,
    image: "/assets/r2-hall.jpg",
    eyebrow: "The Investigation Chamber",
    speaker: "Harry Potter",
    avatarText: "HP",
    dialogue: "Do you know who's behind Morsmordre Holdings?",
    narration: "Griphook replies: 'No. But if the records cannot be trusted, neither can the trail they reveal. You must follow the gold.'",
    durationSeconds: 8
  },
  {
    id: 6,
    image: "/assets/r2-shadow.jpg",
    eyebrow: "Senior Advisory",
    speaker: "Albus Dumbledore",
    avatarText: "AD",
    dialogue: "You have discovered something far more dangerous than clerical error. Someone is using Gringotts to build a shadow war chest.",
    narration: "Find the truth hidden among the numbers before the Ninth Bell strikes.",
    durationSeconds: 8
  },
  {
    id: 7,
    image: "/assets/r2-parchment.jpg",
    eyebrow: "By Order of the Goblins",
    speaker: "Bill Weasley",
    avatarText: "BW",
    dialogue: "The books are sealed with ancient curse-wards. Strip away the duplicate noise and isolate the siphon.",
    narration: "Your objective: Clean the corrupted transaction ledger, flag impossible balances, and deliver forensic proof.",
    overlayFx: "decree",
    durationSeconds: 8
  },
  {
    id: 8,
    image: "/assets/bank.jpg",
    isTitleScene: true,
    eyebrow: "Investigation Begins",
    title: "ROUND I: THE CURSED LEDGER",
    narration: "Enter the code workspace. Inspect the ledger datasets, write your Python analysis scripts, and uncover Voldemort's financial front.",
    durationSeconds: 8
  }
];

/* =========================================================================
   ROUND 2: THE GOBLIN'S GAMBIT (8 FULL SCENES)
   ========================================================================= */
const ROUND_2_SCENES: StoryScene[] = [
  {
    id: 1,
    image: "/assets/r2-hall.jpg",
    isTitleScene: true,
    eyebrow: "Diagon Alley Recovery Session",
    title: "THE GOBLIN'S GAMBIT",
    narration: "War has left Diagon Alley damaged. Gringotts opens an interest-free lending reserve of 400 Galleons to rebuild the wizarding economy.",
    durationSeconds: 8
  },
  {
    id: 2,
    image: "/assets/r2-goblin.jpg",
    eyebrow: "Council of Goblins",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "The gold is finite — 400 Galleons only. But six applicants demand 650. You must choose who receives trust and who is turned away.",
    narration: "Honest shopkeepers compete against powerful families. One careless allocation could collapse the bank's liquidity reserve.",
    durationSeconds: 8
  },
  {
    id: 3,
    image: "/assets/ledger.jpg",
    eyebrow: "Community Applications",
    speaker: "Rubeus Hagrid",
    avatarText: "RH",
    dialogue: "The sanctuary wards were blasted open by dark creatures. 75 Galleons will keep the magical beasts contained.",
    narration: "Fred and George Weasley request 80 G for joke supplies. St. Mungo's requests 100 G for emergency potion brewing.",
    durationSeconds: 8
  },
  {
    id: 4,
    image: "/assets/records.jpg",
    eyebrow: "Risk Assessment",
    speaker: "Hermione Granger",
    avatarText: "HG",
    dialogue: "All loans are strictly interest-free. We must evaluate credit risk, repayment cashflow, and genuine wizarding recovery impact.",
    narration: "Every galleon lent is a strategic piece moved on the wizarding board.",
    durationSeconds: 8
  },
  {
    id: 5,
    image: "/assets/r2-parchment.jpg",
    eyebrow: "Questionable Aristocracy",
    speaker: "Draco Malfoy",
    avatarText: "DM",
    dialogue: "Malfoy Enterprises offers substantial manor treasury bonds as collateral. 150 Galleons is a trivial sum for Gringotts.",
    narration: "High wealth, immense collateral — yet their political allegiances remain dangerously ambiguous.",
    durationSeconds: 8
  },
  {
    id: 6,
    image: "/assets/r2-shadow.jpg",
    eyebrow: "Confidential Warning",
    speaker: "Severus Snape",
    avatarText: "SS",
    dialogue: "The Dark Lord isn't trying to rob Gringotts. He is trying to control where the gold goes.",
    narration: "Not every borrower who appears respectable serves the wizarding world. Follow the hidden siphons.",
    durationSeconds: 8
  },
  {
    id: 7,
    image: "/assets/vaults.jpg",
    eyebrow: "Fraud Detection",
    speaker: "Ron Weasley",
    avatarText: "RW",
    dialogue: "Look at this syndicate: 'Morsmordre Magical Holdings' requesting 185 Galleons. The exact name from the Round 1 ledger!",
    narration: "Voldemort has submitted a fraudulent loan request under a shell entity. Spot the deception and deny them gold.",
    overlayFx: "trail",
    durationSeconds: 8
  },
  {
    id: 8,
    image: "/assets/r2-hall.jpg",
    isTitleScene: true,
    eyebrow: "Strategic Decisions Await",
    title: "ROUND II: LENDING BOARD",
    narration: "Allocate your 400 Galleon reserve wisely. Flag the Dark Lord's front entity and safeguard the bank's future.",
    durationSeconds: 8
  }
];

/* =========================================================================
   ROUND 3: THE SIEGE OF GRINGOTTS (8 FULL SCENES)
   ========================================================================= */
const ROUND_3_SCENES: StoryScene[] = [
  {
    id: 1,
    image: "/assets/r3-run.jpg",
    isTitleScene: true,
    eyebrow: "The Daily Prophet · Special Morning Edition",
    title: "THE SIEGE OF GRINGOTTS",
    narration: "Headlines scream: 'CURSED VAULTS LEAKING GOLD!' Panic erupts across magical Britain as witches and wizards rush to empty their vaults.",
    durationSeconds: 8
  },
  {
    id: 2,
    image: "/assets/r3-vault.jpg",
    eyebrow: "The Bank Run",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "Reserves are plummeting! If we satisfy all withdrawal demands, Gringotts will collapse before noon!",
    narration: "Thousands queue outside the marble doors. Liquidity drops from 18.6% towards critical insolvency levels.",
    overlayFx: "crisis-alert",
    durationSeconds: 8
  },
  {
    id: 3,
    image: "/assets/vaults.jpg",
    eyebrow: "Coordinated Default",
    speaker: "Ron Weasley",
    avatarText: "RW",
    dialogue: "Borrowers tied to Morsmordre Holdings have abruptly defaulted on all payments! A 65 Galleon direct capital write-off!",
    narration: "Voldemort has struck at the bank's balance sheet simultaneously from both sides.",
    durationSeconds: 8
  },
  {
    id: 4,
    image: "/assets/records.jpg",
    eyebrow: "War Room Intelligence",
    speaker: "Hermione Granger",
    avatarText: "HG",
    dialogue: "This was Voldemort's plan from the beginning. By creating panic and starving the bank of liquidity, he forces Gringotts into dependency.",
    narration: "If he controls the central bank, he controls the entire wizarding economy.",
    durationSeconds: 8
  },
  {
    id: 5,
    image: "/assets/r3-finale.jpg",
    eyebrow: "Emergency Appeal",
    speaker: "Albus Dumbledore",
    avatarText: "AD",
    dialogue: "Hogwarts requires emergency funding to repair its protective boundary wards and shield student families from the Death Eaters.",
    narration: "A request for 120 Galleons. But Gringotts cannot save everyone with the resources it currently holds.",
    durationSeconds: 8
  },
  {
    id: 6,
    image: "/assets/r2-shadow.jpg",
    eyebrow: "Strategic Directives",
    speaker: "Severus Snape",
    avatarText: "SS",
    dialogue: "You must freeze all assets belonging to the Morsmordre network immediately, before their gold is smuggled out of London.",
    narration: "Every directive you execute directly impacts customer protection, bank liquidity, and the defense of Hogwarts.",
    durationSeconds: 8
  },
  {
    id: 7,
    image: "/assets/bank.jpg",
    eyebrow: "Crisis Stabilization",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "Will we issue Goblin Emergency Reserve Bonds, or liquidate ancient dragon collateral? The choice rests with your team.",
    narration: "Balance the Gringotts Stability Score: Financial Health, Risk Management, Customer Protection, and Liquidity.",
    durationSeconds: 8
  },
  {
    id: 8,
    image: "/assets/r3-finale.jpg",
    isTitleScene: true,
    eyebrow: "The Final Stand",
    title: "ROUND III: CRISIS WAR ROOM",
    narration: "Execute your crisis strategy. Defend Gringotts, protect Hogwarts, and secure your place on the tournament leaderboard.",
    durationSeconds: 8
  }
];

interface RoundVisualStoryProps {
  round: 1 | 2 | 3;
  onComplete: () => void;
}

export function RoundVisualStory({ round, onComplete }: RoundVisualStoryProps) {
  const scenes = round === 1 ? ROUND_1_SCENES : round === 2 ? ROUND_2_SCENES : ROUND_3_SCENES;
  const scoreMode: ScoreMode = round === 1 ? "ledger" : round === 2 ? "gambit" : "war";

  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);

  const scoreRef = useRef<Score | null>(null);
  const scene = scenes[currentIdx]!;

  // Audio start & intensity adjustment
  useEffect(() => {
    try {
      scoreRef.current = startScore(scoreMode);
      if (isMuted) {
        scoreRef.current.setVolume(0);
      }
    } catch {
      // Audio context might require user interaction in some browsers
    }

    return () => {
      scoreRef.current?.stop();
    };
  }, [scoreMode, isMuted]);

  useEffect(() => {
    scoreRef.current?.setScene(scene.id, (currentIdx + 1) / scenes.length);
  }, [currentIdx, scene.id, scenes.length]);

  // Handle scene timer & auto-advance
  useEffect(() => {
    if (!isPlaying) return;

    setProgress(0);
    const durationMs = scene.durationSeconds * 1000;
    const intervalMs = 50;
    const step = (intervalMs / durationMs) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (currentIdx < scenes.length - 1) {
            setCurrentIdx((idx) => idx + 1);
            return 0;
          } else {
            clearInterval(timer);
            return 100;
          }
        }
        return prev + step;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [currentIdx, isPlaying, scene.durationSeconds, scenes.length]);

  const toggleSound = () => {
    if (isMuted) {
      scoreRef.current?.setVolume(0.25);
      setIsMuted(false);
    } else {
      scoreRef.current?.setVolume(0);
      setIsMuted(true);
    }
  };

  const handleNext = () => {
    if (currentIdx < scenes.length - 1) {
      setCurrentIdx((idx) => idx + 1);
      setProgress(0);
    } else {
      scoreRef.current?.stop();
      onComplete();
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      setCurrentIdx((idx) => idx - 1);
      setProgress(0);
    }
  };

  const isFinalScene = currentIdx === scenes.length - 1;

  return (
    <div className="fixed inset-0 z-50 bg-[#090c10] text-[#f0ede6] overflow-hidden flex flex-col justify-between select-none">
      {/* 
        CRITICAL DESIGN: Fullscreen Artwork with Ken Burns effect.
        85% of the screen is kept COMPLETELY unobstructed so the artwork shines.
      */}
      <div className="absolute inset-0 z-0">
        <Image
          key={scene.image}
          src={scene.image}
          alt={scene.title || "Visual story scene"}
          fill
          priority
          sizes="100vw"
          className="object-cover object-center scale-105 anim-pan transition-opacity duration-1000"
        />

        {/* Cinematic Vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_45%,_rgba(9,12,16,0.85)_100%)]" />
      </div>

      {/* Floating Subtle Ambient Dust Particles */}
      <div className="pointer-events-none absolute inset-0 z-10 opacity-25">
        <div className="w-full h-full bg-[radial-gradient(#c9a24a_1px,_transparent_1px)] [background-size:36px_36px]" />
      </div>

      {/* Atmospheric Overlays for specific scenes (non-blocking) */}
      {scene.overlayFx === "vault-red" && (
        <div className="pointer-events-none absolute right-[12%] top-[30%] h-48 w-48 rounded-full bg-[#8c2225]/35 blur-3xl animate-pulse z-10" />
      )}
      {scene.overlayFx === "ledger" && (
        <div className="pointer-events-none absolute top-24 right-8 z-10 bg-[#0e131a]/80 border border-[#c9a24a]/25 p-3 rounded text-[11px] font-mono text-[#ebcf86] max-w-xs backdrop-blur-sm hidden sm:block">
          <p className="text-[10px] text-[#7b8794] uppercase tracking-wider mb-1">Folio VII · Anomaly Scan</p>
          <p className="text-[#55c57a]">Vault 312: 4,120 G [Balanced]</p>
          <p className="text-[#d64545]">Vault 687: 1,950 G [Duplicate Entry]</p>
          <p className="text-[#d64545]">Vault 711: -8,400 G [Negative Impossible]</p>
        </div>
      )}
      {scene.overlayFx === "trail" && (
        <div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-10 bg-[#0e131a]/85 border border-[#c9a24a]/30 px-4 py-2 rounded-full text-xs font-mono text-[#ebcf86] backdrop-blur-sm hidden md:flex items-center gap-3">
          <span>Vault 713</span>
          <span className="text-[#c9a24a]">→</span>
          <span>Knockturn Trust</span>
          <span className="text-[#c9a24a]">→</span>
          <span className="text-[#d64545] font-bold">Morsmordre Holdings</span>
        </div>
      )}

      {/* 
        TOP BAR: Letterbox Bar (7vh) with subtle glassmorphic styling
      */}
      <header className="relative z-30 h-[7vh] min-h-[50px] px-6 md:px-8 flex items-center justify-between bg-gradient-to-b from-[#090c10]/95 via-[#090c10]/80 to-transparent">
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
            className="p-1.5 rounded-full bg-[#11161d]/80 border border-[#c9a24a]/30 text-[#ebcf86] hover:bg-[#1a222c] transition"
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          {/* Pause / Play */}
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            aria-label={isPlaying ? "Pause visual story" : "Play visual story"}
            className="p-1.5 rounded-full bg-[#11161d]/80 border border-[#c9a24a]/30 text-[#ebcf86] hover:bg-[#1a222c] transition"
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>

          {/* Skip to Workspace Button */}
          <button
            onClick={() => {
              scoreRef.current?.stop();
              onComplete();
            }}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded bg-[#161c24]/90 hover:bg-[#202834] border border-[#c9a24a]/40 text-xs font-cinzel text-[#ebcf86] tracking-wider transition shadow-md"
          >
            <span>Skip to Workspace</span>
            <SkipForward size={12} />
          </button>
        </div>
      </header>

      {/* 
        MIDDLE: Keep completely transparent for title-free viewing.
        Only display a subtle, compact title card if scene.isTitleScene is true.
      */}
      <div className="relative z-20 flex-1 flex items-center justify-center pointer-events-none px-6">
        {scene.isTitleScene && (
          <div className="text-center max-w-2xl px-6 py-4 rounded-xl bg-[#090c10]/60 backdrop-blur-sm border border-[#c9a24a]/25 shadow-2xl anim-fade-up">
            {scene.eyebrow && (
              <p className="font-cinzel text-xs tracking-[0.3em] uppercase text-[#c9a24a] mb-2 font-semibold">
                {scene.eyebrow}
              </p>
            )}
            <h1 className="font-cinzel text-2xl md:text-4xl font-bold tracking-[0.2em] text-[#ebcf86] drop-shadow-[0_0_20px_rgba(201,162,74,0.4)]">
              {scene.title}
            </h1>
          </div>
        )}
      </div>

      {/* 
        BOTTOM LETTERBOX: Anchored subtitles & dialogue.
        Notice: Text is NOT in the middle! It sits gently over the bottom 25% of the screen
        with a soft vertical gradient scrim, leaving the entire center view unobstructed.
      */}
      <footer className="relative z-30 bg-gradient-to-t from-[#090c10] via-[#090c10]/90 to-transparent pt-12 pb-6 px-6 md:px-12 flex flex-col justify-end space-y-4">
        {/* Dialogue / Subtitle Line */}
        <div className="max-w-3xl mx-auto w-full text-center space-y-2">
          {scene.speaker && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#11161d]/90 border border-[#c9a24a]/30 shadow-md">
              <span className="w-5 h-5 rounded-full bg-[#18202b] text-[10px] font-cinzel font-bold text-[#ebcf86] flex items-center justify-center">
                {scene.avatarText || scene.speaker[0]}
              </span>
              <span className="font-cinzel text-xs font-semibold tracking-wider text-[#ebcf86]">
                {scene.speaker}
              </span>
            </div>
          )}

          {scene.dialogue && (
            <p className="font-spectral text-base md:text-xl text-[#f0ede6] leading-relaxed drop-shadow-md">
              &ldquo;{scene.dialogue}&rdquo;
            </p>
          )}

          {scene.narration && (
            <p className="font-spectral text-xs md:text-sm text-[#eadfc4]/85 leading-relaxed max-w-2xl mx-auto drop-shadow">
              {scene.narration}
            </p>
          )}
        </div>

        {/* Progress Timeline Scrubber */}
        <div className="max-w-4xl mx-auto w-full">
          <div className="w-full bg-[#161c24] h-1.5 rounded-full overflow-hidden border border-[#c9a24a]/20">
            <div
              className="h-full bg-gradient-to-r from-[#c9a24a] to-[#ebcf86] transition-all duration-100 ease-linear shadow-[0_0_8px_rgba(201,162,74,0.6)]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Navigation Controls Bar */}
        <div className="max-w-4xl mx-auto w-full flex items-center justify-between text-xs font-cinzel text-[#a99f88] pt-1">
          <button
            onClick={handlePrev}
            disabled={currentIdx === 0}
            className="px-3.5 py-1.5 rounded border border-[#c9a24a]/20 hover:text-[#ebcf86] hover:border-[#c9a24a]/40 disabled:opacity-25 transition"
          >
            ← Previous
          </button>

          {/* Dots Indicator for all 8 Scenes */}
          <div className="flex items-center gap-1.5">
            {scenes.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => {
                  setCurrentIdx(idx);
                  setProgress(0);
                }}
                className={`h-2 rounded-full transition-all ${
                  idx === currentIdx
                    ? "w-6 bg-[#ebcf86] shadow-[0_0_8px_rgba(201,162,74,0.8)]"
                    : "w-2 bg-[#1c2430] hover:bg-[#c9a24a]/50"
                }`}
                aria-label={`Jump to scene ${idx + 1}`}
              />
            ))}
          </div>

          <button
            onClick={handleNext}
            className="flex items-center gap-2 px-5 py-2 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-semibold tracking-wider transition shadow-md shadow-[#c9a24a]/20"
          >
            <span>{isFinalScene ? `Enter Round ${round} Workspace` : "Next Scene"}</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </footer>
    </div>
  );
}
