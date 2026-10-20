'use client';

import React from 'react';
import { Emblem } from '@/components/ui/Emblem';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

interface DashboardViewProps {
  onNavigateToComplaints: () => void;
  onNavigateToArchives: () => void;
  onNavigateToWorkspace: () => void;
  onTriggerTour: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateToComplaints,
  onNavigateToArchives,
  onNavigateToWorkspace,
  onTriggerTour
}) => {
  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Prototype Data Warning Banner */}
      <div className="p-3 bg-[var(--hl-surface-2)] border border-[var(--hl-border)] rounded-[8px] flex items-center justify-between text-xs text-[var(--hl-text-secondary)]">
        <div className="flex items-center gap-2">
          <span className="text-[var(--hl-gold)] font-mono font-bold">[PROTOTYPE DEMO]</span>
          <span>Sample numbers and metrics are displayed for UI testing. Official competition metrics and rules are set by the backend engine.</span>
        </div>
        <Button variant="ghost" size="sm" onClick={onTriggerTour} className="text-[var(--hl-gold)] shrink-0">
          Replay Tour
        </Button>
      </div>

      {/* Top Hero: Current Mission & Quick Navigation */}
      <div className="p-6 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-md">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <Badge variant="gold" size="sm">ACTIVE PHASE</Badge>
            <span className="font-mono text-xs text-[var(--hl-text-muted)]">
              ROUND 1: THE LEDGER OF PERFECT BORROWERS
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--hl-text-primary)]">
            Sub-Level 7 Audit Console
          </h1>
          <p className="text-sm text-[var(--hl-text-secondary)] leading-relaxed">
            Reconcile customer complaint discrepancies, inspect the 200+ synthetic ledger records, and detect phantom loans or siphons before the Ninth Bell strikes at midnight.
          </p>
        </div>

        <div id="tour-actions" className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
          <Button variant="secondary" onClick={onNavigateToComplaints}>
            Customer Complaints (3)
          </Button>
          <Button variant="secondary" onClick={onNavigateToArchives}>
            Dataset Archives
          </Button>
          <Button variant="primary" onClick={onNavigateToWorkspace}>
            Enter Workspace →
          </Button>
        </div>
      </div>

      {/* Main Grid: Ledger Metrics & Health */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Ledger Health */}
        <div 
          id="tour-health-metrics"
          className="p-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] space-y-2 relative"
        >
          <div className="flex items-center justify-between text-xs text-[var(--hl-text-muted)]">
            <span className="font-mono uppercase tracking-wider">Ledger Health</span>
            <Badge variant="warning" size="sm">Degraded</Badge>
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--hl-warning)] tabular-nums">
            87.4%
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)]">
            Sample reconciliation integrity score across all 3 subterranean vaults.
          </p>
          <div className="w-full bg-[var(--hl-surface-3)] h-1.5 rounded-full overflow-hidden mt-2">
            <div className="bg-[var(--hl-warning)] h-full w-[87.4%]" />
          </div>
        </div>

        {/* Metric 2: Balance Gap */}
        <div 
          id="tour-balance-gap"
          className="p-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--hl-text-muted)]">
            <span className="font-mono uppercase tracking-wider">Balance Gap</span>
            <Badge variant="danger" size="sm">Critical Deficit</Badge>
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--hl-danger)] tabular-nums">
            -1,280 G
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)]">
            Discrepancy between ledger claims and physical vault coin counts.
          </p>
          <div className="text-[11px] font-mono text-[var(--hl-text-muted)] pt-1">
            Harry: -820 G | Ron: -45 G | Other: -415 G
          </div>
        </div>

        {/* Metric 3: Anomaly Candidates */}
        <div className="p-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--hl-text-muted)]">
            <span className="font-mono uppercase tracking-wider">Data Anomalies</span>
            <Badge variant="info" size="sm">Under Audit</Badge>
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--hl-info)] tabular-nums">
            7 Flagged
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)]">
            1 duplicate charge, 1 null-value voucher, 5 unverified credit proofs.
          </p>
          <div className="text-[11px] font-mono text-[var(--hl-text-muted)] pt-1">
            Includes TXN-8822 & TXN-5049
          </div>
        </div>

        {/* Metric 4: Investigation Progress */}
        <div className="p-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--hl-text-muted)]">
            <span className="font-mono uppercase tracking-wider">Investigation</span>
            <Badge variant="neutral" size="sm">Phase 1 / 3</Badge>
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--hl-gold)] tabular-nums">
            33% Complete
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)]">
            Evidence collection underway. Findings pending final submission.
          </p>
          <div className="w-full bg-[var(--hl-surface-3)] h-1.5 rounded-full overflow-hidden mt-2">
            <div className="bg-[var(--hl-gold)] h-full w-[33%]" />
          </div>
        </div>
      </div>

      {/* Two Column Section: Complaints Card + Locked Counterparties Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Customer Complaints Dossier (7 cols) */}
        <div 
          id="tour-complaints"
          className="lg:col-span-7 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[var(--hl-border-subtle)]">
            <div>
              <h3 className="font-serif font-bold text-lg text-[var(--hl-text-primary)]">
                Active Customer Disputes
              </h3>
              <p className="text-xs text-[var(--hl-text-muted)]">
                Three verified customers have submitted formal parchment appeals.
              </p>
            </div>
            <Button variant="gold-outline" size="sm" onClick={onNavigateToComplaints}>
              Inspect All Letters
            </Button>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-[8px] bg-[var(--hl-surface-2)] border border-[var(--hl-border)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#8A2424]/30 border border-[#8A2424] flex items-center justify-center text-xs font-bold text-[#F7E7CE]">
                  HP
                </span>
                <div>
                  <div className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">Harry Potter (Vault 687)</div>
                  <div className="text-xs text-[var(--hl-danger)]">820 Galleons missing from vault balance</div>
                </div>
              </div>
              <Badge variant="danger" size="sm">Balance Gap</Badge>
            </div>

            <div className="p-3.5 rounded-[8px] bg-[var(--hl-surface-2)] border border-[var(--hl-border)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#C8A45D]/30 border border-[#C8A45D] flex items-center justify-center text-xs font-bold text-[var(--hl-gold)]">
                  RW
                </span>
                <div>
                  <div className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">Ron Weasley (Vault 712)</div>
                  <div className="text-xs text-[var(--hl-warning)]">Charged twice for joke shop supplies (45 G)</div>
                </div>
              </div>
              <Badge variant="warning" size="sm">Duplicate Record</Badge>
            </div>

            <div className="p-3.5 rounded-[8px] bg-[var(--hl-surface-2)] border border-[var(--hl-border)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#1C1F1D] border border-[var(--hl-border-strong)] flex items-center justify-center text-xs font-bold text-[var(--hl-text-muted)]">
                  RH
                </span>
                <div>
                  <div className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">Rubeus Hagrid (Vault 550)</div>
                  <div className="text-xs text-[var(--hl-info)]">Creature feed voucher settled with empty amount</div>
                </div>
              </div>
              <Badge variant="info" size="sm">Missing Field</Badge>
            </div>
          </div>
        </div>

        {/* Right: Locked Counterparties Panel (5 cols) */}
        <div 
          id="tour-counterparties"
          className="lg:col-span-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] p-6 space-y-4 relative overflow-hidden"
        >
          {/* Locked Badge Overlay */}
          <div className="flex items-center justify-between pb-3 border-b border-[var(--hl-border-subtle)]">
            <div className="flex items-center gap-2">
              <span className="text-sm">🔒</span>
              <h3 className="font-serif font-bold text-base text-[var(--hl-text-primary)]">
                Unknown Counterparties
              </h3>
            </div>
            <Badge variant="neutral" size="sm">LOCKED UNTIL RESULTS</Badge>
          </div>

          <div className="p-4 rounded-[8px] bg-[var(--hl-surface-2)] border border-[var(--hl-border-subtle)] text-xs text-[var(--hl-text-secondary)] space-y-3">
            <p className="leading-relaxed">
              Detection spells have flagged mysterious routing destinations across Knockturn Alley and shell holdings.
            </p>
            <div className="p-3 bg-[var(--hl-void)] rounded-[6px] border border-[var(--hl-border)] space-y-1.5 font-mono text-[11px]">
              <div className="flex justify-between text-[var(--hl-text-muted)]">
                <span>Suspected Entity:</span>
                <span className="text-[var(--hl-gold)] blur-xs select-none">Morsmordre Holdings</span>
              </div>
              <div className="flex justify-between text-[var(--hl-text-muted)]">
                <span>Associated Flow:</span>
                <span className="text-[var(--hl-danger)] blur-xs select-none">5,820 Galleons</span>
              </div>
              <div className="flex justify-between text-[var(--hl-text-muted)]">
                <span>Terminal Destination:</span>
                <span className="text-[var(--hl-warning)] blur-xs select-none">Vault Zero</span>
              </div>
            </div>
            <p className="text-[11px] text-[var(--hl-text-muted)] italic">
              Requirement: Submit verified evidence linking the duplicate and missing records in the Investigation Workspace to unlock this intelligence dossier.
            </p>
          </div>

          <Button 
            variant="secondary" 
            size="sm" 
            className="w-full"
            onClick={onNavigateToWorkspace}
          >
            Go to Investigation Workspace
          </Button>
        </div>
      </div>
    </div>
  );
};
