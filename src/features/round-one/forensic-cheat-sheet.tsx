"use client";

import React, { useState, useMemo } from "react";
import { Copy, Check, Search, X, Code2, BookOpen } from "lucide-react";

export interface CheatSheetSnippet {
  id: string;
  category:
    | "load"
    | "duplicates"
    | "missing"
    | "filtering"
    | "math"
    | "text"
    | "groupby"
    | "sorting"
    | "export"
    | "toolkit";
  categoryLabel: string;
  title: string;
  description: string;
  code: string;
}

const CHEAT_SHEET_SNIPPETS: CheatSheetSnippet[] = [
  // 1. Loading & Inspecting
  {
    id: "load-csv",
    category: "load",
    categoryLabel: "Loading Data",
    title: "Reading CSV into DataFrame",
    description: "Standard formula to import libraries and load a CSV data file into a pandas DataFrame.",
    code: `import pandas as pd
import numpy as np

# Load CSV file into a DataFrame
df = pd.read_csv('data.csv')`,
  },
  {
    id: "inspect-dimensions",
    category: "load",
    categoryLabel: "Loading Data",
    title: "Table Schema & Dimensions",
    description: "Formulas to inspect table dimensions, column headers, and total row count.",
    code: `# Inspect DataFrame shape and column names
columns = list(df.columns)
row_count, col_count = df.shape
total_rows = len(df)`,
  },

  // 2. Handling Duplicates
  {
    id: "count-duplicates",
    category: "duplicates",
    categoryLabel: "Duplicates",
    title: "Counting Duplicate Rows",
    description: "Formula to count redundant rows sharing identical key values in a specific column.",
    code: `# Count duplicate entries by column key
duplicate_count = df.duplicated(subset=['id_column']).sum()

# Extract all rows with duplicate keys
duplicate_rows = df[df.duplicated(subset=['id_column'], keep=False)]`,
  },
  {
    id: "drop-duplicates",
    category: "duplicates",
    categoryLabel: "Duplicates",
    title: "Removing Duplicate Rows",
    description: "Formula to drop duplicate records while preserving the first or last occurrence.",
    code: `# Drop duplicate rows preserving the first record
df = df.drop_duplicates(subset=['id_column'], keep='first')`,
  },

  // 3. Missing Data & Type Casting
  {
    id: "strip-and-cast",
    category: "missing",
    categoryLabel: "Missing Data",
    title: "Stripping Suffixes & Numeric Type Conversion",
    description: "Formula to strip unwanted text markers/units and safely convert a column to numeric format.",
    code: `# Strip unit or currency suffixes from text
df['clean_col'] = df['text_column'].astype(str).str.replace('suffix_text', '', regex=False).str.strip()

# Coerce to numeric values (unparseable values become NaN)
df['numeric_col'] = pd.to_numeric(df['clean_col'], errors='coerce')`,
  },
  {
    id: "handle-nulls",
    category: "missing",
    categoryLabel: "Missing Data",
    title: "Auditing & Dropping Missing Values",
    description: "Formula to count null/NaN entries and drop rows where specific columns are missing.",
    code: `# Count missing or NaN entries in column
missing_count = df['numeric_col'].isna().sum()

# Drop rows where target column has missing values
df = df.dropna(subset=['numeric_col'])`,
  },
  {
    id: "dropna-copy",
    category: "missing",
    categoryLabel: "Missing Data",
    title: "Drop Missing Rows into a Clean Copy",
    description: "Formula to drop rows missing a key column and keep an independent copy, so later edits do not raise SettingWithCopy warnings.",
    code: `# Drop rows missing the key column and keep an independent copy
df = df.dropna(subset=['id_column']).copy()`,
  },

  // 4. Filtering & Conditions
  {
    id: "threshold-filter",
    category: "filtering",
    categoryLabel: "Filtering",
    title: "Boundary & Threshold Condition Filter",
    description: "Formula to count entries violating a boundary condition and filter the valid subset.",
    code: `# Count rows violating a numerical boundary
out_of_bound_count = (df['numeric_col'] <= 0).sum()

# Retain only rows satisfying the condition
df = df[df['numeric_col'] > 0]`,
  },
  {
    id: "multi-condition-filter",
    category: "filtering",
    categoryLabel: "Filtering",
    title: "Multi-Condition Boolean Filtering",
    description: "Formula combining multiple column conditions using bitwise operators (&, |).",
    code: `# Filter rows satisfying multiple column criteria
filtered_subset = df[
    (df['category_col'] == 'TARGET_VALUE') &
    (df['numeric_col'] >= 100) &
    (df['status_col'].notna())
]`,
  },
  {
    id: "value-match-filter",
    category: "filtering",
    categoryLabel: "Filtering",
    title: "Keep Rows Matching One Value",
    description: "Formula to keep only the rows whose column equals a single value (for example one transaction type).",
    code: `# Keep only the rows where a column equals one value
transfer_df = df[df["id_column"] == "TRANSACTION_TYPE"]`,
  },

  // 5. Math & Logic
  {
    id: "conditional-math",
    category: "math",
    categoryLabel: "Math & Logic",
    title: "Vectorized Conditional Calculation (np.where)",
    description: "Formula using np.where to calculate expected values based on category conditions.",
    code: `# Compute expected values using conditional vector logic
expected_values = np.where(
    df['type_col'] == 'ADDITION_TYPE',
    df['base_col'] + df['delta_col'],
    df['base_col'] - df['delta_col']
)`,
  },
  {
    id: "variance-audit",
    category: "math",
    categoryLabel: "Math & Logic",
    title: "Discrepancy Mask & Variance Sum",
    description: "Formula to locate rows where actual values differ from expected, and calculate total variance.",
    code: `# Identify mismatch mask between recorded and expected values
mismatch_mask = df['result_col'] != expected_values
mismatched_rows = df[mismatch_mask]

# Calculate total absolute discrepancy across all mismatched rows
total_variance = np.abs(mismatched_rows['result_col'] - expected_values[mismatch_mask]).sum()

# Retain only mathematically valid rows
df = df[~mismatch_mask]`,
  },

  // 6. Text Cleaning
  {
    id: "text-standardization",
    category: "text",
    categoryLabel: "Text Cleaning",
    title: "Multi-Step String Normalization",
    description: "Standard formula chaining uppercase, separator replacement, and space trimming.",
    code: `# Standardize text column
df['clean_text'] = (
    df['raw_text']
    .astype(str)
    .str.upper()
    .str.replace('[-_.]', ' ', regex=True)
    .str.replace(r'\\s+', ' ', regex=True)
    .str.strip()
)`,
  },

  // 7. GroupBy & Aggregation
  {
    id: "groupby-sum",
    category: "groupby",
    categoryLabel: "GroupBy & Aggregations",
    title: "Category GroupBy Sum Aggregation",
    description: "Formula to group rows by category, calculate column sums, and sort descending.",
    code: `# Group by category and sum values in target column
category_totals = (
    df.groupby('category_column')['numeric_column']
    .sum()
    .sort_values(ascending=False)
)`,
  },
  {
    id: "distinct-count-group",
    category: "groupby",
    categoryLabel: "GroupBy & Aggregations",
    title: "Distinct Entity Count & Subgroup Aggregation",
    description: "Formula to count unique identifiers and sum contributions per subgroup.",
    code: `# Filter rows by target value
target_df = df[df['category_column'] == 'TARGET_VALUE']

# Count unique identifiers
unique_id_count = target_df['id_column'].nunique()

# Sum totals grouped by identifier
id_totals = (
    target_df
    .groupby('id_column')['numeric_column']
    .sum()
    .sort_values(ascending=False)
)`,
  },

  // 8. Sorting & Top Values
  {
    id: "top-rows-sort",
    category: "sorting",
    categoryLabel: "Sorting",
    title: "Sorting & Extracting Top Records",
    description: "Formula to sort a table by a numerical column and retrieve the highest record.",
    code: `# Sort by numeric column descending and take top record
top_record = df.sort_values(by='numeric_column', ascending=False).head(1)`,
  },

  // 9. Exporting
  {
    id: "export-csv",
    category: "export",
    categoryLabel: "Exporting",
    title: "Exporting Cleaned Dataset to CSV",
    description: "Standard method to export an in-memory DataFrame to a CSV file without index.",
    code: `# Export cleaned DataFrame to CSV
df.to_csv('cleaned_data.csv', index=False)`,
  },

  // 10. Reusable Functions
  {
    id: "toolkit-reconcile-func",
    category: "toolkit",
    categoryLabel: "Functions & Toolkit",
    title: "Reusable Data Reconciliation Function",
    description: "Generic helper function to validate calculations across columns and report variances.",
    code: `def reconcile_columns(data_frame, col_a, col_b, col_result, is_addition_mask):
    """Compute expected values and return mismatched rows and total variance."""
    expected = np.where(
        is_addition_mask,
        data_frame[col_a] + data_frame[col_b],
        data_frame[col_a] - data_frame[col_b]
    )
    mismatch_mask = data_frame[col_result] != expected
    mismatched_rows = data_frame[mismatch_mask]
    variance = np.abs(data_frame[col_result] - expected).sum()
    return mismatched_rows, variance, expected`,
  },
  {
    id: "toolkit-text-normalizer",
    category: "toolkit",
    categoryLabel: "Functions & Toolkit",
    title: "Reusable Text Normalizer Function",
    description: "Generic helper function to sanitize and normalize any string column.",
    code: `def normalize_strings(series):
    """Uppercase, replace separators with space, collapse whitespace, and strip."""
    return (
        series.astype(str)
        .str.upper()
        .str.replace(r'[-_.]', ' ', regex=True)
        .str.replace(r'\\s+', ' ', regex=True)
        .str.strip()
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
}: ForensicCheatSheetProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);

  // Standard category tabs
  const categories = [
    { id: "all", label: "All Formulas" },
    { id: "load", label: "Loading Data" },
    { id: "duplicates", label: "Duplicates" },
    { id: "missing", label: "Missing Data" },
    { id: "filtering", label: "Filtering" },
    { id: "math", label: "Math & Logic" },
    { id: "text", label: "Text Cleaning" },
    { id: "groupby", label: "GroupBy & Aggregations" },
    { id: "sorting", label: "Sorting" },
    { id: "export", label: "Exporting" },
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
              <span>PYTHON &amp; PANDAS DATA MANIPULATION REFERENCE TABLE</span>
            </div>
            <h2 className="r1-cheatsheet-title">Data Manipulation Formulas &amp; Functions</h2>
            <p className="r1-cheatsheet-subtitle">
              Standard Python, Pandas, and NumPy formulas for cleaning, validating, and transforming tabular datasets.
            </p>
          </div>
          <button
            type="button"
            className="r1-cheatsheet-close-btn"
            onClick={onClose}
            title="Close Reference Table (Esc)"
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
              placeholder="Search formulas (e.g. duplicated, dropna, where, groupby, to_numeric)..."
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
                      </div>

                      <div className="r1-snippet-actions">
                        {onInsertSnippet ? (
                          <button
                            type="button"
                            className={`r1-snippet-action-btn ${isInserted ? "inserted" : ""}`}
                            onClick={() => handleInsert(item.id, item.code)}
                            title="Insert formula into Code Editor"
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
          <span>💡 Tip: These generic formulas and functions can be adapted to your data columns. Press <strong>Ctrl + Enter</strong> in the editor to run.</span>
          <button type="button" className="r1-cheatsheet-dismiss-btn" onClick={onClose}>
            Close Reference Table
          </button>
        </div>
      </div>
    </div>
  );
}
