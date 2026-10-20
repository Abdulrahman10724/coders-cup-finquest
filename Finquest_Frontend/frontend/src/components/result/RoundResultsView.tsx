'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Parchment } from '@/components/ui/Parchment';
import { Emblem } from '@/components/ui/Emblem';
import { SimulationResult } from '@/lib/mock/gameState';
import {
  DUMBLEDORE_RESULT_MESSAGE,
  MORSMORDRE_CLUE,
  SNAPE_SEALED_NOTE,
  FUTURE_ROUNDS
} from '@/lib/mock/dialogue';

interface RoundResultsViewProps {
  result: SimulationResult;
  onBackToDashboard: () => void;
  onResetDemo: () => void;
}

export const RoundResultsView: React.FC<RoundResultsViewProps> = ({
  result,
  onBackToDashboard,
  onResetDemo
}) => {
  const [showSnapeNote, setShowSnapeNote] = useState(false);
  const [currentReveal, setCurrentReveal] = useState(0);
  // Reveal sections one at a time for drama
  const reveals = ['score', 'dumbledore', 'clue', 'snape', 'next'];

  const handleAdvanceReveal = () => {
    if (currentReveal < reveals.length - 1) {
      setCurrentReveal(prev => prev + 1);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-8">
      {/* Prototype Simulation Disclaimer */}
      <div className="p-3 bg-[var(--hl-surface-2)] border border-[var(--hl-border)] rounded-[8px] flex items-center gap-2 text-xs text-[var(--hl-text-secondary)]">
        <span className="text-[var(--hl-gold)] font-mono font-bold">[PROTOTYPE SIMULATION]</span>
        <span>All scores, findings, and clue unlocks below are simulated demo data. Official results are determined exclusively by the backend engine.</span>
      </div>

      {/* Main header */}
      <div className="text-center space-y-2 py-4">
        <div className="flex items-center justify-center gap-2 mb-1">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[var(--hl-gold)]/30" />
          <span className="font-mono text-xs tracking-widest uppercase text-[var(--hl-gold)]">
            Round 1 — Investigation Complete
          </span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[var(--hl-gold)]/30" />
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[var(--hl-text-primary)]">
          The Ledger of Perfect Borrowers
        </h1>
        <p className="text-sm text-[var(--hl-text-muted)]">
          Gringotts Sub-Level 7 Audit Division — Evaluation Summary
        </p>
      </div>

      {/* Score Breakdown (always visible) */}
      <div className="p-6 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[14px] shadow-lg space-y-5">
        <div className="flex items-center justify-between border-b border-[var(--hl-border-subtle)] pb-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[var(--hl-text-primary)]">
              Investigation Score Breakdown
            </h2>
            <p className="text-xs text-[var(--hl-text-muted)]">
              Sample scoring — max 150 points per round
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono text-4xl font-bold text-[var(--hl-gold)] tabular-nums">
              {result.netScore}
            </div>
            <div className="text-xs text-[var(--hl-text-muted)] font-mono">
              out of {result.maxScore} pts
            </div>
          </div>
        </div>

        {/* Score Category Bars */}
        <div className="space-y-3">
          {[
            {
              label: 'Evidence Quality',
              value: result.evidenceScore,
              max: 20,
              color: 'var(--hl-success)'
            },
            {
              label: 'Data Analysis Accuracy',
              value: result.dataQualityScore,
              max: 25,
              color: 'var(--hl-info)'
            },
            {
              label: 'Verified Findings (×25)',
              value: result.confirmedFindings.length * 25,
              max: 100,
              color: 'var(--hl-gold)'
            },
            {
              label: 'False Positive Penalties',
              value: -result.falsePositivePenalty,
              max: 0,
              color: 'var(--hl-danger)'
            }
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-4">
              <div className="w-44 shrink-0 text-xs text-[var(--hl-text-secondary)]">{item.label}</div>
              <div className="flex-1 bg-[var(--hl-surface-3)] rounded-full h-2 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(0, (Math.abs(item.value) / Math.max(item.max, 1)) * 100)}%`,
                    backgroundColor: item.color
                  }}
                />
              </div>
              <span className="font-mono text-xs font-bold tabular-nums w-16 text-right"
                style={{ color: item.color }}>
                {item.value >= 0 ? `+${item.value}` : item.value} pts
              </span>
            </div>
          ))}
        </div>

        {/* Confirmed vs Missed Findings */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--hl-border-subtle)]">
          {/* Confirmed */}
          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--hl-success)]">
              ✓ Confirmed Discoveries
            </span>
            {result.confirmedFindings.map((finding) => (
              <div
                key={finding}
                className="flex items-center gap-2 p-2.5 rounded-[7px] bg-[var(--hl-success-bg)] border border-[var(--hl-success)]/30 text-xs font-mono"
              >
                <span className="text-[var(--hl-success)]">●</span>
                <span className="text-[var(--hl-text-primary)]">{finding}</span>
                <Badge variant="success" size="sm">Verified</Badge>
              </div>
            ))}
          </div>

          {/* Missed */}
          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--hl-warning)]">
              ○ Missed / Incomplete
            </span>
            {result.missedFindings.length === 0 ? (
              <div className="p-2.5 rounded-[7px] bg-[var(--hl-success-bg)] text-xs text-[var(--hl-success)]">
                No missed findings. Excellent audit performance.
              </div>
            ) : result.missedFindings.map((finding) => (
              <div
                key={finding}
                className="flex items-center gap-2 p-2.5 rounded-[7px] bg-[var(--hl-warning-bg)] border border-[var(--hl-warning)]/30 text-xs font-mono"
              >
                <span className="text-[var(--hl-warning)]">○</span>
                <span className="text-[var(--hl-text-secondary)]">{finding}</span>
                <Badge variant="warning" size="sm">Missed</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sequential Reveal Sections */}
      {/* 1. Dumbledore's Message */}
      {currentReveal >= 0 && (
        <div className="space-y-3 animate-in fade-in duration-500">
          <Parchment
            title={DUMBLEDORE_RESULT_MESSAGE.quote}
            subtitle={`${DUMBLEDORE_RESULT_MESSAGE.speaker} — ${DUMBLEDORE_RESULT_MESSAGE.title}`}
            date="End of Round 1"
            sealColor="gold"
          >
            {DUMBLEDORE_RESULT_MESSAGE.body.map((para, i) => (
              <p key={i} className="mb-3 last:mb-0">{para}</p>
            ))}
          </Parchment>
        </div>
      )}

      {/* 2. Morsmordre Clue Card */}
      {result.clueUnlocked && currentReveal >= 1 && (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--hl-gold)] animate-pulse" />
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--hl-gold)] font-semibold">
              Evidence Dossier Unlocked
            </span>
            <Badge variant="gold" size="sm">FIRST CLUE</Badge>
          </div>

          <div className="p-6 bg-[var(--hl-forest-950)] border-2 border-[var(--hl-gold)]/60 rounded-[14px] shadow-xl relative overflow-hidden">
            {/* Decorative glow */}
            <div className="absolute inset-0 bg-gradient-to-br from-[var(--hl-gold)]/5 via-transparent to-[var(--hl-forest-900)]/30 pointer-events-none" />

            <div className="relative space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Emblem type="morsmordre" size={18} className="text-[var(--hl-gold)]" />
                    <span className="font-mono text-[11px] tracking-widest text-[var(--hl-gold)] uppercase">
                      {MORSMORDRE_CLUE.code}
                    </span>
                    <Badge variant="gold" size="sm">{MORSMORDRE_CLUE.type}</Badge>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[var(--hl-gold-pale)]">
                    {MORSMORDRE_CLUE.title}
                  </h3>
                  <p className="text-xs text-[var(--hl-text-muted)] italic mt-0.5">
                    {MORSMORDRE_CLUE.subtitle}
                  </p>
                </div>
              </div>

              <p className="text-sm text-[var(--hl-text-secondary)] leading-relaxed border-l-2 border-[var(--hl-gold)]/30 pl-4">
                {MORSMORDRE_CLUE.description}
              </p>

              <div className="p-3 bg-[var(--hl-surface-1)]/60 rounded-[8px] border border-[var(--hl-gold)]/20 text-xs text-[var(--hl-warning)] font-serif italic">
                Implication: {MORSMORDRE_CLUE.implication}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Snape's Sealed Note */}
      {result.snapeNoteUnlocked && currentReveal >= 2 && (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-2">
          <div className="flex items-center gap-2">
            <Emblem type="snape" size={16} className="text-[var(--hl-text-muted)]" />
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--hl-text-muted)] font-semibold">
              Sealed Correspondence from S. Snape
            </span>
            <Badge variant="neutral" size="sm">CLASSIFIED</Badge>
          </div>

          {!showSnapeNote ? (
            <button
              type="button"
              onClick={() => setShowSnapeNote(true)}
              className="w-full p-5 bg-[#1C1F1D] border border-[var(--hl-border-strong)] rounded-[10px] flex items-center justify-center gap-3 hover:border-[var(--hl-gold-deep)] transition-colors focus-hl"
            >
              <span className="text-2xl">🪄</span>
              <div className="text-center">
                <span className="block font-serif font-bold text-[var(--hl-text-primary)] text-sm">
                  Sealed with Professor Snape&apos;s Black Wax
                </span>
                <span className="text-xs text-[var(--hl-text-muted)]">
                  Click to break the seal and read.
                </span>
              </div>
            </button>
          ) : (
            <Parchment
              title="From the Desk of Professor Severus Snape"
              subtitle="Potions Master & Head of Slytherin House"
              date="Restricted Communication"
              sealColor="black"
            >
              {SNAPE_SEALED_NOTE.noteText}
            </Parchment>
          )}
        </div>
      )}

      {/* 4. Future Rounds Preview */}
      {currentReveal >= 3 && (
        <div className="animate-in fade-in duration-500 space-y-4">
          <div className="flex items-center gap-2">
            <div className="h-px flex-1 bg-[var(--hl-border-subtle)]" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--hl-text-muted)]">
              Ahead in the Hollow Ledger
            </span>
            <div className="h-px flex-1 bg-[var(--hl-border-subtle)]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FUTURE_ROUNDS.map((round) => (
              <div
                key={round.roundNumber}
                className="p-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] opacity-60 relative overflow-hidden"
              >
                {/* Lock Overlay */}
                <div className="absolute top-3.5 right-3.5">
                  <Badge variant="neutral" size="sm">🔒 LOCKED</Badge>
                </div>

                <span className="font-mono text-[11px] text-[var(--hl-text-muted)] uppercase tracking-wider block mb-1">
                  Round {round.roundNumber}
                </span>
                <h3 className="font-serif font-bold text-sm text-[var(--hl-text-primary)] mb-2 pr-8">
                  {round.title}
                </h3>
                <p className="text-xs text-[var(--hl-text-muted)] leading-relaxed">
                  {round.teaser}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Advance Reveal Button (sequential) */}
      {currentReveal < reveals.length - 1 && (
        <div className="flex justify-center">
          <Button
            variant="gold-outline"
            size="md"
            onClick={handleAdvanceReveal}
            icon={<span>▼</span>}
          >
            {currentReveal === 0 && 'Receive Dumbledore\'s Message'}
            {currentReveal === 1 && 'Reveal Morsmordre Holdings Clue'}
            {currentReveal === 2 && 'Open Snape\'s Sealed Note'}
            {currentReveal === 3 && 'Preview Future Rounds'}
          </Button>
        </div>
      )}

      {/* End Actions */}
      {currentReveal >= reveals.length - 1 && (
        <div className="flex flex-wrap items-center justify-center gap-4 py-4 border-t border-[var(--hl-border-subtle)] animate-in fade-in duration-500">
          <Button variant="secondary" onClick={onBackToDashboard}>
            ← Return to Mission Control
          </Button>
          <Button variant="ghost" onClick={onResetDemo} className="text-[var(--hl-text-muted)]">
            Reset Prototype Demo
          </Button>
        </div>
      )}
    </div>
  );
};
