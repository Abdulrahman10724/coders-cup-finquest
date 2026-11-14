"use client";

import React, { useState, useMemo } from "react";
import { Copy, Check, Search, X, Code2, BookOpen, Sparkles, ArrowRight } from "lucide-react";

export interface CheatSheetSnippet {
  id: string;
  category: "setup" | "q1" | "q2" | "q3" | "q4" | "q5" | "q6" | "q7" | "stage8" | "toolkit";
  categoryLabel: string;
  questionNumber?: number;
  title: string;
  description: string;
  code: string;
  hint?: string;
}

const CHEAT_SHEET_SNIPPETS: CheatSheetSnippet[] = [
  // Setup & Loading
  {
    id: "setup-load",
    category: "setup",
    categoryLabel: "Setup & Loading",
    title: "Importing Libraries & Loading Master Ledger",
    description: "Load the mounted Gringotts transaction ledger and inspect its basic structure, row count, and column names.",
    code: `import pandas as pd
import numpy as np

# Load master transaction ledger
df = pd.read_csv('gringotts_ledger_r1.csv')

print(f"Total transactions loaded: {len(df):,}")
print("Columns:", list(df.columns))
print(df.head(3))`,
    hint: "The master CSV is always accessible directly as 'gringotts_ledger_r1.csv' in the workbench.",
  },
  {
    id: "setup-inspect",
    category: "setup",
    categoryLabel: "Setup & Loading",
    title: "Data Types & Null Value Inspection",
    description: "Check the data types of all ledger columns and quickly identify which columns contain corrupt or missing entries.",
    code: `# Inspect non-null counts and memory consumption
df.info()

# Summary statistics for numeric ledger balances
print(df.describe())`,
  },

  // Question 1: Duplicates
  {
    id: "q1-duplicates-count",
    category: "q1",
    questionNumber: 1,
    categoryLabel: "Question 1",
    title: "Auditing & Counting Duplicate Transactions (Q1)",
    description: "Inspect the raw ledger for identical duplicate tx_code entries that represent redundant transaction logging.",
    code: `# 1. Count duplicate rows sharing identical tx_code
duplicate_count = df.duplicated(subset=['tx_code']).sum()
print(f"Duplicate tx_code entries to remove: {duplicate_count}")

# 2. View samples of duplicated transactions
print(df[df.duplicated(subset=['tx_code'], keep=False)].head(6))`,
    hint: "Official verified answer for Q1: 45",
  },
  {
    id: "q1-duplicates-drop",
    category: "q1",
    questionNumber: 1,
    categoryLabel: "Question 1",
    title: "Dropping Duplicate Transactions",
    description: "Remove duplicate tx_code rows, preserving the first chronological occurrence in the ledger.",
    code: `# Remove duplicates while retaining the primary record
df = df.drop_duplicates(subset=['tx_code'], keep='first')
print(f"Remaining rows after dropping duplicates: {len(df):,}")`,
  },

  // Question 2: Missing Amounts
  {
    id: "q2-clean-currency",
    category: "q2",
    questionNumber: 2,
    categoryLabel: "Question 2",
    title: "Sanitizing Corrupted Amount Text & Counting NULLs (Q2)",
    description: "Strip the trailing ' G' currency marker, cast to numeric, and determine how many rows are missing amount values.",
    code: `# 1. Strip the ' G' text from amount_galleons
df['amount_galleons'] = df['amount_galleons'].astype(str).str.replace(' G', '', regex=False)

# 2. Convert to numeric (coerces corrupt strings to NaN)
df['amount_galleons'] = pd.to_numeric(df['amount_galleons'], errors='coerce')

# 3. Count rows with missing (NaN/NULL) amounts
missing_count = df['amount_galleons'].isna().sum()
print(f"Rows dropped due to missing amount_galleons: {missing_count}")

# 4. Drop the rows missing amount_galleons
df = df.dropna(subset=['amount_galleons'])
print(f"Remaining sanitized rows: {len(df):,}")`,
    hint: "Official verified answer for Q2: 30",
  },

  // Question 3: Zero & Negative Amounts
  {
    id: "q3-negative-amounts",
    category: "q3",
    questionNumber: 3,
    categoryLabel: "Question 3",
    title: "Flagging Zero & Negative Amounts (Q3)",
    description: "Banking laws forbid transactions with amounts <= 0. Audit how many non-positive corrupted rows exist, then purge them.",
    code: `# 1. Count rows where amount_galleons is less than or equal to 0
non_positive_count = (df['amount_galleons'] <= 0).sum()
print(f"Illegal non-positive transaction rows: {non_positive_count}")

# 2. Inspect invalid amounts
print(df[df['amount_galleons'] <= 0][['tx_code', 'account_holder', 'amount_galleons']].head())

# 3. Retain only strictly positive transaction amounts
df = df[df['amount_galleons'] > 0]
print(f"Rows remaining after purging non-positive amounts: {len(df):,}")`,
    hint: "Official verified answer for Q3: 22",
  },

  // Question 4: Balance Math Discrepancy
  {
    id: "q4-balance-reconciliation",
    category: "q4",
    questionNumber: 4,
    categoryLabel: "Question 4",
    title: "Reconciliation Math Discrepancy & Missing Gold (Q4)",
    description: "Compute expected balance_after (DEPOSIT adds gold; WITHDRAWAL and TRANSFER subtract gold) and sum the discrepancy.",
    code: `# 1. Calculate expected balance_after based on tx_type
expected_balance = np.where(
    df['tx_type'] == 'DEPOSIT',
    df['balance_before'] + df['amount_galleons'],
    df['balance_before'] - df['amount_galleons']
)

# 2. Identify rows with broken mathematical reconciliation
math_discrepancy_mask = (df['balance_after'] != expected_balance)
broken_rows = df[math_discrepancy_mask]

# 3. Sum the total missing gold (in Galleons)
total_missing_gold = abs(broken_rows['balance_after'] - expected_balance[math_discrepancy_mask]).sum()
print(f"Total missing gold discrepancy: {total_missing_gold:,.0f} Galleons")

# 4. Remove broken reconciliation rows before proceeding
df = df[~math_discrepancy_mask]
print(f"Cleaned reconciliation rows: {len(df):,}")`,
    hint: "Official verified answer for Q4: 4500 (or 4,500)",
  },

  // Question 5: Rogue Shell Entity
  {
    id: "q5-shell-entity",
    category: "q5",
    questionNumber: 5,
    categoryLabel: "Question 5",
    title: "Standardizing Names & Pinpointing Rogue Shell Entity (Q5)",
    description: "Standardize entity names (uppercase, spaces) and aggregate incoming TRANSFER amounts to find the secret siphon company.",
    code: `# 1. Standardize counterparty_entity and account_holder
df['counterparty_entity'] = (
    df['counterparty_entity']
    .astype(str)
    .str.upper()
    .str.replace('[-_]', ' ', regex=True)
    .str.replace(r'\\s+', ' ', regex=True)
    .str.strip()
)

df['account_holder'] = (
    df['account_holder']
    .astype(str)
    .str.upper()
    .str.replace('[-_]', ' ', regex=True)
    .str.replace(r'\\s+', ' ', regex=True)
    .str.strip()
)

# 2. Filter TRANSFER transactions and group by recipient counterparty_entity
transfers = df[df['tx_type'] == 'TRANSFER']
recipient_totals = transfers.groupby('counterparty_entity')['amount_galleons'].sum().sort_values(ascending=False)

print("Top 5 recipient entities receiving transfers:")
print(recipient_totals.head(5))`,
    hint: "Official verified answer for Q5: MORSMORDRE HOLDINGS (Total: 3,100 Galleons)",
  },

  // Question 6: Compromised Vault Feeders
  {
    id: "q6-feeder-vaults",
    category: "q6",
    questionNumber: 6,
    categoryLabel: "Question 6",
    title: "Auditing Feeder Vaults to MORSMORDRE HOLDINGS (Q6)",
    description: "Filter transfers into MORSMORDRE HOLDINGS, count distinct funding customer vaults, and find the highest contributor.",
    code: `# 1. Filter all transfers into MORSMORDRE HOLDINGS
morsmordre_inflows = df[
    (df['counterparty_entity'] == 'MORSMORDRE HOLDINGS') & 
    (df['tx_type'] == 'TRANSFER')
]

# 2. Count distinct customer vaults (vault_id)
distinct_vaults = morsmordre_inflows['vault_id'].nunique()
print(f"Distinct customer vaults funding MORSMORDRE: {distinct_vaults}")

# 3. Sum total Galleons by vault_id to find the single top feeder vault
top_feeders = morsmordre_inflows.groupby('vault_id')['amount_galleons'].sum().sort_values(ascending=False)
print("Top feeder vaults:")
print(top_feeders)`,
    hint: "Official verified answer for Q6: 5 distinct vaults; Top feeder is Vault 711 (VLT-711) with 1,600 Galleons.",
  },

  // Question 7: Trojan Borrower Bridge
  {
    id: "q7-trojan-borrower",
    category: "q7",
    questionNumber: 7,
    categoryLabel: "Question 7",
    title: "Tracing Siphoned Gold to Round 2 Loan Applicant (Q7)",
    description: "Trace outbound transfers where account_holder is MORSMORDRE HOLDINGS to discover which Round 2 borrower received gold.",
    code: `# 1. Trace outflows from MORSMORDRE HOLDINGS
morsmordre_outflows = df[df['account_holder'] == 'MORSMORDRE HOLDINGS']

print("Outbound transactions from MORSMORDRE HOLDINGS:")
print(morsmordre_outflows[['tx_code', 'counterparty_entity', 'amount_galleons', 'tx_type']])

# 2. Identify the single largest transfer
largest_outbound = morsmordre_outflows.sort_values(by='amount_galleons', ascending=False)
print("\\nLargest single outbound transfer:")
print(largest_outbound.head(1))`,
    hint: "Official verified answer for Q7: AETHELGARD ARCANE RESEARCH (tx_code TX-1950, amount 850 Galleons)",
  },

  // Stage 8: Cleaned Ledger Export
  {
    id: "stage8-export",
    category: "stage8",
    categoryLabel: "Stage 8: CSV Export",
    title: "Exporting Certified Cleaned Ledger (Stage 8)",
    description: "Export the cleansed dataset to 'cleaned_ledger.csv'. The workbench will immediately detect it and enable evidence attachment.",
    code: `# Export sanitized and reconciled ledger
df.to_csv('cleaned_ledger.csv', index=False)
print(f"Cleaned ledger successfully exported! Total rows: {len(df):,}")`,
    hint: "After running this line, click 'Attach to Stage 8' in the workbench to seal your evidence.",
  },

  // Toolkit: Essential Pandas & NumPy Snippets
  {
    id: "toolkit-group-agg",
    category: "toolkit",
    categoryLabel: "NumPy & Pandas Toolkit",
    title: "Pandas Grouping & Aggregations",
    description: "Common group-by and multi-aggregation patterns used in financial forensics.",
    code: `# Group by multiple columns and compute summary statistics
summary = df.groupby('tx_type')['amount_galleons'].agg(['count', 'sum', 'mean', 'min', 'max'])
print(summary)

# Top N rows by a column
top_transactions = df.nlargest(5, 'amount_galleons')
print(top_transactions[['tx_code', 'account_holder', 'amount_galleons']])`,
  },
  {
    id: "toolkit-numpy-ops",
    category: "toolkit",
    categoryLabel: "NumPy & Pandas Toolkit",
    title: "NumPy Conditional Logic & Vectorized Math",
    description: "High-performance vectorized conditional expressions using np.where and np.select.",
    code: `# np.where: (condition, value_if_true, value_if_false)
df['risk_tier'] = np.where(df['amount_galleons'] > 1000, 'HIGH_RISK', 'STANDARD')

# Absolute differences and math validation
discrepancies = np.abs(df['balance_after'] - df['balance_before'])
print(f"Max balance delta: {discrepancies.max():,.2f}")`,
  },
  {
    id: "toolkit-string-cleaning",
    category: "toolkit",
    categoryLabel: "NumPy & Pandas Toolkit",
    title: "String Sanitization & Regex Cleaning",
    description: "Standardize messy names, remove odd punctuation, and normalize spaces.",
    code: `# Standardize text column
df['account_holder'] = (
    df['account_holder']
    .astype(str)
    .str.strip()
    .str.upper()
    .str.replace(r'[^A-Z0-9 ]', ' ', regex=True)
    .str.replace(r'\\s+', ' ', regex=True)
)`,
  },
];

interface ForensicCheatSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSnippet?: (code: string) => void;
  currentStepIndex?: number;
}

export function ForensicCheatSheet({
  isOpen,
  onClose,
  onInsertSnippet,
  currentStepIndex = 0,
}: ForensicCheatSheetProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);

  // Auto-focus current question tab if opened directly
  const activeQuestionCategory = useMemo(() => {
    if (currentStepIndex >= 0 && currentStepIndex <= 6) {
      return `q${currentStepIndex + 1}`;
    }
    if (currentStepIndex === 7) return "stage8";
    return "all";
  }, [currentStepIndex]);

  // Categories list
  const categories = [
    { id: "all", label: "All Operations" },
    { id: "setup", label: "Setup & Load" },
    { id: "q1", label: "Q1: Duplicates" },
    { id: "q2", label: "Q2: Missing Amounts" },
    { id: "q3", label: "Q3: Zero & Negative" },
    { id: "q4", label: "Q4: Balance Math" },
    { id: "q5", label: "Q5: Rogue Shell" },
    { id: "q6", label: "Q6: Feeder Vaults" },
    { id: "q7", label: "Q7: Trojan Borrower" },
    { id: "stage8", label: "Stage 8: Export" },
    { id: "toolkit", label: "Pandas & NumPy Toolkit" },
  ];

  // Filtered snippets
  const filteredSnippets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return CHEAT_SHEET_SNIPPETS.filter((item) => {
      const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.code.toLowerCase().includes(query) ||
        (item.hint && item.hint.toLowerCase().includes(query)) ||
        item.categoryLabel.toLowerCase().includes(query)
      );
    });
  }, [selectedCategory, searchQuery]);

  // Copy handler
  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback
    }
  };

  // Insert handler
  const handleInsert = (id: string, code: string) => {
    if (onInsertSnippet) {
      onInsertSnippet(code);
      setInsertedId(id);
      setTimeout(() => setInsertedId(null), 2000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="r1-cheatsheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="r1-cheatsheet-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "#f1dfbc",
          backgroundImage:
            "linear-gradient(180deg, rgba(230, 210, 175, 0.28) 0%, rgba(215, 185, 140, 0.42) 100%), url('/assets/round-1/parchment-clean-hd.png')",
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        {/* Brass Vintage Header */}
        <div className="r1-cheatsheet-header">
          <div className="r1-cheatsheet-header-left">
            <div className="r1-cheatsheet-badge">
              <BookOpen size={14} className="text-amber-800" />
              <span>GRINGOTTS FORENSIC CHEAT SHEET // PYTHON & PANDAS ARCHIVES</span>
            </div>
            <h2 className="r1-cheatsheet-title">Official Forensic Methods & Code Reference</h2>
            <p className="r1-cheatsheet-subtitle">
              Ready-to-use Python, Pandas, and NumPy code snippets tailored for Questions 1 to 7 and Stage 8 ledger cleaning.
            </p>
          </div>
          <button
            type="button"
            className="r1-cheatsheet-close-btn"
            onClick={onClose}
            title="Close Cheat Sheet (Esc)"
          >
            <X size={20} />
          </button>
        </div>

        {/* Search & Category Filter Toolbar */}
        <div className="r1-cheatsheet-toolbar">
          {/* Search Box */}
          <div className="r1-cheatsheet-search-wrapper">
            <Search size={15} className="r1-cheatsheet-search-icon" />
            <input
              type="text"
              className="r1-cheatsheet-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search functions, methods (e.g. duplicated, isna, where, groupby)..."
            />
            {searchQuery ? (
              <button
                type="button"
                className="r1-cheatsheet-clear-btn"
                onClick={() => setSearchQuery("")}
              >
                ✕
              </button>
            ) : null}
          </div>

          {/* Category Tabs */}
          <div className="r1-cheatsheet-tabs-bar">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`r1-cheatsheet-tab-btn ${selectedCategory === cat.id ? "active" : ""}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Snippets Scroll Body */}
        <div className="r1-cheatsheet-body">
          {filteredSnippets.length === 0 ? (
            <div className="r1-cheatsheet-empty">
              <p>No matching code snippets found for &ldquo;{searchQuery}&rdquo;.</p>
              <button
                type="button"
                className="r1-cheatsheet-tab-btn active"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("all");
                }}
              >
                Reset Search Filters
              </button>
            </div>
          ) : (
            <div className="r1-cheatsheet-grid">
              {filteredSnippets.map((item) => {
                const isCopied = copiedId === item.id;
                const isInserted = insertedId === item.id;

                return (
                  <div key={item.id} className="r1-snippet-card">
                    {/* Card Top Info */}
                    <div className="r1-snippet-header">
                      <div className="r1-snippet-badges">
                        <span className="r1-snippet-category-tag">{item.categoryLabel}</span>
                        {item.questionNumber ? (
                          <span className="r1-snippet-q-tag">Q{item.questionNumber}</span>
                        ) : null}
                      </div>

                      <div className="r1-snippet-actions">
                        {onInsertSnippet ? (
                          <button
                            type="button"
                            className={`r1-snippet-action-btn ${isInserted ? "inserted" : ""}`}
                            onClick={() => handleInsert(item.id, item.code)}
                            title="Insert snippet into Python Workbench"
                          >
                            {isInserted ? (
                              <>
                                <Check size={13} />
                                <span>Inserted!</span>
                              </>
                            ) : (
                              <>
                                <Code2 size={13} />
                                <span>Insert in Editor</span>
                              </>
                            )}
                          </button>
                        ) : null}

                        <button
                          type="button"
                          className={`r1-snippet-action-btn ${isCopied ? "copied" : ""}`}
                          onClick={() => handleCopy(item.id, item.code)}
                          title="Copy snippet to clipboard"
                        >
                          {isCopied ? (
                            <>
                              <Check size={13} />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <h3 className="r1-snippet-title">{item.title}</h3>
                    <p className="r1-snippet-desc">{item.description}</p>

                    {/* Monospace Code Display */}
                    <div className="r1-snippet-code-box">
                      <pre>
                        <code>{item.code}</code>
                      </pre>
                    </div>

                    {/* Hint / Answer guidance */}
                    {item.hint ? (
                      <div className="r1-snippet-hint">
                        <Sparkles size={13} className="text-amber-700 flex-shrink-0" />
                        <span>{item.hint}</span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="r1-cheatsheet-footer">
          <span>💡 Tip: All Pandas & NumPy operations execute in isolated sandbox runtime. Press <strong>Ctrl + Enter</strong> in the editor to run.</span>
          <button type="button" className="r1-cheatsheet-dismiss-btn" onClick={onClose}>
            Close Reference
          </button>
        </div>
      </div>
    </div>
  );
}

