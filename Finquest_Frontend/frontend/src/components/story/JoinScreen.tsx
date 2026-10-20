'use client';

import React, { useState } from 'react';
import { Emblem } from '@/components/ui/Emblem';
import { Button } from '@/components/ui/Button';

interface JoinScreenProps {
  initialCode?: string;
  onJoinSuccess: (teamCode: string, teamName: string) => void;
}

const SAMPLE_TEAMS: { code: string; name: string }[] = [
  { code: 'AUROR-709', name: 'Order of the Phoenix Audit Unit' },
  { code: 'RAVENCLAW-42', name: 'Arithmancy Investigation Guild' },
  { code: 'MINISTRY-11', name: 'Department of Magical Economy' },
];

export const JoinScreen: React.FC<JoinScreenProps> = ({
  initialCode = 'AUROR-709',
  onJoinSuccess
}) => {
  const [code, setCode] = useState(initialCode);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();

    if (!cleanCode) {
      setError('Please enter your assigned team credentials code.');
      return;
    }

    if (cleanCode.length < 4) {
      setError('Invalid team code format. Expected format: [ALPHA]-[NUMBER] (e.g. AUROR-709)');
      return;
    }

    setError(null);
    setIsLoading(true);

    // Simulate friendly connection handshake with local event server
    setTimeout(() => {
      setIsLoading(false);
      const match = SAMPLE_TEAMS.find(t => t.code === cleanCode);
      const teamName = match ? match.name : `Investigative Taskforce (${cleanCode})`;
      onJoinSuccess(cleanCode, teamName);
    }, 700);
  };

  const handleSelectSample = (sample: { code: string; name: string }) => {
    setCode(sample.code);
    setError(null);
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[14px] shadow-2xl p-8 relative overflow-hidden">
        {/* Subtle decorative top bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[var(--hl-forest-900)] via-[var(--hl-gold)] to-[var(--hl-forest-900)]" />

        {/* Emblem & Seal */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-full bg-[var(--hl-forest-950)] border-2 border-[var(--hl-gold-deep)] flex items-center justify-center text-[var(--hl-gold)] mb-4 shadow-lg">
            <Emblem type="gringotts" size={36} />
          </div>
          <span className="text-xs font-mono tracking-widest text-[var(--hl-gold)] uppercase font-semibold">
            Gringotts Wizarding Bank
          </span>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-[var(--hl-text-primary)] mt-1">
            The Hollow Ledger
          </h1>
          <p className="text-xs text-[var(--hl-text-muted)] mt-1.5 max-w-xs">
            Sub-Level 7 Vault Zero Audit Protocol. Enter your team credentials to access the active session.
          </p>
        </div>

        {/* Entry Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label 
              htmlFor="team-code-input"
              className="block text-xs font-semibold text-[var(--hl-text-secondary)] mb-1.5 uppercase tracking-wide"
            >
              Team Investigation Code
            </label>
            <div className="relative">
              <input
                id="team-code-input"
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. AUROR-709"
                className="w-full px-3.5 py-2.5 bg-[var(--hl-surface-2)] border border-[var(--hl-border-strong)] rounded-[7px] text-[var(--hl-text-primary)] font-mono text-sm placeholder-[var(--hl-text-muted)]/50 focus-hl transition-colors"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            {error && (
              <p className="text-xs text-[var(--hl-danger)] mt-1.5 flex items-center gap-1.5">
                <span>⚠️</span>
                <span>{error}</span>
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            isLoading={isLoading}
          >
            {isLoading ? 'Verifying Credentials…' : 'Enter Investigation'}
          </Button>
        </form>

        {/* Quick Sample Selector for testers */}
        <div className="mt-6 pt-5 border-t border-[var(--hl-border-subtle)]">
          <span className="block text-[11px] font-mono text-[var(--hl-text-muted)] mb-2 uppercase">
            Prototype Demo Credentials (Click to test):
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_TEAMS.map((sample) => (
              <button
                key={sample.code}
                type="button"
                onClick={() => handleSelectSample(sample)}
                className={`px-2.5 py-1 text-xs font-mono rounded-[6px] border transition-colors focus-hl ${
                  code === sample.code
                    ? 'bg-[var(--hl-forest-900)] text-[var(--hl-gold)] border-[var(--hl-gold)]'
                    : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] border-[var(--hl-border)] hover:bg-[var(--hl-surface-3)]'
                }`}
              >
                {sample.code}
              </button>
            ))}
          </div>
        </div>

        {/* Local Network Health Status */}
        <div className="mt-5 flex items-center justify-between text-[11px] text-[var(--hl-text-muted)] border-t border-[var(--hl-border-subtle)] pt-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--hl-success)]" />
            <span>Local Event Network</span>
          </span>
          <span className="font-mono">LAN Mode: Active</span>
        </div>
      </div>
    </div>
  );
};
