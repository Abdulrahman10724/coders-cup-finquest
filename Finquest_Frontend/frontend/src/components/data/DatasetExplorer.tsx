'use client';

import React, { useState, useMemo } from 'react';
import { 
  MOCK_ACCOUNTS, 
  MOCK_TRANSACTIONS, 
  MOCK_LOANS, 
  ACCOUNT_COLUMNS, 
  TRANSACTION_COLUMNS, 
  LOAN_COLUMNS,
  exportToCSV,
  ColumnDefinition
} from '@/lib/mock/datasets';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { RecordDetailDrawer } from './RecordDetailDrawer';

type DatasetType = 'transactions' | 'accounts' | 'loans';

interface DatasetExplorerProps {
  onNavigateToWorkspace?: () => void;
}

export const DatasetExplorer: React.FC<DatasetExplorerProps> = ({
  onNavigateToWorkspace
}) => {
  const [activeDataset, setActiveDataset] = useState<DatasetType>('transactions');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [sortColumn, setSortColumn] = useState<string>('id');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [showDictionary, setShowDictionary] = useState(false);
  const [isSimulatingLoad, setIsSimulatingLoad] = useState(false);

  // Switch dataset helper
  const handleSelectDataset = (type: DatasetType) => {
    setIsSimulatingLoad(true);
    setActiveDataset(type);
    setSearchQuery('');
    setFilterType('all');
    setSortColumn('id');
    setSortDirection('asc');
    setTimeout(() => setIsSimulatingLoad(false), 250);
  };

  // Get active columns and raw data
  const { columns, rawData } = useMemo(() => {
    switch (activeDataset) {
      case 'transactions':
        return { columns: TRANSACTION_COLUMNS, rawData: MOCK_TRANSACTIONS };
      case 'accounts':
        return { columns: ACCOUNT_COLUMNS, rawData: MOCK_ACCOUNTS };
      case 'loans':
        return { columns: LOAN_COLUMNS, rawData: MOCK_LOANS };
    }
  }, [activeDataset]);

  // Filtering and Searching
  const filteredData = useMemo(() => {
    let result = [...rawData];

    // Search query across all fields
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(item => 
        Object.values(item).some(val => 
          val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      );
    }

    // Category / Status Filter
    if (filterType !== 'all') {
      if (activeDataset === 'transactions') {
        if (filterType === 'anomalous') {
          result = result.filter(t => (t as any).isAnomalyCandidate || (t as any).status === 'Anomalous');
        } else if (filterType === 'duplicate') {
          result = result.filter(t => (t as any).anomalyType === 'DUPLICATE');
        } else if (filterType === 'missing') {
          result = result.filter(t => (t as any).anomalyType === 'MISSING_AMOUNT' || (t as any).amountGalleons === null);
        }
      } else if (activeDataset === 'accounts') {
        if (filterType === 'discrepancy') {
          result = result.filter(a => (a as any).status === 'Discrepancy');
        } else if (filterType === 'high-security') {
          result = result.filter(a => (a as any).vaultLevel === 'High Security Deep');
        }
      } else if (activeDataset === 'loans') {
        if (filterType === 'unverified') {
          result = result.filter(l => (l as any).verificationStatus !== 'Verified');
        }
      }
    }

    // Sorting
    result.sort((a, b) => {
      const valA = (a as any)[sortColumn];
      const valB = (b as any)[sortColumn];

      if (valA === valB) return 0;
      if (valA === null || valA === undefined) return 1;
      if (valB === null || valB === undefined) return -1;

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortDirection === 'asc' ? valA - valB : valB - valA;
      }
      return sortDirection === 'asc'
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });

    return result;
  }, [rawData, searchQuery, filterType, sortColumn, sortDirection, activeDataset]);

  const handleSort = (colKey: string) => {
    if (sortColumn === colKey) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(colKey);
      setSortDirection('asc');
    }
  };

  const handleDownload = () => {
    exportToCSV(activeDataset, rawData);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--hl-border)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--hl-gold)] tracking-wider uppercase font-semibold">
              Gringotts Vault Records Archive
            </span>
            <Badge variant="gold" size="sm">200+ TEST RECORDS</Badge>
          </div>
          <h2 className="font-serif text-2xl font-bold text-[var(--hl-text-primary)] mt-1">
            Subterranean Dataset Archives
          </h2>
          <p className="text-xs text-[var(--hl-text-muted)] mt-1">
            Search, sort, and inspect general ledgers. Click any record row to open the inspector drawer or copy record IDs for your submission.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowDictionary(!showDictionary)}
            icon={<span>📖</span>}
          >
            {showDictionary ? 'Hide Dictionary' : 'Data Dictionary'}
          </Button>

          <Button
            variant="gold-outline"
            size="sm"
            onClick={handleDownload}
            icon={
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
            }
          >
            Export CSV
          </Button>

          {onNavigateToWorkspace && (
            <Button variant="primary" size="sm" onClick={onNavigateToWorkspace}>
              Workspace →
            </Button>
          )}
        </div>
      </div>

      {/* Dataset Selection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => handleSelectDataset('transactions')}
          className={`p-4 rounded-[10px] border text-left transition-all focus-hl ${
            activeDataset === 'transactions'
              ? 'bg-[var(--hl-forest-900)] border-[var(--hl-gold)] shadow-sm'
              : 'bg-[var(--hl-surface-1)] border-[var(--hl-border)] hover:bg-[var(--hl-surface-2)]'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">
              Transactions Ledger
            </span>
            <Badge variant={activeDataset === 'transactions' ? 'gold' : 'neutral'} size="sm">
              100 records
            </Badge>
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)] line-clamp-2">
            Time-stamped transfer, deposit, and debit slips. Contains Ron&apos;s duplicate charge and Hagrid&apos;s blank voucher.
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectDataset('accounts')}
          className={`p-4 rounded-[10px] border text-left transition-all focus-hl ${
            activeDataset === 'accounts'
              ? 'bg-[var(--hl-forest-900)] border-[var(--hl-gold)] shadow-sm'
              : 'bg-[var(--hl-surface-1)] border-[var(--hl-border)] hover:bg-[var(--hl-surface-2)]'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">
              Customer Accounts & Vaults
            </span>
            <Badge variant={activeDataset === 'accounts' ? 'gold' : 'neutral'} size="sm">
              35 records
            </Badge>
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)] line-clamp-2">
            Subterranean vault registry with official ledger balances versus physical gold tallies and reconciliation gaps.
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectDataset('loans')}
          className={`p-4 rounded-[10px] border text-left transition-all focus-hl ${
            activeDataset === 'loans'
              ? 'bg-[var(--hl-forest-900)] border-[var(--hl-gold)] shadow-sm'
              : 'bg-[var(--hl-surface-1)] border-[var(--hl-border)] hover:bg-[var(--hl-surface-2)]'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-serif font-bold text-sm text-[var(--hl-text-primary)]">
              Loan Repayments
            </span>
            <Badge variant={activeDataset === 'loans' ? 'gold' : 'neutral'} size="sm">
              29 records
            </Badge>
          </div>
          <p className="text-xs text-[var(--hl-text-secondary)] line-clamp-2">
            Commercial and individual credit agreements, claimed repayment receipts, and unverified transaction proof citations.
          </p>
        </button>
      </div>

      {/* Data Dictionary Drawer/Panel if toggled */}
      {showDictionary && (
        <div className="p-5 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] space-y-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--hl-border-subtle)]">
            <h3 className="font-serif font-bold text-sm text-[var(--hl-gold)]">
              Data Dictionary: {activeDataset.toUpperCase()}
            </h3>
            <span className="text-[11px] font-mono text-[var(--hl-text-muted)]">
              Schema Definitions & Rules
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {columns.map(col => (
              <div key={col.key} className="p-2.5 bg-[var(--hl-surface-2)] rounded border border-[var(--hl-border-subtle)] text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono font-bold text-[var(--hl-text-primary)]">{col.key}</span>
                  <Badge variant="neutral" size="sm">{col.type}</Badge>
                </div>
                <div className="text-[11px] font-medium text-[var(--hl-text-secondary)]">{col.label}</div>
                <p className="text-[10px] text-[var(--hl-text-muted)] mt-1">{col.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        {/* Search */}
        <div className="relative flex-1">
          <span className="absolute left-3 top-2.5 text-[var(--hl-text-muted)] text-xs">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search across ${filteredData.length} records by ID, counterparty, notes...`}
            className="w-full pl-8 pr-3 py-1.5 bg-[var(--hl-surface-2)] border border-[var(--hl-border-strong)] rounded-[6px] text-xs font-mono text-[var(--hl-text-primary)] placeholder-[var(--hl-text-muted)]/60 focus-hl"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-xs text-[var(--hl-text-muted)] hover:text-[var(--hl-text-primary)]"
            >
              ✕
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto text-xs">
          <span className="text-[11px] font-mono text-[var(--hl-text-muted)] uppercase shrink-0">Filter:</span>
          
          <button
            onClick={() => setFilterType('all')}
            className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
              filterType === 'all'
                ? 'bg-[var(--hl-gold)] text-[var(--hl-text-inverse)] font-bold'
                : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
            }`}
          >
            All ({rawData.length})
          </button>

          {activeDataset === 'transactions' && (
            <>
              <button
                onClick={() => setFilterType('anomalous')}
                className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
                  filterType === 'anomalous'
                    ? 'bg-[var(--hl-danger)] text-[var(--hl-text-inverse)] font-bold'
                    : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
                }`}
              >
                Anomalies Only
              </button>
              <button
                onClick={() => setFilterType('duplicate')}
                className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
                  filterType === 'duplicate'
                    ? 'bg-[var(--hl-warning)] text-[var(--hl-text-inverse)] font-bold'
                    : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
                }`}
              >
                Duplicates (Ron)
              </button>
              <button
                onClick={() => setFilterType('missing')}
                className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
                  filterType === 'missing'
                    ? 'bg-[var(--hl-info)] text-[var(--hl-text-inverse)] font-bold'
                    : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
                }`}
              >
                Missing Amounts (Hagrid)
              </button>
            </>
          )}

          {activeDataset === 'accounts' && (
            <>
              <button
                onClick={() => setFilterType('discrepancy')}
                className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
                  filterType === 'discrepancy'
                    ? 'bg-[var(--hl-danger)] text-[var(--hl-text-inverse)] font-bold'
                    : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
                }`}
              >
                Discrepancies Only
              </button>
              <button
                onClick={() => setFilterType('high-security')}
                className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
                  filterType === 'high-security'
                    ? 'bg-[var(--hl-gold)] text-[var(--hl-text-inverse)] font-bold'
                    : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
                }`}
              >
                High Security Deep
              </button>
            </>
          )}

          {activeDataset === 'loans' && (
            <button
              onClick={() => setFilterType('unverified')}
              className={`px-2.5 py-1 rounded-[6px] font-mono text-xs transition-colors shrink-0 ${
                filterType === 'unverified'
                  ? 'bg-[var(--hl-danger)] text-[var(--hl-text-inverse)] font-bold'
                  : 'bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] hover:bg-[var(--hl-surface-3)]'
              }`}
            >
              Unverified Claims
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-[var(--hl-surface-1)] border border-[var(--hl-border)] rounded-[10px] overflow-hidden shadow-md">
        <div className="max-h-[500px] overflow-y-auto overflow-x-auto">
          {isSimulatingLoad ? (
            <div className="p-16 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-8 h-8 border-2 border-[var(--hl-gold)] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-mono text-[var(--hl-text-muted)]">
                Reading Gringotts Subterranean Records...
              </span>
            </div>
          ) : filteredData.length === 0 ? (
            <div className="p-16 flex flex-col items-center justify-center text-center space-y-3">
              <span className="text-3xl">📜</span>
              <h4 className="font-serif font-bold text-base text-[var(--hl-text-primary)]">
                No matching records found
              </h4>
              <p className="text-xs text-[var(--hl-text-muted)] max-w-sm">
                No records match your query &quot;{searchQuery}&quot; with current filters. Try resetting your search filters.
              </p>
              <Button variant="secondary" size="sm" onClick={() => { setSearchQuery(''); setFilterType('all'); }}>
                Reset Filters
              </Button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              {/* Sticky Header */}
              <thead className="sticky top-0 bg-[var(--hl-surface-2)] border-b border-[var(--hl-border)] z-10 select-none">
                <tr>
                  {columns.map(col => {
                    const isSorted = sortColumn === col.key;
                    return (
                      <th
                        key={col.key}
                        onClick={() => handleSort(col.key)}
                        className="px-4 py-3 font-mono font-semibold text-[var(--hl-text-secondary)] uppercase tracking-wider text-[11px] cursor-pointer hover:bg-[var(--hl-surface-3)] transition-colors whitespace-nowrap"
                        title={`Click to sort by ${col.label}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{col.label}</span>
                          <span className="text-[10px] text-[var(--hl-gold)]">
                            {isSorted ? (sortDirection === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              {/* Rows */}
              <tbody className="divide-y divide-[var(--hl-border-subtle)] font-mono">
                {filteredData.map((row: any) => {
                  const isAnom = row.isAnomalyCandidate || row.status === 'Anomalous' || row.status === 'Discrepancy';
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRecord(row)}
                      className={`cursor-pointer transition-colors group ${
                        isAnom
                          ? 'bg-[var(--hl-danger-bg)]/20 hover:bg-[var(--hl-danger-bg)]/40'
                          : 'hover:bg-[var(--hl-surface-2)]'
                      }`}
                    >
                      {columns.map(col => {
                        const val = row[col.key];

                        if (col.key === 'id') {
                          return (
                            <td key={col.key} className="px-4 py-2.5 font-bold text-[var(--hl-gold)] whitespace-nowrap group-hover:underline">
                              {val}
                            </td>
                          );
                        }

                        if (col.type === 'badge') {
                          let badgeVariant: 'success' | 'warning' | 'danger' | 'info' | 'neutral' = 'neutral';
                          if (val === 'Settled' || val === 'Reconciled' || val === 'Verified') badgeVariant = 'success';
                          else if (val === 'Pending' || val === 'Under Audit') badgeVariant = 'warning';
                          else if (val === 'Anomalous' || val === 'Discrepancy' || val === 'Reference Not Found' || val === 'Unverified Claim') badgeVariant = 'danger';

                          return (
                            <td key={col.key} className="px-4 py-2.5 whitespace-nowrap">
                              <Badge variant={badgeVariant} size="sm">{val}</Badge>
                            </td>
                          );
                        }

                        if (col.type === 'currency') {
                          if (val === null || val === undefined) {
                            return (
                              <td key={col.key} className="px-4 py-2.5 text-[var(--hl-danger)] font-bold whitespace-nowrap tabular-nums">
                                [NULL / MISSING]
                              </td>
                            );
                          }
                          return (
                            <td key={col.key} className="px-4 py-2.5 text-[var(--hl-text-primary)] whitespace-nowrap tabular-nums">
                              {typeof val === 'number' ? `${val.toLocaleString()} G` : val}
                            </td>
                          );
                        }

                        return (
                          <td key={col.key} className="px-4 py-2.5 text-[var(--hl-text-secondary)] whitespace-nowrap max-w-[200px] truncate">
                            {val === null || val === undefined ? '—' : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Table Summary Footer */}
        <div className="px-4 py-2.5 bg-[var(--hl-surface-2)] border-t border-[var(--hl-border-subtle)] flex items-center justify-between text-[11px] text-[var(--hl-text-muted)] font-mono">
          <span>Showing {filteredData.length} of {rawData.length} records</span>
          <span className="hidden sm:inline">Tip: Click row to copy ID or inspect raw attributes</span>
        </div>
      </div>

      {/* Record Inspector Drawer */}
      <RecordDetailDrawer
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        record={selectedRecord}
        datasetType={activeDataset}
      />
    </div>
  );
};
