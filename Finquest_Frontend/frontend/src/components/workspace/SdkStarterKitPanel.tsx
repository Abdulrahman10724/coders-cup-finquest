'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

interface StarterFile {
  name: string;
  language: string;
  description: string;
  content: string;
}

const PLACEHOLDER_FILES: StarterFile[] = [
  {
    name: 'README.md',
    language: 'markdown',
    description: 'Overview of the prototype investigation starter bundle',
    content: `# Gringotts Investigation Starter Kit (PROTOTYPE PLACEHOLDER)

> NOTE: Official SDK and runtime environment have NOT been finalized yet.
> This starter kit is a visual prototype demonstration only.

## Overview
Participants receive local JSON/CSV archives of Gringotts subterranean records:
- \`transactions.json\` — Complete transaction ledger slips
- \`accounts.json\` — Subterranean vault records & official balances
- \`loans.json\` — Credit agreements and repayment claims

## Recommended Investigation Workflow:
1. Reconcile reported balances in \`accounts.json\` against historical transactions.
2. Flag duplicate transaction hashes and identical timestamps (\`TXN-8821\` / \`TXN-8822\`).
3. Scan for NULL / missing \`amountGalleons\` fields in settled transactions.
4. Format your identified Record IDs and evidence in the answer form.`
  },
  {
    name: 'example.py',
    language: 'python',
    description: 'Sample offline data-cleaning script in Python',
    content: `"""
Gringotts Ledger Reconciliation Example (PROTOTYPE SAMPLE)
Demonstrates finding duplicate charges and missing amounts in Python.
"""
import json

def audit_transactions(ledger_path: str):
    with open(ledger_path, "r") as f:
        transactions = json.load(f)

    # 1. Detect missing amounts
    missing_amounts = [
        t["id"] for t in transactions 
        if t.get("amountGalleons") is None and t.get("status") == "Settled"
    ]
    print(f"Missing amount records: {missing_amounts}")

    # 2. Detect duplicate reference hashes
    seen_hashes = {}
    duplicates = []
    for t in transactions:
        ref = t.get("referenceHash")
        if ref in seen_hashes:
            duplicates.append((seen_hashes[ref], t["id"]))
        else:
            seen_hashes[ref] = t["id"]
    print(f"Duplicate pairs identified: {duplicates}")

if __name__ == "__main__":
    print("Gringotts Data Analysis Prototype Script")
`
  },
  {
    name: 'schema.json',
    language: 'json',
    description: 'JSON Schema structure for ledger entries',
    content: `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "GringottsTransactionRecord",
  "type": "object",
  "properties": {
    "id": { "type": "string", "pattern": "^TXN-[0-9]{4}$" },
    "timestamp": { "type": "string", "format": "date-time" },
    "sourceVault": { "type": "string" },
    "counterparty": { "type": "string" },
    "amountGalleons": { "type": ["number", "null"] },
    "status": { "type": "string", "enum": ["Settled", "Pending", "Flagged", "Anomalous"] },
    "referenceHash": { "type": "string" }
  },
  "required": ["id", "timestamp", "sourceVault", "counterparty", "status", "referenceHash"]
}`
  }
];

export const SdkStarterKitPanel: React.FC = () => {
  const [selectedFileName, setSelectedFileName] = useState('README.md');
  const [copied, setCopied] = useState(false);

  const activeFile = PLACEHOLDER_FILES.find(f => f.name === selectedFileName) || PLACEHOLDER_FILES[0];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[12px] overflow-hidden flex flex-col h-full shadow-sm">
      {/* Top Header */}
      <div className="p-4 bg-[var(--hl-surface-2)] border-b border-[var(--hl-border-subtle)] flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-[var(--hl-gold)] uppercase tracking-wider">
              SDK Starter Kit
            </span>
            <Badge variant="warning" size="sm">PLACEHOLDER DEMO</Badge>
          </div>
          <p className="text-[11px] text-[var(--hl-text-muted)] mt-0.5">
            Final SDK & language bindings are pending backend contract finalization.
          </p>
        </div>

        <Button
          variant="gold-outline"
          size="sm"
          onClick={handleCopyCode}
          icon={<span>📋</span>}
        >
          {copied ? 'Copied Snippet!' : 'Copy Snippet'}
        </Button>
      </div>

      {/* File Tabs */}
      <div className="flex items-center gap-1 px-4 pt-2 border-b border-[var(--hl-border-subtle)] bg-[var(--hl-surface-2)]/60 text-xs font-mono">
        {PLACEHOLDER_FILES.map(file => (
          <button
            key={file.name}
            type="button"
            onClick={() => setSelectedFileName(file.name)}
            className={`px-3 py-1.5 rounded-t-[6px] border-t border-x transition-colors focus-hl ${
              selectedFileName === file.name
                ? 'bg-[var(--hl-void)] border-[var(--hl-border)] text-[var(--hl-gold)] font-bold'
                : 'border-transparent text-[var(--hl-text-muted)] hover:text-[var(--hl-text-primary)] hover:bg-[var(--hl-surface-3)]'
            }`}
          >
            {file.name}
          </button>
        ))}
      </div>

      {/* Active File Description */}
      <div className="px-4 py-2 bg-[var(--hl-surface-2)]/40 border-b border-[var(--hl-border-subtle)] text-xs text-[var(--hl-text-secondary)]">
        <span className="font-mono font-semibold text-[var(--hl-text-muted)] uppercase text-[10px] mr-2">Description:</span>
        {activeFile.description}
      </div>

      {/* Code Viewer */}
      <div className="flex-1 p-4 bg-[var(--hl-void)] overflow-auto font-mono text-xs text-[var(--hl-text-primary)] leading-relaxed select-text">
        <pre className="whitespace-pre-wrap">{activeFile.content}</pre>
      </div>
    </div>
  );
};
