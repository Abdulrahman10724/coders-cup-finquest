'use client';

import React, { useState } from 'react';
import { Emblem } from '@/components/ui/Emblem';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';

interface TopBarProps {
  teamCode: string;
  teamName: string;
  onResetDemo: () => void;
  onStartTour: () => void;
  isTourActive?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  teamCode,
  teamName,
  onResetDemo,
  onStartTour,
  isTourActive
}) => {
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  return (
    <header className="h-16 bg-[var(--hl-surface-1)] border-b border-[var(--hl-border)] px-4 sm:px-6 flex items-center justify-between z-30 select-none">
      {/* Brand & Emblem */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-[7px] bg-[var(--hl-forest-900)] border border-[var(--hl-gold-deep)]/40 flex items-center justify-center text-[var(--hl-gold)]">
          <Emblem type="gringotts" size={22} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-serif text-sm tracking-wider font-bold text-[var(--hl-text-primary)]">
              GRINGOTTS WIZARDING BANK
            </span>
            <Badge variant="gold" size="sm">ROUND 1</Badge>
          </div>
          <p className="text-[11px] text-[var(--hl-text-muted)] tracking-wide font-mono">
            VAULT ZERO PROTOCOL // THE HOLLOW LEDGER
          </p>
        </div>
      </div>

      {/* Center status: Team & Ninth Bell */}
      <div className="hidden lg:flex items-center gap-6">
        {/* Team details */}
        <div className="flex items-center gap-2 px-3 py-1 bg-[var(--hl-surface-2)] rounded-[7px] border border-[var(--hl-border-subtle)]">
          <span className="text-[11px] text-[var(--hl-text-muted)] uppercase tracking-wider">Unit:</span>
          <span className="font-mono text-xs font-semibold text-[var(--hl-gold)]">{teamCode}</span>
          <span className="text-[11px] text-[var(--hl-text-secondary)]">({teamName})</span>
        </div>

        {/* Ninth Bell Toll Indicator */}
        <div 
          id="tour-ninth-bell" 
          className="flex items-center gap-2 px-3 py-1 bg-[var(--hl-forest-950)] rounded-[7px] border border-[var(--hl-warning)]/40 text-xs"
          title="The Ninth Bell strikes at midnight, making corrupted ledger entries irreversible."
        >
          <Emblem type="ninth-bell" size={16} className="text-[var(--hl-warning)]" />
          <span className="text-[var(--hl-text-muted)] text-[11px]">Ninth Bell:</span>
          <span className="font-mono font-bold text-[var(--hl-warning)]">Bell Toll 2 / 9</span>
          <span className="text-[10px] text-[var(--hl-warning)]/70 font-mono">(48m remaining)</span>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowHelpModal(true)}
          icon={
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" />
            </svg>
          }
        >
          Rules
        </Button>

        <Button
          variant="gold-outline"
          size="sm"
          onClick={onStartTour}
          disabled={isTourActive}
          icon={<Emblem type="griphook" size={14} />}
        >
          {isTourActive ? 'Tour Active' : 'Griphook Tour'}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowResetConfirm(true)}
          className="text-[var(--hl-text-muted)] hover:text-[var(--hl-danger)]"
          title="Reset prototype state back to initial Join screen"
        >
          Reset Demo
        </Button>
      </div>

      {/* Reset Confirmation Modal */}
      <Modal
        isOpen={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        title="Reset Prototype State?"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--hl-text-secondary)]">
            This will wipe your simulated local progress, clear your findings submission, and return to the Gringotts Join screen.
          </p>
          <div className="p-3 bg-[var(--hl-surface-2)] rounded-[7px] border border-[var(--hl-border-subtle)] text-xs text-[var(--hl-text-muted)]">
            Tip: You can also use the top journey stepper to jump directly between screens without resetting your data.
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowResetConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setShowResetConfirm(false);
                onResetDemo();
              }}
            >
              Confirm Reset
            </Button>
          </div>
        </div>
      </Modal>

      {/* Rules / Help Modal */}
      <Modal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        title="Gringotts Investigation Guidelines — Round 1"
        maxWidth="md"
      >
        <div className="space-y-4 text-sm text-[var(--hl-text-secondary)]">
          <div>
            <h4 className="font-serif font-bold text-[var(--hl-gold)] text-base mb-1">
              Mission: The Ledger of Perfect Borrowers
            </h4>
            <p>
              Reconcile customer complaints, detect fraudulent or anomalous records across our account and transaction archives, and submit verified ground evidence.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-3 bg-[var(--hl-surface-2)] rounded-[7px] border border-[var(--hl-border)]">
              <span className="font-bold text-[var(--hl-text-primary)] block mb-1">1. Customer Complaints</span>
              <span className="text-xs">Examine letters from Harry Potter (balance discrepancy), Ron Weasley (duplicate charge), and Hagrid (missing amount).</span>
            </div>
            <div className="p-3 bg-[var(--hl-surface-2)] rounded-[7px] border border-[var(--hl-border)]">
              <span className="font-bold text-[var(--hl-text-primary)] block mb-1">2. Dataset Archives</span>
              <span className="text-xs">Filter, sort, and inspect 200+ synthetic ledger records to locate matching anomaly transaction IDs.</span>
            </div>
            <div className="p-3 bg-[var(--hl-surface-2)] rounded-[7px] border border-[var(--hl-border)]">
              <span className="font-bold text-[var(--hl-text-primary)] block mb-1">3. Workspace & SDK</span>
              <span className="text-xs">Explore placeholder starter kit files, run cleaning checks, and format your structured finding submission.</span>
            </div>
            <div className="p-3 bg-[var(--hl-surface-2)] rounded-[7px] border border-[var(--hl-border)]">
              <span className="font-bold text-[var(--hl-text-primary)] block mb-1">4. The Ninth Bell</span>
              <span className="text-xs">Complete your audit before midnight to unmask Morsmordre Holdings and receive Dumbledore & Snape's communiqués.</span>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button variant="primary" onClick={() => setShowHelpModal(false)}>
              Understood
            </Button>
          </div>
        </div>
      </Modal>
    </header>
  );
};
