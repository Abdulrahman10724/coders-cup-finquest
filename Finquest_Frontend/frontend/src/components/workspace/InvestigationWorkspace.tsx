'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { SdkStarterKitPanel } from './SdkStarterKitPanel';
import { FindingSubmission } from '@/lib/mock/gameState';

interface InvestigationWorkspaceProps {
  onSubmitFindings: (submission: FindingSubmission) => void;
  onNavigateToArchives: () => void;
}

export const InvestigationWorkspace: React.FC<InvestigationWorkspaceProps> = ({
  onSubmitFindings,
  onNavigateToArchives
}) => {
  // Offline Code Editor State
  const [editorCode, setEditorCode] = useState(
`# Gringotts Offline Data Scratchpad
# Type or paste your exploratory analysis code here.
# NOTE: This scratchpad is an offline editor. It does not execute code.

def verify_records(records):
    # Cross-referencing Ron's duplicate: TXN-8822
    # Cross-referencing Hagrid's null amount: TXN-5049
    # Cross-referencing Harry's missing 820 G: TXN-3012
    pass
`
  );

  // Structured Answer Form State
  const [recordIds, setRecordIds] = useState('TXN-8822, TXN-5049, TXN-3012');
  const [issueCategory, setIssueCategory] = useState<FindingSubmission['issueCategory']>('MULTIPLE');
  const [supportingEvidenceRef, setSupportingEvidenceRef] = useState('0xWWW-45G-ORD-9021, 0x820-PHANTOM-DEBIT-687');
  const [justification, setJustification] = useState(
    'Identified duplicate 45G charge for joke shop supplies on Vault 712, null amount voucher on Vault 550 for creature feed, and unverified 820G debit from Vault 687.'
  );
  const [confidenceRating, setConfidenceRating] = useState<FindingSubmission['confidenceRating']>('High');

  // Interactive Tools State
  const [showHintModal, setShowHintModal] = useState(false);
  const [hintCostConfirmed, setHintCostConfirmed] = useState(false);
  const [revealedHint, setRevealedHint] = useState<string | null>(null);

  const [cleaningCheckStatus, setCleaningCheckStatus] = useState<string | null>(null);
  const [isCleaning, setIsCleaning] = useState(false);

  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Quick fill helper for testing
  const handleQuickFill = () => {
    setRecordIds('TXN-8822, TXN-5049, TXN-3012');
    setIssueCategory('MULTIPLE');
    setSupportingEvidenceRef('0xWWW-45G-ORD-9021, 0x820-PHANTOM-DEBIT-687');
    setJustification('Reconciled customer disputes from Harry Potter, Ron Weasley, and Hagrid against subterranean ledger logs.');
    setConfidenceRating('High');
  };

  // Hint Logic
  const handleRequestHint = () => {
    setShowHintModal(true);
  };

  const handleConfirmHint = () => {
    setHintCostConfirmed(true);
    setShowHintModal(false);
    setRevealedHint(
      'Senior Auditor Clue (-5 pts): Ron Weasley was charged twice for 45 Galleons under transaction reference hash 0xWWW-45G-ORD-9021. Compare TXN-8821 and TXN-8822.'
    );
  };

  // Cleaning Check Logic
  const handleRunCleaningCheck = () => {
    setIsCleaning(true);
    setCleaningCheckStatus(null);
    setTimeout(() => {
      setIsCleaning(false);
      setCleaningCheckStatus(
        'Automated Scan: Found 1 exact duplicate transaction reference hash (0xWWW-45G-ORD-9021) and 1 transaction voucher with a NULL amount (TXN-5049).'
      );
    }, 600);
  };

  // Final Submission Handler
  const handleConfirmSubmission = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setShowSubmitConfirm(false);
      const parsedIds = recordIds
        .split(',')
        .map(id => id.trim())
        .filter(Boolean);

      onSubmitFindings({
        suspiciousRecordIds: parsedIds,
        issueCategory,
        supportingEvidenceRef,
        justification,
        confidenceRating
      });
    }, 700);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--hl-border)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--hl-gold)] tracking-wider uppercase font-semibold">
              Gringotts Analytical Terminal
            </span>
            <Badge variant="gold" size="sm">ROUND 1 AUDIT WORKSPACE</Badge>
          </div>
          <h2 className="font-serif text-2xl font-bold text-[var(--hl-text-primary)] mt-1">
            Investigation & Findings Workspace
          </h2>
          <p className="text-xs text-[var(--hl-text-muted)] mt-1">
            Test and formulate your findings using the starter kit, run simulated cleaning diagnostic checks, and submit verified evidence.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={onNavigateToArchives}>
            Browse Datasets
          </Button>
          <Button variant="ghost" size="sm" onClick={handleQuickFill} className="text-xs font-mono text-[var(--hl-gold)]">
            Quick Fill Demo Answers
          </Button>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Code Editor & SDK Starter Kit (6 cols) */}
        <div className="lg:col-span-6 space-y-6 flex flex-col">
          {/* SDK Starter Kit Panel */}
          <div className="h-[360px]">
            <SdkStarterKitPanel />
          </div>

          {/* Offline Scratchpad Editor */}
          <div className="bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] overflow-hidden flex flex-col shadow-sm">
            <div className="p-3 bg-[var(--hl-surface-2)] border-b border-[var(--hl-border-subtle)] flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-mono">
                <span className="w-2 h-2 rounded-full bg-[var(--hl-success)]" />
                <span className="font-semibold text-[var(--hl-text-secondary)]">offline_scratchpad.py</span>
                <span className="text-[10px] text-[var(--hl-text-muted)]">(Offline preview editor)</span>
              </div>
              <span className="text-[10px] font-mono text-[var(--hl-text-muted)]">
                Does not execute server-side
              </span>
            </div>

            <div className="p-3 bg-[var(--hl-void)]">
              <textarea
                value={editorCode}
                onChange={(e) => setEditorCode(e.target.value)}
                rows={7}
                className="w-full bg-transparent font-mono text-xs text-[var(--hl-text-primary)] resize-y focus:outline-none leading-relaxed"
                spellCheck={false}
              />
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Diagnostic Tools & Answer Submission Form (6 cols) */}
        <div className="lg:col-span-6 space-y-6">
          {/* Interactive Diagnostic Toolbar (Hint & Cleaning Check) */}
          <div className="p-4 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--hl-gold)] font-semibold">
                Investigation Assistance Tools
              </span>
              <span className="text-[11px] text-[var(--hl-text-muted)]">Simulated feedback</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="gold-outline"
                size="sm"
                onClick={handleRequestHint}
                icon={<span>💡</span>}
              >
                {revealedHint ? 'Hint Active (-5 pts)' : 'Request Auditor Hint (-5 pts)'}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleRunCleaningCheck}
                isLoading={isCleaning}
                icon={<span>🧹</span>}
              >
                Run Data Cleaning Check
              </Button>
            </div>

            {/* Revealed Hint Callout */}
            {revealedHint && (
              <div className="p-3 rounded-[8px] bg-[var(--hl-forest-900)] border border-[var(--hl-gold)]/40 text-xs text-[var(--hl-gold-pale)] leading-relaxed animate-in fade-in duration-150">
                {revealedHint}
              </div>
            )}

            {/* Cleaning Check Diagnostic Feedback */}
            {cleaningCheckStatus && (
              <div className="p-3 rounded-[8px] bg-[var(--hl-surface-2)] border border-[var(--hl-info)]/40 text-xs text-[var(--hl-info)] leading-relaxed animate-in fade-in duration-150">
                <span className="font-bold block mb-0.5 uppercase text-[10px]">Diagnostic Result:</span>
                {cleaningCheckStatus}
              </div>
            )}
          </div>

          {/* Structured Answer Form */}
          <div className="p-6 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] space-y-4 shadow-sm">
            <div className="pb-3 border-b border-[var(--hl-border-subtle)]">
              <div className="flex items-center justify-between">
                <h3 className="font-serif font-bold text-lg text-[var(--hl-text-primary)]">
                  Ground Truth Finding Submission
                </h3>
                <Badge variant="gold" size="sm">FORM REQUIRED</Badge>
              </div>
              <p className="text-xs text-[var(--hl-text-muted)] mt-1">
                Enter identified suspicious record IDs, issue categorization, and concise justification.
              </p>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); setShowSubmitConfirm(true); }} className="space-y-4 text-xs">
              {/* Field 1: Suspicious Record IDs */}
              <div>
                <label className="block font-mono font-semibold text-[var(--hl-text-secondary)] uppercase mb-1">
                  Suspicious Record IDs (comma separated)
                </label>
                <input
                  type="text"
                  value={recordIds}
                  onChange={(e) => setRecordIds(e.target.value)}
                  placeholder="e.g. TXN-8822, TXN-5049, TXN-3012"
                  className="w-full px-3 py-2 bg-[var(--hl-surface-2)] border border-[var(--hl-border-strong)] rounded-[6px] text-xs font-mono text-[var(--hl-text-primary)] focus-hl"
                  required
                />
                <span className="text-[10px] text-[var(--hl-text-muted)] mt-1 block">
                  Tip: Copy IDs directly from the Dataset Archives table.
                </span>
              </div>

              {/* Field 2: Issue Category */}
              <div>
                <label className="block font-mono font-semibold text-[var(--hl-text-secondary)] uppercase mb-1">
                  Primary Issue Category
                </label>
                <select
                  value={issueCategory}
                  onChange={(e) => setIssueCategory(e.target.value as any)}
                  className="w-full px-3 py-2 bg-[var(--hl-surface-2)] border border-[var(--hl-border-strong)] rounded-[6px] text-xs font-mono text-[var(--hl-text-primary)] focus-hl"
                >
                  <option value="MULTIPLE">Multiple Coordinated Anomalies (Recommended)</option>
                  <option value="DUPLICATE_RECORDS">Duplicate Transaction Records (Ron Weasley)</option>
                  <option value="MISSING_AMOUNT">Missing Amount Settlement (Rubeus Hagrid)</option>
                  <option value="UNLINKED_BALANCE_GAP">Unlinked Vault Balance Deficit (Harry Potter)</option>
                  <option value="SHADOW_TRANSFER">Clandestine Shadow Transfers (Morsmordre)</option>
                </select>
              </div>

              {/* Field 3: Supporting Evidence Reference */}
              <div>
                <label className="block font-mono font-semibold text-[var(--hl-text-secondary)] uppercase mb-1">
                  Supporting Evidence / Transaction Hashes
                </label>
                <input
                  type="text"
                  value={supportingEvidenceRef}
                  onChange={(e) => setSupportingEvidenceRef(e.target.value)}
                  placeholder="e.g. 0xWWW-45G-ORD-9021, 0xNULL-AMOUNT-MENAG-550"
                  className="w-full px-3 py-2 bg-[var(--hl-surface-2)] border border-[var(--hl-border-strong)] rounded-[6px] text-xs font-mono text-[var(--hl-text-primary)] focus-hl"
                />
              </div>

              {/* Field 4: Confidence Rating */}
              <div>
                <label className="block font-mono font-semibold text-[var(--hl-text-secondary)] uppercase mb-1">
                  Confidence Assessment
                </label>
                <div className="flex gap-4">
                  {(['High', 'Medium', 'Speculative'] as const).map(rating => (
                    <label key={rating} className="flex items-center gap-1.5 cursor-pointer text-xs">
                      <input
                        type="radio"
                        name="confidence"
                        value={rating}
                        checked={confidenceRating === rating}
                        onChange={() => setConfidenceRating(rating)}
                        className="accent-[var(--hl-gold)]"
                      />
                      <span>{rating} Confidence</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Field 5: Justification */}
              <div>
                <label className="block font-mono font-semibold text-[var(--hl-text-secondary)] uppercase mb-1">
                  Auditor Justification & Evidence Summary
                </label>
                <textarea
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  rows={3}
                  placeholder="Explain why these records violate Gringotts double-entry ledger rules..."
                  className="w-full px-3 py-2 bg-[var(--hl-surface-2)] border border-[var(--hl-border-strong)] rounded-[6px] text-xs font-sans text-[var(--hl-text-primary)] focus-hl leading-relaxed"
                  required
                />
              </div>

              {/* Submit CTA */}
              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                >
                  Review and Submit Round 1 Findings →
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Hint Confirmation Modal */}
      <Modal
        isOpen={showHintModal}
        onClose={() => setShowHintModal(false)}
        title="Confirm Auditor Hint Request"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs text-[var(--hl-text-secondary)]">
          <p>
            Requesting an official investigation hint will incur a simulated <strong className="text-[var(--hl-warning)]">-5 point audit cost penalty</strong> from your final score.
          </p>
          <div className="p-3 bg-[var(--hl-surface-2)] rounded border border-[var(--hl-border-subtle)] text-[11px] text-[var(--hl-text-muted)]">
            Hint Topic: Transaction reference correlation for Ron Weasley&apos;s duplicate charge dispute.
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setShowHintModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleConfirmHint}>
              Deduct 5 Pts & Reveal Hint
            </Button>
          </div>
        </div>
      </Modal>

      {/* Submission Confirmation Modal */}
      <Modal
        isOpen={showSubmitConfirm}
        onClose={() => setShowSubmitConfirm(false)}
        title="Submit Round 1 Findings for Evaluation?"
        maxWidth="md"
      >
        <div className="space-y-4 text-xs text-[var(--hl-text-secondary)]">
          <p>
            You are about to submit your verified evidence to the Gringotts High Keeper before the Ninth Bell finalizes all ledger entries.
          </p>

          <div className="p-4 bg-[var(--hl-surface-2)] rounded-[8px] border border-[var(--hl-border-subtle)] space-y-2 font-mono text-[11px]">
            <div className="flex justify-between">
              <span className="text-[var(--hl-text-muted)]">Record IDs:</span>
              <span className="font-bold text-[var(--hl-gold)]">{recordIds}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--hl-text-muted)]">Category:</span>
              <span>{issueCategory}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--hl-text-muted)]">Confidence:</span>
              <span>{confidenceRating}</span>
            </div>
          </div>

          <div className="p-3 bg-[var(--hl-surface-2)] rounded-[7px] text-[11px] text-[var(--hl-text-muted)]">
            Note: In the final competition, submissions are evaluated deterministically by the Python/FastAPI backend. This prototype will simulate an immediate evaluation and score calculation.
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setShowSubmitConfirm(false)}>
              Keep Editing
            </Button>
            <Button
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              onClick={handleConfirmSubmission}
            >
              {isSubmitting ? 'Evaluating Findings…' : 'Confirm Official Submission'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
