"use client";

import React, { useState, useMemo } from "react";
import { Copy, Check, Search, X, Code2, BookOpen } from "lucide-react";

export interface CheatSheetSnippet {
  id: string;
  category: "setup" | "q1" | "q2" | "q3" | "q4" | "q5" | "q6" | "q7" | "stage8" | "toolkit";
  categoryLabel: string;
  questionNumber?: number;
  title: string;
  description: string;
  code: string;
}

const CHEAT_SHEET_SNIPPETS: CheatSheetSnippet[] = [
  // Setup & Loading
  {
    id: "setup-load",
    category: "setup",
    categoryLabel: "Setup & Loading",
    title: "Dataset Loading Formula",
    description: "Generic syntax for importing libraries and reading a CSV dataset into an operational DataFrame.",
    code: `import pandas as pd
import numpy as np

# Load master transaction ledger
df = pd.read_csv('gringotts_ledger_r1.csv')`,
  },
  {
    id: "setup-inspect",
    category: "setup",
    categoryLabel: "Setup & Loading",
    title: "Schema & Dimensions Inspection",
    description: "Generic formulas to obtain column names, row counts, and DataFrame shapes.",
    code: `# Extract column names and dimensions
columns = list(df.columns)
row_count, col_count = df.shape
total_rows = len(df)`,
  },

  // Question 1: Duplicates
  {
    id: "q1-duplicates-count",
    category: "q1",
    questionNumber: 1,
    categoryLabel: "Question 1: Duplicates",
    title: "Duplicate Detection & Counting Formula",
    description: "Generic formula to identify and sum redundant entries sharing identical key values.",
    code: `# Count duplicate rows based on an identifier column
duplicate_count = df.duplicated(subset=['tx_code']).sum()

# Extract all rows sharing duplicate keys
duplicate_records = df[df.duplicated(subset=['tx_code'], keep=False)]`,
  },
  {
    id: "q1-duplicates-drop",
    category: "q1",
    questionNumber: 1,
    categoryLabel: "Question 1: Duplicates",
    title: "Deduplication Formula",
    description: "Generic method to drop duplicate keys while preserving the first chronological occurrence.",
    code: `# Drop duplicate keys, retaining the primary record
df = df.drop_duplicates(subset=['tx_code'], keep='first')`,
  },

  // Question 2: Missing Amounts
  {
    id: "q2-clean-currency",
    category: "q2",
    questionNumber: 2,
    categoryLabel: "Question 2: Missing Data",
    title: "Unit Stripping & Numeric Coercion Formula",
    description: "Generic formula to strip currency or unit suffixes, cast strings to numeric, and count missing (NaN) values.",
    code: `# 1. Remove unit characters and whitespace
df['amount_galleons'] = df['amount_galleons'].astype(str).str.replace(' G', '', regex=False).str.strip()

# 2. Coerce to numeric (unparseable values become NaN)
df['amount_galleons'] = pd.to_numeric(df['amount_galleons'], errors='coerce')

# 3. Count missing or invalid entries
missing_count = df['amount_galleons'].isna().sum()

# 4. Drop records with missing values in target column
df = df.dropna(subset=['amount_galleons'])`,
  },

  // Question 3: Zero & Negative Amounts
  {
    id: "q3-negative-amounts",
    category: "q3",
    questionNumber: 3,
    categoryLabel: "Question 3: Thresholds",
    title: "Boundary & Threshold Audit Formula",
    description: "Generic formula to count records violating a numeric constraint (<= 0) and filter the valid subset.",
    code: `# 1. Count records violating lower threshold
invalid_count = (df['amount_galleons'] <= 0).sum()

# 2. Extract records violating threshold for analysis
invalid_subset = df[df['amount_galleons'] <= 0]

# 3. Retain only records satisfying strictly positive threshold
df = df[df['amount_galleons'] > 0]`,
  },

  // Question 4: Balance Math Discrepancy
  {
    id: "q4-balance-reconciliation",
    category: "q4",
    questionNumber: 4,
    categoryLabel: "Question 4: Math Reconciliation",
    title: "Vectorized Balance Reconciliation Formula",
    description: "Generic formula using np.where to compute expected balances and calculate total absolute variance.",
    code: `# 1. Calculate expected balances using conditional vector logic
expected_balance = np.where(
    df['tx_type'] == 'DEPOSIT',
    df['balance_before'] + df['amount_galleons'],
    df['balance_before'] - df['amount_galleons']
)

# 2. Identify discrepancy mask and broken records
discrepancy_mask = df['balance_after'] != expected_balance
broken_records = df[discrepancy_mask]

# 3. Sum total absolute discrepancy magnitude
total_variance = np.abs(broken_records['balance_after'] - expected_balance[discrepancy_mask]).sum()

# 4. Filter to keep only mathematically valid records
df = df[~discrepancy_mask]`,
  },

  // Question 5: Rogue Shell Entity
  {
    id: "q5-shell-entity",
    category: "q5",
    questionNumber: 5,
    categoryLabel: "Question 5: String Standardization",
    title: "Text Standardization & Group Sum Formula",
    description: "Generic formula to uppercase, sanitize punctuation, collapse spaces, and aggregate sums by category.",
    code: `# 1. Standardize text columns (uppercase, strip, replace delimiters)
df['counterparty_entity'] = (
    df['counterparty_entity']
    .astype(str)
    .str.upper()
    .str.replace('[-_]', ' ', regex=True)
    .str.replace(r'\\s+', ' ', regex=True)
    .str.strip()
)

# 2. Filter specific transaction type and aggregate sums
category_totals = (
    df[df['tx_type'] == 'TRANSFER']
    .groupby('counterparty_entity')['amount_galleons']
    .sum()
    .sort_values(ascending=False)
)`,
  },

  // Question 6: Compromised Vault Feeders
  {
    id: "q6-feeder-vaults",
    category: "q6",
    questionNumber: 6,
    categoryLabel: "Question 6: Entity Counting",
    title: "Distinct Entity Count & Feeder Ranking Formula",
    description: "Generic formula to count unique source IDs funding an entity and rank their contributions.",
    code: `# 1. Filter transactions matching target recipient
recipient_flows = df[
    (df['counterparty_entity'] == 'MORSMORDRE HOLDINGS') &
    (df['tx_type'] == 'TRANSFER')
]

# 2. Count distinct contributing source IDs
distinct_sources = recipient_flows['vault_id'].nunique()

# 3. Aggregate totals by source ID to identify top contributors
top_contributors = (
    recipient_flows
    .groupby('vault_id')['amount_galleons']
    .sum()
    .sort_values(ascending=False)
)`,
  },

  // Question 7: Trojan Borrower Bridge
  {
    id: "q7-trojan-borrower",
    category: "q7",
    questionNumber: 7,
    categoryLabel: "Question 7: Outbound Tracing",
    title: "Outbound Flow & Outlier Tracing Formula",
    description: "Generic formula to isolate outbound transactions from an account and extract the maximum transaction.",
    code: `# 1. Filter outbound transfers originating from target entity
outbound_flows = df[df['account_holder'] == 'MORSMORDRE HOLDINGS']

# 2. Sort by amount descending to isolate the largest transaction
largest_outbound = outbound_flows.sort_values(by='amount_galleons', ascending=False).head(1)`,
  },

  // Stage 8: Cleaned Ledger Export
  {
    id: "stage8-export",
    category: "stage8",
    categoryLabel: "Stage 8: CSV Export",
    title: "Dataset Export Formula",
    description: "Generic method to export an in-memory DataFrame to a permanent CSV file without index numbers.",
    code: `# Export cleaned and validated DataFrame to CSV
df.to_csv('cleaned_ledger.csv', index=False)`,
  },

  // Toolkit: Essential Functions & Formulas
  {
    id: "toolkit-reusable-reconcile",
    category: "toolkit",
    categoryLabel: "Functions & Toolkit",
    title: "Custom Reconciliation Function",
    description: "Reusable Python function to validate ledger math across before/after balances.",
    code: `def audit_balance_reconciliation(data_frame, before_col, delta_col, after_col, addition_mask):
    """Compute expected values and return mismatched rows and total variance."""
    expected = np.where(
        addition_mask,
        data_frame[before_col] + data_frame[delta_col],
        data_frame[before_col] - data_frame[delta_col]
    )
    mismatch_mask = data_frame[after_col] != expected
    mismatched_rows = data_frame[mismatch_mask]
    variance = np.abs(data_frame[after_col] - expected).sum()
    return mismatched_rows, variance, expected`,
  },
  {
    id: "toolkit-reusable-standardize",
    category: "toolkit",
    categoryLabel: "Functions & Toolkit",
    title: "Custom String Normalizer Function",
    description: "Reusable Python function to normalize string columns across varied naming conventions.",
    code: `def normalize_text_column(series):
    """Uppercase, replace separators, collapse whitespace, and strip edges."""
    return (
        series.astype(str)
        .str.upper()
        .str.replace(r'[-_.]', ' ', regex=True)
        .str.replace(r'\\s+', ' ', regex=True)
        .str.strip()
    )`,
  },
  {
    id: "toolkit-group-agg",
    category: "toolkit",
    categoryLabel: "Functions & Toolkit",
    title: "Multi-Metric Group Aggregation Formula",
    description: "Generic formula to calculate count, sum, mean, min, and max across groupings in a single call.",
    code: `# Multi-metric summary table
summary_table = (
    df.groupby('category_column')['numeric_column']
    .agg(['count', 'sum', 'mean', 'min', 'max'])
    .sort_values(by='sum', ascending=False)
)`,
  },
  {
    id: "toolkit-multi-filter",
    category: "toolkit",
    categoryLabel: "Functions & Toolkit",
    title: "Multi-Condition Boolean Masking",
    description: "Generic formula combining multiple boolean filters using bitwise operators (&, |).",
    code: `# Combine multiple criteria using bitwise & and |
target_records = df[
    (df['category_col'] == 'TARGET_VALUE') &
    (df['numeric_col'] >= 500) &
    (df['status_col'].notna())
]`,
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

  // Categories list
  const categories = [
    { id: "all", label: "All Formulas" },
    { id: "setup", label: "Setup & Load" },
    { id: "q1", label: "Q1: Duplicates" },
    { id: "q2", label: "Q2: Missing Data" },
    { id: "q3", label: "Q3: Thresholds" },
    { id: "q4", label: "Q4: Math Reconciliation" },
    { id: "q5", label: "Q5: Standardization" },
    { id: "q6", label: "Q6: Entity Counting" },
    { id: "q7", label: "Q7: Outbound Tracing" },
    { id: "stage8", label: "Stage 8: Export" },
    { id: "toolkit", label: "Functions & Toolkit" },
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
        {/* Header */}
        <div className="r1-cheatsheet-header">
          <div className="r1-cheatsheet-header-left">
            <div className="r1-cheatsheet-badge">
              <BookOpen size={14} className="text-amber-800" />
              <span>GRINGOTTS FORENSIC CHEAT SHEET // PYTHON &amp; PANDAS ARCHIVES</span>
            </div>
            <h2 className="r1-cheatsheet-title">Forensic Data Science Formulas &amp; Functions</h2>
            <p className="r1-cheatsheet-subtitle">
              Generic Pandas &amp; NumPy formulas, data cleaning recipes, and mathematical reconciliation methods.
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
              placeholder="Search formulas (e.g. duplicated, isna, where, groupby, to_numeric)..."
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
              <p>No matching formulas found for &ldquo;{searchQuery}&rdquo;.</p>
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
                            title="Insert formula into Python Workbench"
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
                          title="Copy formula to clipboard"
                        >
                          {isCopied ? (
                            <>
                              <Check size={13} />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>Copy Formula</span>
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
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="r1-cheatsheet-footer">
          <span>💡 Tip: Generic formulas can be adapted directly to your pipeline. Press <strong>Ctrl + Enter</strong> in the editor to run.</span>
          <button type="button" className="r1-cheatsheet-dismiss-btn" onClick={onClose}>
            Close Reference
          </button>
        </div>
      </div>
    </div>
  );
}
