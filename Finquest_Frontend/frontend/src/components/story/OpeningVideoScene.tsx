'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Emblem } from '@/components/ui/Emblem';

interface OpeningVideoSceneProps {
  onComplete: () => void;
}

export const OpeningVideoScene: React.FC<OpeningVideoSceneProps> = ({ onComplete }) => {
  const [videoError, setVideoError] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [currentSlide, setCurrentSlide] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Cinematic storyboard beats if MP4 video file is not yet available in /public/media/
  const STORY_BEATS = [
    {
      title: "THE GREAT LEDGER OF GRINGOTTS",
      subtitle: "Seven centuries of unyielding magical precision.",
      text: "Deep within the granite foundations of Diagon Alley, goblin wardens have preserved the balance of the wizarding economy without error or compromise. Every Knut accounted for. Every transaction sealed in goblin iron.",
      detail: "LEDGER STATE: REPORTED CONCORDANT // AUDIT LEVEL: ALPHA"
    },
    {
      title: "THE PHANTOM SETTLEMENTS",
      subtitle: "A silent siphon beneath the vaults.",
      text: "Two weeks before the solar convergence, irregularities appeared in the subterranean tallies. Prominent customer accounts reported missing gold, duplicate retail debits, and blank transaction vouchers settled without coin.",
      detail: "DISCREPANCY DETECTED: 1,280 GALLEONS UNACCOUNTED"
    },
    {
      title: "THE NINTH BELL APPROACHES",
      subtitle: "Ancient goblin banking law cannot be revoked.",
      text: "When the Ninth Bell strikes at midnight, the Great Ledger finalizes all balances irrevocably. Corrupted entries will become legal wizarding truth, and the missing wealth will be lost forever into the subterranean shadows.",
      detail: "DEADLINE: 9 CHIMES // REMAINING WINDOW: FINITE"
    },
    {
      title: "YOUR APPOINTMENT",
      subtitle: "Sub-Level 7 Audit Chamber.",
      text: "You have been sworn in as Gringotts Financial Investigators. Reconcile customer complaints, trace the transaction records, and uncover the shadowy counterparty manipulating the bank.",
      detail: "MISSION: ROUND 1 — THE LEDGER OF PERFECT BORROWERS"
    }
  ];

  const handleNextBeat = () => {
    if (currentSlide < STORY_BEATS.length - 1) {
      setCurrentSlide(prev => prev + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div className="relative min-h-[85vh] flex flex-col items-center justify-center p-4 bg-[var(--hl-void)] text-[var(--hl-text-primary)] overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 bg-radial from-[var(--hl-forest-950)]/40 via-transparent to-black pointer-events-none" />

      {/* Main Screen Container */}
      <div className="relative w-full max-w-4xl bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[14px] overflow-hidden shadow-2xl flex flex-col">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-6 py-3 bg-[var(--hl-surface-2)] border-b border-[var(--hl-border-subtle)] text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--hl-gold)] animate-pulse" />
            <span className="font-mono text-[var(--hl-gold)] tracking-wider uppercase font-semibold">
              Opening Cinematic // Briefing
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCaptions(!showCaptions)}
              className={`px-2.5 py-1 rounded-[6px] border text-xs font-mono transition-colors focus-hl ${
                showCaptions 
                  ? 'bg-[var(--hl-forest-900)] text-[var(--hl-gold)] border-[var(--hl-gold-deep)]'
                  : 'bg-[var(--hl-surface-3)] text-[var(--hl-text-muted)] border-[var(--hl-border)]'
              }`}
            >
              Captions {showCaptions ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setIsMuted(!isMuted)}
              className="px-2.5 py-1 rounded-[6px] border border-[var(--hl-border)] bg-[var(--hl-surface-3)] text-[var(--hl-text-secondary)] hover:text-[var(--hl-text-primary)] text-xs font-mono transition-colors focus-hl"
            >
              {isMuted ? '🔇 Muted' : '🔊 Sound'}
            </button>

            <Button
              variant="ghost"
              size="sm"
              onClick={onComplete}
              className="text-[var(--hl-text-muted)] hover:text-[var(--hl-gold)] font-mono text-xs"
            >
              Skip Scene ⏩
            </Button>
          </div>
        </div>

        {/* Video Player OR Cinematic Storyboard Fallback */}
        <div className="relative min-h-[460px] flex flex-col justify-between p-8 sm:p-12">
          {/* Attempt local video /public/media/opening.mp4 */}
          {!videoError && (
            <video
              ref={videoRef}
              src="/media/opening.mp4"
              muted={isMuted}
              playsInline
              onError={() => setVideoError(true)}
              onEnded={onComplete}
              className="hidden" // Shown if video file exists, otherwise fallback provides rich experience
            />
          )}

          {/* Cinematic Poster & Story Fallback */}
          <div className="max-w-2xl mx-auto flex flex-col items-center text-center my-auto space-y-5 animate-in fade-in duration-300">
            <div className="w-14 h-14 rounded-full bg-[var(--hl-forest-900)] border border-[var(--hl-gold-deep)]/50 flex items-center justify-center text-[var(--hl-gold)] shadow-lg">
              <Emblem type={currentSlide === 2 ? 'ninth-bell' : 'gringotts'} size={30} />
            </div>

            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[var(--hl-gold)]">
                {STORY_BEATS[currentSlide].subtitle}
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[var(--hl-text-primary)] mt-1">
                {STORY_BEATS[currentSlide].title}
              </h2>
            </div>

            <p className="text-sm sm:text-base text-[var(--hl-text-secondary)] leading-relaxed max-w-xl font-serif">
              {STORY_BEATS[currentSlide].text}
            </p>

            {/* Captions / Subtitle Bar */}
            {showCaptions && (
              <div className="px-4 py-2 bg-[var(--hl-surface-2)]/90 border border-[var(--hl-border-subtle)] rounded-[7px] text-xs font-mono text-[var(--hl-gold-pale)] shadow-xs">
                [Audio Transcript]: {STORY_BEATS[currentSlide].detail}
              </div>
            )}
          </div>

          {/* Stepper Dots & Advance Button */}
          <div className="flex items-center justify-between pt-8 border-t border-[var(--hl-border-subtle)]">
            <div className="flex items-center gap-2">
              {STORY_BEATS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCurrentSlide(i)}
                  className={`w-2.5 h-2.5 rounded-full transition-all focus-hl ${
                    i === currentSlide
                      ? 'bg-[var(--hl-gold)] w-6'
                      : i < currentSlide
                      ? 'bg-[var(--hl-forest-700)]'
                      : 'bg-[var(--hl-surface-3)]'
                  }`}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>

            <Button
              variant="primary"
              size="md"
              onClick={handleNextBeat}
            >
              {currentSlide === STORY_BEATS.length - 1 ? 'Enter Gringotts →' : 'Continue →'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
