'use client';

import React, { useEffect } from 'react';
import { DASHBOARD_TOUR_STEPS } from '@/lib/mock/dialogue';
import { Button } from '@/components/ui/Button';
import { Emblem } from '@/components/ui/Emblem';

interface DashboardTourProps {
  currentStepIndex: number;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export const DashboardTour: React.FC<DashboardTourProps> = ({
  currentStepIndex,
  onNext,
  onPrev,
  onClose
}) => {
  const step = DASHBOARD_TOUR_STEPS[currentStepIndex] || DASHBOARD_TOUR_STEPS[0];
  const totalSteps = DASHBOARD_TOUR_STEPS.length;

  useEffect(() => {
    // Keyboard navigation
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && currentStepIndex < totalSteps - 1) onNext();
      if (e.key === 'ArrowLeft' && currentStepIndex > 0) onPrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStepIndex, totalSteps, onClose, onNext, onPrev]);

  return (
    <div className="fixed inset-0 z-50 pointer-events-auto flex items-end sm:items-center justify-center p-4">
      {/* Dimmed backdrop highlight */}
      <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Tour Dialog Box */}
      <div 
        role="dialog"
        aria-label="Griphook Guided Spotlight Tour"
        className="relative w-full max-w-lg bg-[var(--hl-surface-1)] border-2 border-[var(--hl-gold)] rounded-[14px] shadow-2xl p-6 z-10 animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header with Griphook Identity */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--hl-border-subtle)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--hl-forest-900)] border border-[var(--hl-gold)] flex items-center justify-center text-[var(--hl-gold)]">
              <Emblem type="griphook" size={18} />
            </div>
            <div>
              <span className="font-serif text-sm font-bold text-[var(--hl-text-primary)]">
                Griphook&apos;s Orientation
              </span>
              <span className="block text-[11px] font-mono text-[var(--hl-gold)]">
                Step {currentStepIndex + 1} of {totalSteps}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-[var(--hl-text-muted)] hover:text-[var(--hl-text-primary)] p-1 rounded focus-hl text-xs font-mono"
            aria-label="Skip tour"
          >
            Skip Tour ✕
          </button>
        </div>

        {/* Content */}
        <div className="my-4 space-y-2">
          <h4 className="font-serif text-base font-bold text-[var(--hl-gold-pale)]">
            {step.title}
          </h4>
          <p className="text-sm text-[var(--hl-text-secondary)] leading-relaxed">
            {step.description}
          </p>
          <div className="text-[11px] font-mono text-[var(--hl-text-muted)] bg-[var(--hl-surface-2)] px-3 py-1.5 rounded border border-[var(--hl-border-subtle)]">
            Focus Target: #{step.targetId}
          </div>
        </div>

        {/* Navigation Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-[var(--hl-border-subtle)]">
          <span className="text-[11px] font-mono text-[var(--hl-text-muted)]">
            Use ← → keys or buttons
          </span>

          <div className="flex items-center gap-2">
            {currentStepIndex > 0 && (
              <Button variant="ghost" size="sm" onClick={onPrev}>
                Back
              </Button>
            )}

            {currentStepIndex < totalSteps - 1 ? (
              <Button variant="primary" size="sm" onClick={onNext}>
                Next Panel →
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={onClose}>
                Finish Tour ✓
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
