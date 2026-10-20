'use client';

import React, { useState } from 'react';
import { Parchment } from '@/components/ui/Parchment';
import { Emblem } from '@/components/ui/Emblem';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { CUSTOMER_COMPLAINTS, HERMIONE_INVESTIGATION_GUIDE } from '@/lib/mock/dialogue';

interface CustomerComplaintsViewProps {
  onContinueToArchives?: () => void;
}

export const CustomerComplaintsView: React.FC<CustomerComplaintsViewProps> = ({
  onContinueToArchives
}) => {
  const [selectedId, setSelectedId] = useState<string>('complaint-harry');

  const activeComplaint = CUSTOMER_COMPLAINTS.find(c => c.id === selectedId) || CUSTOMER_COMPLAINTS[0];

  const getHermioneTip = (id: string) => {
    if (id === 'complaint-harry') return HERMIONE_INVESTIGATION_GUIDE.complaintTips.harry;
    if (id === 'complaint-ron') return HERMIONE_INVESTIGATION_GUIDE.complaintTips.ron;
    if (id === 'complaint-hagrid') return HERMIONE_INVESTIGATION_GUIDE.complaintTips.hagrid;
    return HERMIONE_INVESTIGATION_GUIDE.generalAdvice;
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--hl-border)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--hl-gold)] tracking-wider uppercase font-semibold">
              Evidence Dossier // Inquiries
            </span>
            <Badge variant="warning" size="sm">3 PENDING DISPUTES</Badge>
          </div>
          <h2 className="font-serif text-2xl font-bold text-[var(--hl-text-primary)] mt-1">
            Customer Complaint Letters
          </h2>
          <p className="text-xs text-[var(--hl-text-muted)] mt-1">
            Original parchment slips delivered to the High Keeper&apos;s desk. Compare reported customer discrepancies with the raw archives.
          </p>
        </div>

        {onContinueToArchives && (
          <Button
            variant="primary"
            onClick={onContinueToArchives}
            icon={
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            }
          >
            Inspect Dataset Archives →
          </Button>
        )}
      </div>

      {/* Main Grid: Left Selector tabs, Center Parchment, Right Hermione Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Complaint Tabs (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <span className="text-xs font-mono text-[var(--hl-text-muted)] uppercase tracking-wider block">
            Select Dossier:
          </span>

          {CUSTOMER_COMPLAINTS.map((complaint) => {
            const isSelected = complaint.id === selectedId;
            return (
              <button
                key={complaint.id}
                type="button"
                onClick={() => setSelectedId(complaint.id)}
                className={`w-full text-left p-4 rounded-[10px] border transition-all focus-hl ${
                  isSelected
                    ? 'bg-[var(--hl-forest-900)] border-[var(--hl-gold)] shadow-md translate-x-1'
                    : 'bg-[var(--hl-surface-1)] border-[var(--hl-border)] hover:bg-[var(--hl-surface-2)]'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">
                    {complaint.customer}
                  </span>
                  <span className="font-mono text-xs text-[var(--hl-gold)]">
                    {complaint.vault}
                  </span>
                </div>
                <div className="text-xs font-medium text-[var(--hl-text-secondary)] line-clamp-1 mb-2">
                  {complaint.subject}
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--hl-text-muted)]">
                  <span>Date: {complaint.date}</span>
                  <span className={isSelected ? 'text-[var(--hl-gold-pale)] font-semibold' : ''}>
                    {isSelected ? 'Viewing ➔' : 'Inspect'}
                  </span>
                </div>
              </button>
            );
          })}

          {/* Hermione Research Note Box */}
          <div className="p-4 rounded-[10px] bg-[var(--hl-surface-1)] border border-[var(--hl-border)] space-y-3 mt-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[var(--hl-forest-950)] border border-[var(--hl-gold-deep)] flex items-center justify-center text-[var(--hl-gold)]">
                <Emblem type="hermione" size={18} />
              </div>
              <div>
                <span className="font-serif font-bold text-xs text-[var(--hl-text-primary)]">
                  {HERMIONE_INVESTIGATION_GUIDE.speaker}
                </span>
                <span className="block text-[10px] font-mono text-[var(--hl-gold)]">
                  {HERMIONE_INVESTIGATION_GUIDE.title}
                </span>
              </div>
            </div>
            <p className="text-xs text-[var(--hl-text-secondary)] italic leading-relaxed border-l-2 border-[var(--hl-gold)]/40 pl-2.5">
              &ldquo;{getHermioneTip(selectedId)}&rdquo;
            </p>
          </div>
        </div>

        {/* Center/Right Column: Parchment Letter Display (8 cols) */}
        <div className="lg:col-span-8">
          <Parchment
            title={activeComplaint.subject}
            subtitle={`Customer: ${activeComplaint.customer} (${activeComplaint.vault})`}
            date={activeComplaint.date}
            sealColor={selectedId === 'complaint-harry' ? 'red' : selectedId === 'complaint-ron' ? 'gold' : 'black'}
          >
            {activeComplaint.letterText}

            {/* Hint Box at bottom of letter */}
            <div className="mt-8 pt-4 border-t border-[var(--hl-ink)]/20 text-xs font-sans text-[var(--hl-ink-secondary)]">
              <span className="font-bold uppercase tracking-wider text-[var(--hl-ink)] block mb-1">
                Auditor Assessment Lead:
              </span>
              <p className="italic">{activeComplaint.hint}</p>
            </div>
          </Parchment>
        </div>
      </div>
    </div>
  );
};
