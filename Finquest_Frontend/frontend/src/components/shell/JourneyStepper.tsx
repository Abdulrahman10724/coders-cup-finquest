'use client';

import React from 'react';
import { GameJourneyStep } from '@/lib/mock/gameState';

interface JourneyStepperProps {
  currentStep: GameJourneyStep;
  onSelectStep: (step: GameJourneyStep) => void;
}

const STEPS: { key: GameJourneyStep; label: string; number: number }[] = [
  { key: 'join', label: 'Join', number: 1 },
  { key: 'opening', label: 'Opening Video', number: 2 },
  { key: 'arrival', label: 'Arrival', number: 3 },
  { key: 'dashboard', label: 'Dashboard', number: 4 },
  { key: 'complaints', label: 'Complaints', number: 5 },
  { key: 'archives', label: 'Dataset Archives', number: 6 },
  { key: 'workspace', label: 'Workspace', number: 7 },
  { key: 'results', label: 'Round 1 Results', number: 8 },
];

export const JourneyStepper: React.FC<JourneyStepperProps> = ({
  currentStep,
  onSelectStep
}) => {
  const currentIndex = STEPS.findIndex(s => s.key === currentStep);

  return (
    <nav 
      aria-label="Investigation progress steps"
      className="bg-[var(--hl-surface-1)] border-b border-[var(--hl-border-subtle)] px-4 py-2 overflow-x-auto select-none"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-1 text-xs min-w-[780px]">
        {STEPS.map((step, idx) => {
          const isActive = step.key === currentStep;
          const isPassed = idx < currentIndex;

          let badgeStyle = "bg-[var(--hl-surface-3)] text-[var(--hl-text-muted)] border-[var(--hl-border)]";
          let textStyle = "text-[var(--hl-text-muted)] hover:text-[var(--hl-text-secondary)]";

          if (isActive) {
            badgeStyle = "bg-[var(--hl-gold)] text-[var(--hl-text-inverse)] font-bold border-[var(--hl-gold)]";
            textStyle = "text-[var(--hl-gold-pale)] font-semibold";
          } else if (isPassed) {
            badgeStyle = "bg-[var(--hl-forest-900)] text-[var(--hl-success)] border-[var(--hl-success)]/40";
            textStyle = "text-[var(--hl-text-secondary)]";
          }

          return (
            <React.Fragment key={step.key}>
              <button
                type="button"
                onClick={() => onSelectStep(step.key)}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] transition-colors focus-hl ${
                  isActive ? 'bg-[var(--hl-surface-2)] shadow-xs' : 'hover:bg-[var(--hl-surface-2)]'
                }`}
                title={`Jump to ${step.label} stage`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] border ${badgeStyle}`}>
                  {isPassed ? '✓' : step.number}
                </span>
                <span className={textStyle}>{step.label}</span>
              </button>

              {idx < STEPS.length - 1 && (
                <span className="text-[var(--hl-border-strong)] text-[10px] select-none">
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
};
