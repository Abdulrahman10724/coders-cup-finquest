'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Emblem } from '@/components/ui/Emblem';
import { GRIPHOOK_ARRIVAL } from '@/lib/mock/dialogue';

interface ArrivalSceneProps {
  onContinue: () => void;
}

export const ArrivalScene: React.FC<ArrivalSceneProps> = ({ onContinue }) => {
  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[var(--hl-surface-1)] border-2 border-[var(--hl-border)] rounded-[14px] shadow-2xl overflow-hidden relative">
        {/* Ancient Stone Chamber Banner */}
        <div className="px-8 py-5 bg-[var(--hl-forest-950)] border-b border-[var(--hl-border)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--hl-surface-2)] border border-[var(--hl-gold-deep)] flex items-center justify-center text-[var(--hl-gold)]">
              <Emblem type="griphook" size={24} />
            </div>
            <div>
              <span className="font-mono text-[11px] tracking-wider uppercase text-[var(--hl-gold)] font-semibold">
                Subterranean Vault Chambers // Level 7
              </span>
              <h2 className="font-serif text-lg font-bold text-[var(--hl-text-primary)]">
                The Office of the High Keeper
              </h2>
            </div>
          </div>
          <span className="text-xs font-mono text-[var(--hl-text-muted)] border border-[var(--hl-border)] px-2.5 py-1 rounded bg-[var(--hl-surface-1)]">
            SECURE AUDIT ROOM
          </span>
        </div>

        {/* Chamber Narrative & Dialogue */}
        <div className="p-8 sm:p-10 space-y-6">
          {/* Griphook Identification Card */}
          <div className="flex items-center gap-4 p-4 rounded-[10px] bg-[var(--hl-surface-2)] border border-[var(--hl-border-subtle)]">
            <div className="w-14 h-14 rounded-full bg-[var(--hl-forest-900)] border-2 border-[var(--hl-gold)] flex items-center justify-center text-[var(--hl-gold)] shrink-0 shadow-md">
              <Emblem type="griphook" size={32} />
            </div>
            <div>
              <h3 className="font-serif text-base font-bold text-[var(--hl-text-primary)]">
                {GRIPHOOK_ARRIVAL.speaker}
              </h3>
              <p className="text-xs font-mono text-[var(--hl-gold)]">
                {GRIPHOOK_ARRIVAL.title}
              </p>
              <p className="text-xs text-[var(--hl-text-secondary)] italic mt-0.5">
                &ldquo;{GRIPHOOK_ARRIVAL.greeting}&rdquo;
              </p>
            </div>
          </div>

          {/* Dialogue Paragraphs */}
          <div className="space-y-4 font-serif text-[var(--hl-text-primary)] text-sm sm:text-base leading-relaxed pl-2 border-l-2 border-[var(--hl-gold-deep)]/40">
            {GRIPHOOK_ARRIVAL.dialogue.map((para, index) => (
              <p key={index} className="text-[var(--hl-text-secondary)]">
                {para}
              </p>
            ))}
          </div>

          {/* Key Mission Objective Callout */}
          <div className="p-4 rounded-[8px] bg-[var(--hl-forest-900)]/60 border border-[var(--hl-gold-deep)]/50 flex items-start gap-3">
            <span className="text-lg">📜</span>
            <div className="text-xs font-sans">
              <strong className="text-[var(--hl-gold)] block font-semibold mb-0.5">
                First Directive: Reconcile Customer Complaints
              </strong>
              <p className="text-[var(--hl-text-secondary)]">
                Inspect the urgent complaints from Harry Potter, Ron Weasley, and Hagrid. Examine the dataset archives to isolate the culprit transactions, and format your findings before the Ninth Bell seals our ledgers.
              </p>
            </div>
          </div>

          {/* Continue CTA */}
          <div className="pt-4 flex items-center justify-between border-t border-[var(--hl-border-subtle)]">
            <span className="text-xs font-mono text-[var(--hl-text-muted)]">
              Next Stage: Mission Control Dashboard
            </span>
            <Button
              variant="primary"
              size="lg"
              onClick={onContinue}
              icon={
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              }
            >
              {GRIPHOOK_ARRIVAL.actionLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
