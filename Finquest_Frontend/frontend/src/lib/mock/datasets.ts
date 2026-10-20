/**
 * Synthetic Dataset Archives for Round 1
 * 
 * NOTE: PROTOTYPE SYNTHETIC DATA - NOT THE FINAL COMPETITION DATASET.
 * Used for testing UI filtering, search, pagination, sticky headers, record drawers, and CSV downloads.
 */

export interface VaultAccount {
  id: string; // e.g. ACC-687
  vaultNumber: string; // Vault 687
  holderName: string;
  category: 'Personal' | 'Commercial' | 'Institutional' | 'Unknown';
  vaultLevel: 'Surface' | 'Upper Chambers' | 'High Security Deep' | 'Unregistered';
  recordedBalanceGalleons: number;
  calculatedBalanceGalleons: number;
  balanceGap: number;
  status: 'Reconciled' | 'Discrepancy' | 'Under Audit';
  lastActivity: string;
}

export interface TransactionRecord {
  id: string; // e.g. TXN-1001
  timestamp: string;
  sourceVault: string;
  counterparty: string;
  type: 'Transfer' | 'Deposit' | 'Withdrawal' | 'Fee';
  amountGalleons: number | null; // null represents missing value
  sickles: number;
  knuts: number;
  status: 'Settled' | 'Pending' | 'Flagged' | 'Anomalous';
  referenceHash: string;
  notes: string;
  isAnomalyCandidate?: boolean;
  anomalyType?: 'DUPLICATE' | 'MISSING_AMOUNT' | 'UNLINKED_DEBIT' | 'SHADOW_TRANSFER' | 'NONE';
}

export interface LoanRecord {
  id: string; // e.g. LN-501
  borrower: string;
  vaultId: string;
  principalGalleons: number;
  claimedRepaymentGalleons: number;
  transactionRef: string;
  verificationStatus: 'Verified' | 'Unverified Claim' | 'Reference Not Found';
  settlementDate: string;
  discrepancyGalleons: number;
}

export interface ColumnDefinition {
  key: string;
  label: string;
  type: 'string' | 'number' | 'currency' | 'badge' | 'date' | 'code';
  description: string;
}

// 1. DATA DICTIONARIES
export const ACCOUNT_COLUMNS: ColumnDefinition[] = [
  { key: 'id', label: 'Account ID', type: 'code', description: 'Unique Gringotts identifier for customer ledger file' },
  { key: 'vaultNumber', label: 'Vault', type: 'code', description: 'Physical subterranean chamber assignment' },
  { key: 'holderName', label: 'Account Holder', type: 'string', description: 'Registered wizard, witch, or commercial proprietor' },
  { key: 'category', label: 'Category', type: 'badge', description: 'Institutional classification (Personal, Commercial, etc.)' },
  { key: 'vaultLevel', label: 'Vault Level', type: 'string', description: 'Subterranean depth level within Gringotts' },
  { key: 'recordedBalanceGalleons', label: 'Official Ledger Balance', type: 'currency', description: 'Balance reported in Gringotts Great Ledger (Galleons)' },
  { key: 'calculatedBalanceGalleons', label: 'Physical Tally Balance', type: 'currency', description: 'Sum of authenticated deposit and withdrawal slips' },
  { key: 'balanceGap', label: 'Reconciliation Gap', type: 'currency', description: 'Discrepancy between ledger and physical count' },
  { key: 'status', label: 'Audit Status', type: 'badge', description: 'Reconciliation verification outcome' },
];

export const TRANSACTION_COLUMNS: ColumnDefinition[] = [
  { key: 'id', label: 'Transaction ID', type: 'code', description: 'Monospace sequential identifier stamped by goblin tellers' },
  { key: 'timestamp', label: 'Timestamp', type: 'date', description: 'Recorded solar time of transaction execution' },
  { key: 'sourceVault', label: 'Source Vault', type: 'code', description: 'Originating vault from which gold was debited' },
  { key: 'counterparty', label: 'Counterparty / Payee', type: 'string', description: 'Recipient entity or destination account' },
  { key: 'type', label: 'Type', type: 'badge', description: 'Transaction nature (Transfer, Deposit, Withdrawal, Fee)' },
  { key: 'amountGalleons', label: 'Amount (Galleons)', type: 'currency', description: 'Principal value transferred in gold Galleons (NULL if missing)' },
  { key: 'status', label: 'Settlement Status', type: 'badge', description: 'Status in the double-entry tally stones' },
  { key: 'referenceHash', label: 'Reference Hash', type: 'code', description: 'Magical seal hash for cryptographic ledger validation' },
  { key: 'notes', label: 'Audit Log Note', type: 'string', description: 'Observations recorded during initial automated ledger pass' },
];

export const LOAN_COLUMNS: ColumnDefinition[] = [
  { key: 'id', label: 'Loan ID', type: 'code', description: 'Gringotts credit agreement identifier' },
  { key: 'borrower', label: 'Borrower', type: 'string', description: 'Entity or individual receiving interest-free credit' },
  { key: 'vaultId', label: 'Collateral Vault', type: 'code', description: 'Associated customer vault backing the credit' },
  { key: 'principalGalleons', label: 'Principal (Galleons)', type: 'currency', description: 'Total loan amount issued' },
  { key: 'claimedRepaymentGalleons', label: 'Claimed Repayment', type: 'currency', description: 'Amount reported as returned to Gringotts coffers' },
  { key: 'transactionRef', label: 'Transaction Proof Ref', type: 'code', description: 'Transaction ID cited as proof of repayment' },
  { key: 'verificationStatus', label: 'Verification Status', type: 'badge', description: 'Whether the transaction proof exists in the general ledger' },
  { key: 'settlementDate', label: 'Due Date', type: 'date', description: 'Maturity date prior to the Ninth Bell' },
  { key: 'discrepancyGalleons', label: 'Repayment Deficit', type: 'currency', description: 'Unverified repayment balance remaining' },
];

// 2. SYNTHETIC DATASETS (approx 200 realistic test records)
export const MOCK_ACCOUNTS: VaultAccount[] = [
  {
    id: 'ACC-687',
    vaultNumber: 'Vault 687',
    holderName: 'Harry Potter',
    category: 'Personal',
    vaultLevel: 'High Security Deep',
    recordedBalanceGalleons: 5420,
    calculatedBalanceGalleons: 6240,
    balanceGap: -820,
    status: 'Discrepancy',
    lastActivity: '1993-10-14 11:20'
  },
  {
    id: 'ACC-712',
    vaultNumber: 'Vault 712',
    holderName: 'Ronald Weasley',
    category: 'Personal',
    vaultLevel: 'Upper Chambers',
    recordedBalanceGalleons: 114,
    calculatedBalanceGalleons: 159,
    balanceGap: -45,
    status: 'Discrepancy',
    lastActivity: '1993-10-16 14:02'
  },
  {
    id: 'ACC-550',
    vaultNumber: 'Vault 550',
    holderName: 'Rubeus Hagrid',
    category: 'Personal',
    vaultLevel: 'Upper Chambers',
    recordedBalanceGalleons: 310,
    calculatedBalanceGalleons: 310,
    balanceGap: 0,
    status: 'Under Audit',
    lastActivity: '1993-10-17 09:45'
  },
  {
    id: 'ACC-194',
    vaultNumber: 'Vault 194',
    holderName: 'Lucius Malfoy',
    category: 'Institutional',
    vaultLevel: 'High Security Deep',
    recordedBalanceGalleons: 94800,
    calculatedBalanceGalleons: 94800,
    balanceGap: 0,
    status: 'Reconciled',
    lastActivity: '1993-10-18 16:30'
  },
  {
    id: 'ACC-101',
    vaultNumber: 'Vault 101',
    holderName: 'Albus Dumbledore',
    category: 'Institutional',
    vaultLevel: 'High Security Deep',
    recordedBalanceGalleons: 12500,
    calculatedBalanceGalleons: 12500,
    balanceGap: 0,
    status: 'Reconciled',
    lastActivity: '1993-10-10 10:15'
  },
  {
    id: 'ACC-322',
    vaultNumber: 'Vault 322',
    holderName: 'Flourish & Blotts',
    category: 'Commercial',
    vaultLevel: 'Upper Chambers',
    recordedBalanceGalleons: 8420,
    calculatedBalanceGalleons: 8420,
    balanceGap: 0,
    status: 'Reconciled',
    lastActivity: '1993-10-19 12:00'
  },
  {
    id: 'ACC-204',
    vaultNumber: 'Vault 204',
    holderName: 'Ollivanders Wand Shop',
    category: 'Commercial',
    vaultLevel: 'Upper Chambers',
    recordedBalanceGalleons: 16750,
    calculatedBalanceGalleons: 16750,
    balanceGap: 0,
    status: 'Reconciled',
    lastActivity: '1993-10-18 17:15'
  },
  {
    id: 'ACC-411',
    vaultNumber: 'Vault 411',
    holderName: 'Augusta Longbottom',
    category: 'Personal',
    vaultLevel: 'High Security Deep',
    recordedBalanceGalleons: 28400,
    calculatedBalanceGalleons: 28400,
    balanceGap: 0,
    status: 'Reconciled',
    lastActivity: '1993-10-12 15:40'
  },
  {
    id: 'ACC-883',
    vaultNumber: 'Vault 883',
    holderName: 'Weasleys Wizard Wheezes (Holding)',
    category: 'Commercial',
    vaultLevel: 'Upper Chambers',
    recordedBalanceGalleons: 3200,
    calculatedBalanceGalleons: 3155,
    balanceGap: 45,
    status: 'Discrepancy',
    lastActivity: '1993-10-16 14:02'
  },
  {
    id: 'ACC-999',
    vaultNumber: 'Vault 999 (Unregistered)',
    holderName: 'Morsmordre Holdings',
    category: 'Unknown',
    vaultLevel: 'Unregistered',
    recordedBalanceGalleons: 41250,
    calculatedBalanceGalleons: 0,
    balanceGap: 41250,
    status: 'Under Audit',
    lastActivity: '1993-10-19 23:59'
  },
  // Additional realistic background wizarding accounts
  ...Array.from({ length: 25 }, (_, i) => {
    const idNum = 720 + i;
    const names = [
      'Amos Diggory', 'Cornelius Fudge', 'Garrick Ollivander', 'Madam Rosmerta',
      'Aberforth Dumbledore', 'Bathilda Bagshot', 'Dedalus Diggle', 'Emmeline Vance',
      'Hestia Jones', 'Kingsley Shacklebolt', 'Sturgis Podmore', 'Bilius Weasley Estate',
      'Daily Prophet Holdings', 'Apothecary Slug & Jiggers', 'Madam Malkin Robes',
      'Quality Quidditch Supplies', 'The Leaky Cauldron', 'Borgin & Burkes',
      'Twilfitt & Tatting', 'Eeylops Owl Emporium', 'Magical Menagerie',
      'Gringotts Staff Relief Fund', 'Hogwarts Endowment Trust', 'Barty Crouch Sr.',
      'Sirius Black (Sealed Trust)'
    ];
    const name = names[i] || `Wizarding Trust ${idNum}`;
    const baseBal = 1000 + (i * 730) % 15000;
    return {
      id: `ACC-${idNum}`,
      vaultNumber: `Vault ${idNum}`,
      holderName: name,
      category: i % 4 === 0 ? 'Commercial' : (i % 3 === 0 ? 'Institutional' : 'Personal') as any,
      vaultLevel: i % 5 === 0 ? 'High Security Deep' : 'Upper Chambers' as any,
      recordedBalanceGalleons: baseBal,
      calculatedBalanceGalleons: baseBal,
      balanceGap: 0,
      status: 'Reconciled' as const,
      lastActivity: `1993-10-${10 + (i % 10)} 1${i % 9}:30`
    };
  })
];

export const MOCK_TRANSACTIONS: TransactionRecord[] = [
  // 1. Harry's unrecorded phantom debit
  {
    id: 'TXN-3012',
    timestamp: '1993-10-14 11:18:22',
    sourceVault: 'Vault 687',
    counterparty: 'Shadow Transit Account #9',
    type: 'Transfer',
    amountGalleons: 820,
    sickles: 0,
    knuts: 0,
    status: 'Anomalous',
    referenceHash: '0x820-PHANTOM-DEBIT-687',
    notes: 'Harry Potter balance deficit: Transfer executed without physical vault key counter-sign.',
    isAnomalyCandidate: true,
    anomalyType: 'UNLINKED_DEBIT'
  },
  // 2. Ron's duplicate charge at Weasleys' Wizard Wheezes
  {
    id: 'TXN-8821',
    timestamp: '1993-10-16 14:02:10',
    sourceVault: 'Vault 712',
    counterparty: 'Weasleys Wizard Wheezes',
    type: 'Transfer',
    amountGalleons: 45,
    sickles: 0,
    knuts: 0,
    status: 'Settled',
    referenceHash: '0xWWW-45G-ORD-9021',
    notes: 'Authorized retail purchase for joke shop supplies.',
    isAnomalyCandidate: false,
    anomalyType: 'NONE'
  },
  {
    id: 'TXN-8822',
    timestamp: '1993-10-16 14:02:14',
    sourceVault: 'Vault 712',
    counterparty: 'Weasleys Wizard Wheezes',
    type: 'Transfer',
    amountGalleons: 45,
    sickles: 0,
    knuts: 0,
    status: 'Anomalous',
    referenceHash: '0xWWW-45G-ORD-9021', // Duplicate reference hash!
    notes: 'DUPLICATE RECORD: Identical amount and hash submitted 4 seconds after TXN-8821.',
    isAnomalyCandidate: true,
    anomalyType: 'DUPLICATE'
  },
  // 3. Hagrid's blank amount transaction
  {
    id: 'TXN-5049',
    timestamp: '1993-10-17 09:44:05',
    sourceVault: 'Vault 550',
    counterparty: 'Diagon Magical Menagerie',
    type: 'Transfer',
    amountGalleons: null, // MISSING VALUE
    sickles: 0,
    knuts: 0,
    status: 'Anomalous',
    referenceHash: '0xNULL-AMOUNT-MENAG-550',
    notes: 'MISSING AMOUNT: Transaction marked Settled in ledger but amount field is NULL/empty.',
    isAnomalyCandidate: true,
    anomalyType: 'MISSING_AMOUNT'
  },
  // 4. Clandestine Morsmordre Holdings siphon transfers
  {
    id: 'TXN-9901',
    timestamp: '1993-10-18 23:12:00',
    sourceVault: 'Vault 194',
    counterparty: 'Morsmordre Holdings',
    type: 'Transfer',
    amountGalleons: 5000,
    sickles: 0,
    knuts: 0,
    status: 'Anomalous',
    referenceHash: '0xKNOCKTURN-ROUTING-771',
    notes: 'High-value late-night transfer routed to unregistered Knockturn shell account.',
    isAnomalyCandidate: true,
    anomalyType: 'SHADOW_TRANSFER'
  },
  {
    id: 'TXN-9944',
    timestamp: '1993-10-19 01:45:10',
    sourceVault: 'Vault 999 (Unregistered)',
    counterparty: 'Morsmordre Holdings',
    type: 'Deposit',
    amountGalleons: 820, // Exactly Harry's missing amount!
    sickles: 0,
    knuts: 0,
    status: 'Anomalous',
    referenceHash: '0x820-PHANTOM-DEBIT-687', // Reused Harry's unrecorded transfer hash!
    notes: 'Cross-ledger match: Amount and hash match Harry Potter deficit (TXN-3012).',
    isAnomalyCandidate: true,
    anomalyType: 'SHADOW_TRANSFER'
  },
  // Background normal transactions to reach ~100+ records
  ...Array.from({ length: 95 }, (_, i) => {
    const txnId = `TXN-${4100 + i}`;
    const day = 10 + (i % 10);
    const hour = String(8 + (i % 12)).padStart(2, '0');
    const min = String((i * 7) % 60).padStart(2, '0');
    const vaults = ['Vault 101', 'Vault 204', 'Vault 322', 'Vault 411', 'Vault 720', 'Vault 725'];
    const counterparties = [
      'Gringotts Central Clearing', 'Hogwarts Supplies Trust', 'Daily Prophet Subscriptions',
      'Ministry of Magic Licensing', 'St. Mungo Hospital Fund', 'Borgin & Burkes',
      'The Three Broomsticks', 'Madam Malkin Robes', 'Flourish & Blotts'
    ];
    const amount = 10 + (i * 37) % 950;
    return {
      id: txnId,
      timestamp: `1993-10-${day} ${hour}:${min}:00`,
      sourceVault: vaults[i % vaults.length],
      counterparty: counterparties[i % counterparties.length],
      type: (i % 5 === 0 ? 'Deposit' : (i % 7 === 0 ? 'Withdrawal' : 'Transfer')) as any,
      amountGalleons: amount,
      sickles: (i * 3) % 17,
      knuts: (i * 5) % 29,
      status: 'Settled' as const,
      referenceHash: `0xREF-${txnId}-${i * 91}`,
      notes: 'Standard verified ledger settlement slip.'
    };
  })
];

export const MOCK_LOANS: LoanRecord[] = [
  {
    id: 'LN-101',
    borrower: 'Fred & George Weasley (Joke Shop Expansion)',
    vaultId: 'Vault 883',
    principalGalleons: 500,
    claimedRepaymentGalleons: 500,
    transactionRef: 'TXN-8821',
    verificationStatus: 'Verified',
    settlementDate: '1993-10-20',
    discrepancyGalleons: 0
  },
  {
    id: 'LN-102',
    borrower: 'Borgin & Burkes Knockturn Acquisitions',
    vaultId: 'Vault 730',
    principalGalleons: 3500,
    claimedRepaymentGalleons: 3500,
    transactionRef: 'TXN-9999-FAKE',
    verificationStatus: 'Reference Not Found',
    settlementDate: '1993-10-20',
    discrepancyGalleons: 3500
  },
  {
    id: 'LN-103',
    borrower: 'Madam Rosmerta (Hogsmeade Cellar Expansion)',
    vaultId: 'Vault 723',
    principalGalleons: 800,
    claimedRepaymentGalleons: 800,
    transactionRef: 'TXN-4115',
    verificationStatus: 'Verified',
    settlementDate: '1993-10-22',
    discrepancyGalleons: 0
  },
  {
    id: 'LN-104',
    borrower: 'Morsmordre Agricultural Syndicate',
    vaultId: 'Vault 999 (Unregistered)',
    principalGalleons: 12000,
    claimedRepaymentGalleons: 12000,
    transactionRef: 'TXN-GHOST-REPAY',
    verificationStatus: 'Unverified Claim',
    settlementDate: '1993-10-20',
    discrepancyGalleons: 12000
  },
  // Additional background loans
  ...Array.from({ length: 25 }, (_, i) => {
    const id = `LN-${200 + i}`;
    const borrower = `Merchant Guild Entity #${i + 1}`;
    const principal = 200 + (i * 150) % 2000;
    const isUnverified = i % 6 === 0;
    return {
      id,
      borrower,
      vaultId: `Vault ${730 + i}`,
      principalGalleons: principal,
      claimedRepaymentGalleons: principal,
      transactionRef: isUnverified ? `TXN-MISSING-${i}` : `TXN-41${10 + i}`,
      verificationStatus: isUnverified ? ('Unverified Claim' as const) : ('Verified' as const),
      settlementDate: '1993-10-25',
      discrepancyGalleons: isUnverified ? principal : 0
    };
  })
];

// Helper to export dataset as CSV
export function exportToCSV(datasetName: string, data: any[]): void {
  if (!data || data.length === 0) return;
  const headers = Object.keys(data[0]);
  const rows = data.map(obj => 
    headers.map(header => {
      const val = obj[header];
      if (val === null || val === undefined) return '""';
      const escaped = String(val).replace(/"/g, '""');
      return `"${escaped}"`;
    }).join(',')
  );
  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `gringotts_${datasetName}_prototype.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
