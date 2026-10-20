'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

interface RecordDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  record: any | null;
  datasetType: 'accounts' | 'transactions' | 'loans';
}

export const RecordDetailDrawer: React.FC<RecordDetailDrawerProps> = ({
  isOpen,
  onClose,
  record,
  datasetType
}) => {
  if (!isOpen || !record) return null;

  const copyId = () => {
    if (record.id) {
      navigator.clipboard.writeText(record.id);
      alert(`Copied ${record.id} to clipboard!`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in Drawer */}
      <div 
        className="relative w-full max-w-md bg-[var(--hl-surface-1)] border-l border-[var(--hl-border)] shadow-2xl z-10 flex flex-col h-full animate-in slide-in-from-right duration-200"
        role="dialog"
        aria-label="Record inspection drawer"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--hl-border-subtle)] bg-[var(--hl-surface-2)]">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--hl-gold)]">
              Record Inspection // {datasetType.toUpperCase()}
            </span>
            <h3 className="font-mono text-lg font-bold text-[var(--hl-text-primary)] flex items-center gap-2 mt-0.5">
              <span>{record.id || 'RECORD'}</span>
              {record.isAnomalyCandidate && (
                <Badge variant="danger" size="sm">ANOMALY CANDIDATE</Badge>
              )}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-[6px] text-[var(--hl-text-muted)] hover:text-[var(--hl-text-primary)] hover:bg-[var(--hl-hover-overlay)] focus-hl"
            aria-label="Close drawer"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Drawer Body: Fields */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="p-3 bg-[var(--hl-surface-2)] rounded-[8px] border border-[var(--hl-border-subtle)] flex items-center justify-between">
            <span className="text-xs text-[var(--hl-text-secondary)]">Copy ID for answer form:</span>
            <Button variant="gold-outline" size="sm" onClick={copyId}>
              Copy Record ID
            </Button>
          </div>

          {/* Anomaly Callout if flagged */}
          {record.notes && (
            <div className={`p-4 rounded-[8px] border text-xs leading-relaxed ${
              record.isAnomalyCandidate
                ? 'bg-[var(--hl-danger-bg)] border-[var(--hl-danger)]/50 text-[var(--hl-danger)]'
                : 'bg-[var(--hl-surface-2)] border-[var(--hl-border)] text-[var(--hl-text-secondary)]'
            }`}>
              <span className="font-bold block mb-1 uppercase font-mono">
                {record.isAnomalyCandidate ? '⚠️ Audit Flag Reason:' : 'Audit Slip Log:'}
              </span>
              <p>{record.notes}</p>
            </div>
          )}

          {/* Key Value Pairs */}
          <div className="space-y-2.5 pt-2">
            {Object.entries(record).map(([key, val]) => {
              if (key === 'notes' || key === 'isAnomalyCandidate' || key === 'anomalyType') return null;
              return (
                <div key={key} className="flex items-start justify-between py-2 border-b border-[var(--hl-border-subtle)] text-xs">
                  <span className="font-mono text-[var(--hl-text-muted)] uppercase tracking-wider">
                    {key}:
                  </span>
                  <span className="font-mono font-medium text-[var(--hl-text-primary)] text-right max-w-[220px] break-words">
                    {val === null || val === undefined ? (
                      <span className="text-[var(--hl-danger)] font-bold">[NULL / MISSING]</span>
                    ) : (
                      String(val)
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-[var(--hl-border-subtle)] bg-[var(--hl-surface-2)] flex items-center justify-between">
          <span className="text-[11px] font-mono text-[var(--hl-text-muted)]">
            [PROTOTYPE SYNTHETIC DATA]
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close Inspector
          </Button>
        </div>
      </div>
    </div>
  );
};
