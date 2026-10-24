"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { Play, Pause, Volume2, VolumeX, SkipForward, ArrowRight, Sparkles } from "lucide-react";
import { startScore, type Score, type ScoreMode } from "@/lib/score";

export interface StoryScene {
  id: number;
  image: string;
  eyebrow?: string;
  title?: string;
  speaker?: string;
  avatarText?: string;
  dialogue?: string;
  narration?: string;
  durationSeconds: number;
}

const ROUND_1_SCENES: StoryScene[] = [
  {
    id: 1,
    image: "/assets/bank.jpg",
    eyebrow: "Diagon Alley · London · Midnight",
    title: "GRINGOTTS WIZARDING BANK",
    narration: "For centuries, the goblin vaults have guarded the wealth of the wizarding world. But beneath the polished marble, the numbers no longer add up.",
    durationSeconds: 7
  },
  {
    id: 2,
    image: "/assets/ledger.jpg",
    eyebrow: "Archival Department · Vault 7",
    speaker: "Hermione Granger",
    avatarText: "HG",
    dialogue: "The problem isn't that the records are complicated. The problem is that we don't know which records we can trust.",
    narration: "Seven ledgers hold figures that contradict one another: deposits recorded twice, phantom withdrawals, and impossible balances.",
    durationSeconds: 8
  },
  {
    id: 3,
    image: "/assets/vaults.jpg",
    eyebrow: "Subterranean Railway · Level 9",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "Someone has bewitched the books to lie. Every night, gold is siphoned from vaults that should be sealed.",
    narration: "A single cart returned from the deep vaults lighter than it went down. An invisible siphon has opened.",
    durationSeconds: 8
  },
  {
    id: 4,
    image: "/assets/records.jpg",
    eyebrow: "Forensic Analysis",
    speaker: "Albus Dumbledore",
    avatarText: "AD",
    dialogue: "You are looking at something far more dangerous than clerical error. Someone is using Gringotts to build a shadow war chest.",
    narration: "Twelve fraudulent transfers all converge on a single unregistered entity: Morsmordre Holdings.",
    durationSeconds: 8
  }
];

const ROUND_2_SCENES: StoryScene[] = [
  {
    id: 1,
    image: "/assets/r2-hall.jpg",
    eyebrow: "Diagon Alley Rehabilitation Fund",
    title: "THE GOBLIN'S GAMBIT",
    narration: "War has left Diagon Alley scarred. Gringotts opens an interest-free lending reserve of 400 Galleons to rebuild the magical economy.",
    durationSeconds: 7
  },
  {
    id: 2,
    image: "/assets/r2-goblin.jpg",
    eyebrow: "Council of Goblins",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "We have 400 Galleons available. But six applicants demand 650. You must choose who receives trust and who is turned away.",
    narration: "Honest shopkeepers compete against powerful families. One wrong allocation could collapse the bank's liquidity.",
    durationSeconds: 8
  },
  {
    id: 3,
    image: "/assets/r2-shadow.jpg",
    eyebrow: "Secret Informant",
    speaker: "Severus Snape",
    avatarText: "SS",
    dialogue: "The Dark Lord isn't trying to rob Gringotts. He is trying to control where the gold goes. Follow where the siphon leads, not who signs the parchment.",
    narration: "One of the applicants is a shell front created by Voldemort's followers. Identify and reject it before gold leaves the vault.",
    durationSeconds: 8
  }
];

const ROUND_3_SCENES: StoryScene[] = [
  {
    id: 1,
    image: "/assets/r3-run.jpg",
    eyebrow: "The Daily Prophet · Special Morning Edition",
    title: "THE SIEGE OF GRINGOTTS",
    narration: "Headlines scream: 'CURSED VAULTS LEAKING GOLD'. Panic erupts across magical Britain as thousands rush to withdraw their life savings.",
    durationSeconds: 7
  },
  {
    id: 2,
    image: "/assets/r3-vault.jpg",
    eyebrow: "Liquidity Crisis",
    speaker: "Griphook",
    avatarText: "GH",
    dialogue: "Reserves are plummeting! If we satisfy all withdrawal demands, Gringotts will collapse before noon!",
    narration: "Loan defaults strike simultaneously. The wizarding economy is teetering on the edge of total ruin.",
    durationSeconds: 8
  },
  {
    id: 3,
    image: "/assets/r3-finale.jpg",
    eyebrow: "Hogwarts Emergency Appeal",
    speaker: "Albus Dumbledore",
    avatarText: "AD",
    dialogue: "You cannot save everyone with the resources you have. Defend Gringotts, shield Hogwarts, and hold the line against the Dark Lord.",
    narration: "The final battle will be decided not by wands alone, but by the strategic survival of the wizarding economy.",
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

  // Adjust scene intensity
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
      {/* Background with Ken Burns panning & zoom */}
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
        {/* Cinematic Vignette & Letterbox gradients */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090c10] via-transparent to-[#090c10]/80" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_35%,_rgba(9,12,16,0.92)_100%)]" />
      </div>

      {/* Floating Dust / Magical Specks */}
      <div className="pointer-events-none absolute inset-0 z-10 opacity-30">
        <div className="w-full h-full bg-[radial-gradient(#c9a24a_1px,_transparent_1px)] [background-size:32px_32px]" />
      </div>

      {/* Top Header Controls */}
      <header className="relative z-20 h-20 px-8 flex items-center justify-between border-b border-[#c9a24a]/20 backdrop-blur-md bg-[#090c10]/40">
        <div className="flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-[#c9a24a] animate-ping" />
          <span className="font-cinzel text-xs uppercase tracking-[0.25em] text-[#ebcf86] font-semibold">
            Visual Story · Scene {currentIdx + 1} of {scenes.length}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Sound Toggle */}
          <button
            onClick={toggleSound}
            aria-label={isMuted ? "Unmute audio" : "Mute audio"}
            className="p-2 rounded-full bg-[#11161d]/80 border border-[#c9a24a]/30 text-[#ebcf86] hover:bg-[#1a222c] transition"
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          {/* Pause / Play */}
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            aria-label={isPlaying ? "Pause visual story" : "Play visual story"}
            className="p-2 rounded-full bg-[#11161d]/80 border border-[#c9a24a]/30 text-[#ebcf86] hover:bg-[#1a222c] transition"
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>

          {/* Skip to Investigation Button */}
          <button
            onClick={() => {
              scoreRef.current?.stop();
              onComplete();
            }}
            className="flex items-center gap-2 px-4 py-2 rounded bg-[#161c24]/90 hover:bg-[#202834] border border-[#c9a24a]/40 text-xs font-cinzel text-[#ebcf86] tracking-wider transition shadow-lg"
          >
            <span>Skip to Workspace</span>
            <SkipForward size={13} />
          </button>
        </div>
      </header>

      {/* Center Cinematic Dialogue & Subtitle Card */}
      <main className="relative z-20 max-w-4xl mx-auto w-full px-6 flex-1 flex flex-col justify-center items-center text-center">
        {/* Eyebrow location badge */}
        {scene.eyebrow && (
          <div className="mb-4 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#11161d]/80 border border-[#c9a24a]/30 text-xs font-cinzel tracking-[0.2em] text-[#c9a24a]">
            <Sparkles size={12} />
            <span>{scene.eyebrow}</span>
          </div>
        )}

        {/* Big Title if present */}
        {scene.title && (
          <h1 className="font-cinzel text-3xl md:text-5xl font-bold tracking-[0.2em] text-[#ebcf86] mb-4 drop-shadow-[0_0_25px_rgba(201,162,74,0.4)]">
            {scene.title}
          </h1>
        )}

        {/* Character Dialogue Box */}
        {scene.dialogue && (
          <div className="my-4 p-6 rounded-xl bg-[#0e131a]/90 border border-[#c9a24a]/35 max-w-2xl backdrop-blur-md shadow-2xl space-y-3">
            {scene.speaker && (
              <div className="flex items-center justify-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#18202b] border border-[#c9a24a]/40 flex items-center justify-center text-[11px] font-cinzel font-bold text-[#ebcf86]">
                  {scene.avatarText || scene.speaker[0]}
                </span>
                <span className="font-cinzel text-xs font-semibold tracking-wider text-[#ebcf86]">
                  {scene.speaker}
                </span>
              </div>
            )}
            <p className="font-spectral text-lg md:text-xl text-[#f0ede6] italic leading-relaxed">
              &ldquo;{scene.dialogue}&rdquo;
            </p>
          </div>
        )}

        {/* Narration */}
        {scene.narration && (
          <p className="max-w-2xl font-spectral text-sm md:text-base text-[#eadfc4]/85 leading-relaxed bg-[#090c10]/60 p-3 rounded-lg backdrop-blur-sm">
            {scene.narration}
          </p>
        )}
      </main>

      {/* Bottom Timeline & Navigation Bar */}
      <footer className="relative z-20 pb-8 px-8 max-w-5xl mx-auto w-full space-y-4">
        {/* Progress Bar */}
        <div className="w-full bg-[#161c24] h-1.5 rounded-full overflow-hidden border border-[#c9a24a]/20">
          <div
            className="h-full bg-gradient-to-r from-[#c9a24a] to-[#ebcf86] transition-all duration-100 ease-linear shadow-[0_0_8px_rgba(201,162,74,0.6)]"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-between text-xs font-cinzel text-[#a99f88]">
          <button
            onClick={handlePrev}
            disabled={currentIdx === 0}
            className="px-4 py-2 rounded border border-[#c9a24a]/20 hover:text-[#ebcf86] hover:border-[#c9a24a]/40 disabled:opacity-30 transition"
          >
            ← Previous
          </button>

          {/* Dots Indicator */}
          <div className="flex items-center gap-2">
            {scenes.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => {
                  setCurrentIdx(idx);
                  setProgress(0);
                }}
                className={`w-2 h-2 rounded-full transition-all ${
                  idx === currentIdx
                    ? "w-6 bg-[#ebcf86] shadow-[0_0_8px_rgba(201,162,74,0.8)]"
                    : "bg-[#1c2430] hover:bg-[#c9a24a]/50"
                }`}
                aria-label={`Go to scene ${idx + 1}`}
              />
            ))}
          </div>

          <button
            onClick={handleNext}
            className="flex items-center gap-2 px-6 py-2.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-semibold tracking-wider transition shadow-lg shadow-[#c9a24a]/25"
          >
            <span>{isFinalScene ? `Enter Round ${round} Workspace` : "Next Scene"}</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </footer>
    </div>
  );
}
