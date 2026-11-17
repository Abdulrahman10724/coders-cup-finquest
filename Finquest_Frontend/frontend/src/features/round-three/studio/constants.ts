/**
 * Centralized mock data for Round 3 of "FinQuest: The Gringotts Chronicles"
 * Replace placeholder asset values or clue texts below as needed.
 */

export interface BorrowerRecord {
  slug: string;
  initials: string;
  avatarBg: string;
  avatarBorder: string;
  avatarText: string;
  name: string;
  company: string;
  tone: string;
  amount: string;
  status: string;
  summaryText: string;
  letter: string[];
  responses: [string, string, string];
  questions: [string, string, string, string, string];
}

export interface AssetClue {
  id: string;
  code: string;
  title: string;
  sealedDescription: string;
  unsealedPlaceholder: string;
}

export interface AssetRecord {
  slug: string;
  numberLabel: string;
  statusBadge: string;
  name: string;
  cardDescription: string;
  bookValue: string;
  offer: string;
  imageUrl: string;
  // Detailed Screen 5 Investigation Record fields
  refLine: string;
  tag: string;
  vaultLocation: string;
  distressedDiscount: string;
  category: string;
  netProceeds: string;
  origin: string;
  collateralStatus: string;
  settlement: string;
  description: string;
  fullWidthSpecs: {
    purityAndWeight: string;
    marketSpread: string;
    settlementSpeed: string;
    regulatoryClearance: string;
  };
  clues: [AssetClue, AssetClue, AssetClue];
}

export const IMAGES = {
  gringottsNightAlley: '/round-3/gringotts_night_alley_1794599135528.jpg',
  trackBorrowerRecovery: '/round-3/track_borrower_recovery_1794599137508.jpg',
  trackAssetLiquidation: '/round-3/track_asset_liquidation_1794599138438.jpg',
  trackStrategyFinalization: '/round-3/track_strategy_finalization_1794599140342.jpg',
  assetSilverBullion: '/round-3/asset_silver_bullion_1794599138447.jpg',
};

export const DEFAULT_BORROWER_RESPONSES: [string, string, string] = [
  'I understand. We should look for an arrangement the atelier can actually keep.',
  'Before any terms, I need a clear picture of what the atelier can pay.',
  'Gringotts needs a commitment. Leaving the balance open is no longer possible.',
];

export const DEFAULT_BORROWER_QUESTIONS: [string, string, string, string, string] = [
  'Are you expecting any payments or incoming revenue in the coming weeks?',
  'Are there any major expenses or financial obligations approaching?',
  'Could you explain what has affected your ability to meet the repayment schedule?',
  'Are there any assets or resources that could support a repayment arrangement?',
  'What repayment arrangement do you believe you could realistically maintain?',
];

export const DEFAULT_ASSET_CLUES: [AssetClue, AssetClue, AssetClue] = [
  {
    id: 'clue-01',
    code: 'CLUE 01',
    title: 'OWNERSHIP & LEGAL RECORD',
    sealedDescription:
      'Classified under Gringotts Bank Security Protocol IV. Investigation required to inspect deeds and registry records.',
    unsealedPlaceholder: '[PLACEHOLDER CLUE TEXT]',
  },
  {
    id: 'clue-02',
    code: 'CLUE 02',
    title: 'MARKET INTELLIGENCE',
    sealedDescription:
      'Diagon Alley and European merchant demand metrics sealed pending investigator audit.',
    unsealedPlaceholder: '[PLACEHOLDER CLUE TEXT]',
  },
  {
    id: 'clue-03',
    code: 'CLUE 03',
    title: 'FINANCIAL HISTORY',
    sealedDescription:
      'Recurring cash flow yields and maintenance overhead records restricted.',
    unsealedPlaceholder: '[PLACEHOLDER CLUE TEXT]',
  },
];

export const BORROWERS: BorrowerRecord[] = [
  {
    slug: 'elara-vance',
    initials: 'EV',
    avatarBg: 'bg-[#2a2218]',
    avatarBorder: 'border-[#c8a253]/60',
    avatarText: 'text-[#e5c378]',
    name: 'Elara Vance',
    company: 'Silverleaf Enchanted Looms',
    tone: 'Diplomatic and measured',
    amount: '80,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Emergency Treasury, Gringotts,',
      'Silverleaf Enchanted Looms has met every clearing for nineteen years. Fifteen days after you disbursed our loan, the Robe Guild still has not released the payment for the finished silverthread order.',
      'The looms are not idle by choice. A silk deposit sits with the filament merchant, and racks of finished cloth are waiting on a buyer who will not damage the weave.',
      'I will come to the desk and speak plainly. I will sign only what can be paid from money that is truly in hand.',
      'Elara Vance, Silverleaf Enchanted Looms',
    ],
    responses: DEFAULT_BORROWER_RESPONSES,
    questions: DEFAULT_BORROWER_QUESTIONS,
  },
  {
    slug: 'rowan-thorne',
    initials: 'RT',
    avatarBg: 'bg-[#1f2922]',
    avatarBorder: 'border-[#5c9e73]/50',
    avatarText: 'text-[#8fd1a6]',
    name: 'Rowan Thorne',
    company: 'Thorne Deep-Delve Mining',
    tone: 'Sincere and operational',
    amount: '64,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Gringotts recovery desk,',
      'Thorne Deep-Delve hit water in the Lower Seam. Fifteen days after your disbursement, the ore is still underground and the assay office has not paid for the last clean shipment.',
      'The pumps need repair before the seam can be worked. The processing equipment on the upper terrace is standing idle.',
      'I will not spin a yield I have not assayed.',
      'Rowan Thorne',
    ],
    responses: DEFAULT_BORROWER_RESPONSES,
    questions: DEFAULT_BORROWER_QUESTIONS,
  },
  {
    slug: 'mira-selwyn',
    initials: 'MS',
    avatarBg: 'bg-[#251f2d]',
    avatarBorder: 'border-[#9c7ec7]/50',
    avatarText: 'text-[#c4aee6]',
    name: 'Mira Selwyn',
    company: 'Selwyn Apothecary & Botanicals',
    tone: 'Practical and seasonal',
    amount: '95,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the counting house,',
      'Selwyn Apothecary does not fail in winter. It goes quiet. Fifteen days after your loan, we are in the lean months: the stillroom is full, the market square is not.',
      'Winter storage for the tinctures has to be paid or the stock spoils. Spring will sell what winter cannot.',
      'Mira Selwyn',
    ],
    responses: DEFAULT_BORROWER_RESPONSES,
    questions: DEFAULT_BORROWER_QUESTIONS,
  },
  {
    slug: 'cassian-vane',
    initials: 'CV',
    avatarBg: 'bg-[#1c2630]',
    avatarBorder: 'border-[#6395b8]/50',
    avatarText: 'text-[#97c4e6]',
    name: 'Cassian Vane',
    company: 'Vane Astrolabe & Chrono-Glass',
    tone: 'Precise and reserved',
    amount: '120,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Emergency Treasury,',
      'Vane Astrolabe & Chrono-Glass is owed on a finished instrument. Fifteen days after your disbursement, that customer\'s invoice is still open.',
      'Precision components for the next case have already been ordered. A research institution has asked after a second instrument, but that buyer has not paid either.',
      'I deal in measurements. I will not offer you a rounded hope.',
      'Cassian Vane',
    ],
    responses: DEFAULT_BORROWER_RESPONSES,
    questions: DEFAULT_BORROWER_QUESTIONS,
  },
  {
    slug: 'lyra-pendelton',
    initials: 'LP',
    avatarBg: 'bg-[#2d211b]',
    avatarBorder: 'border-[#c9835b]/50',
    avatarText: 'text-[#ebb08d]',
    name: 'Lyra Pendelton',
    company: 'Pendelton Precision Horology',
    tone: 'Charming and persuasive',
    amount: '70,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To my friends at the recovery desk,',
      'Pendelton Precision Horology has a delivery on the bench and a patron who pays when the watch is in their hand. Fifteen days after your disbursement, that delivery date is close and the machinery that keeps our tolerances is due for replacement.',
      'Finished watches sit in the cabinet. Please insist on a number rather than a smile.',
      'Lyra Pendelton',
    ],
    responses: DEFAULT_BORROWER_RESPONSES,
    questions: DEFAULT_BORROWER_QUESTIONS,
  },
  {
    slug: 'dorian-blackwood',
    initials: 'DB',
    avatarBg: 'bg-[#26231d]',
    avatarBorder: 'border-[#a3977e]/50',
    avatarText: 'text-[#d4c8b0]',
    name: 'Dorian Blackwood',
    company: 'Blackwood Alchemical Freight',
    tone: 'Evasive and practiced',
    amount: '110,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the recovery clerks,',
      'Blackwood Alchemical Freight moves valuable cargo and, on the books, a great deal of revenue. Fifteen days after your disbursement, much of that revenue is my own coin walking from one ledger to another.',
      'A client on Hallow Street owes a real carriage. Suppliers are less patient than the books. The carts also need repair.',
      'Dorian Blackwood',
    ],
    responses: DEFAULT_BORROWER_RESPONSES,
    questions: DEFAULT_BORROWER_QUESTIONS,
  },
];

// The 5 borrower names listed under BORROWER RECOVERY · INCOMPLETE on Screen 1
export const DASHBOARD_FIVE_BORROWER_NAMES = [
  'Elara Vance',
  'Rowan Thorne',
  'Mira Selwyn',
  'Cassian Vane',
  'Lyra Pendelton',
];

export const ASSETS: AssetRecord[] = [
  {
    slug: 'goblin-forged-silver-bullion',
    numberLabel: 'ASSET 01',
    statusBadge: 'UNSOLD',
    name: 'Goblin-Forged Silver Bullion',
    cardDescription:
      'Pure goblin silver alloyed with ancient warding spells; certified standard banking reserve ingots.',
    bookValue: '200 G',
    offer: '185 G',
    imageUrl: IMAGES.assetSilverBullion,
    refLine: 'Ref. GBC-AIR-SILVERBU-200 · Status: SEALED · File copy — vault audit',
    tag: 'Instant Settlement',
    vaultLocation: 'Central Reserve Deep Vault A-1',
    distressedDiscount: '-15 G (7.5% discount)',
    category: 'Collectibles',
    netProceeds: '+185 G',
    origin: 'Cast 1921 · Gringotts Subterranean Foundry',
    collateralStatus: 'Tier-1 Sovereign Bullion',
    settlement: 'Instant (Turn 0 Gold)',
    description:
      'Pure goblin silver alloyed with ancient warding spells that repel tarnish and magical transmutation. Certified standard banking reserve ingots accepted across all European magical financial houses.',
    fullWidthSpecs: {
      purityAndWeight: '99.9% Fine Goblin Silver (500 oz)',
      marketSpread: 'Tightest Bid-Ask in Diagon Alley (7.5%)',
      settlementSpeed: 'Instant Cash Conversion (Turn 0)',
      regulatoryClearance: 'Pre-cleared Banking Reserve',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-02',
    numberLabel: 'ASSET 02',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 02]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 02]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.trackAssetLiquidation,
    refLine: 'Ref. GBC-AIR-ASSET02-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-03',
    numberLabel: 'ASSET 03',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 03]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 03]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.trackBorrowerRecovery,
    refLine: 'Ref. GBC-AIR-ASSET03-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-04',
    numberLabel: 'ASSET 04',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 04]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 04]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.trackStrategyFinalization,
    refLine: 'Ref. GBC-AIR-ASSET04-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-05',
    numberLabel: 'ASSET 05',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 05]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 05]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.assetSilverBullion,
    refLine: 'Ref. GBC-AIR-ASSET05-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-06',
    numberLabel: 'ASSET 06',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 06]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 06]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.trackAssetLiquidation,
    refLine: 'Ref. GBC-AIR-ASSET06-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-07',
    numberLabel: 'ASSET 07',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 07]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 07]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.trackBorrowerRecovery,
    refLine: 'Ref. GBC-AIR-ASSET07-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
  {
    slug: 'placeholder-asset-08',
    numberLabel: 'ASSET 08',
    statusBadge: 'UNSOLD',
    name: '[PLACEHOLDER ASSET 08]',
    cardDescription: '[PLACEHOLDER ONE-LINE DESCRIPTION FOR ASSET 08]',
    bookValue: '___ G',
    offer: '___ G',
    imageUrl: IMAGES.trackStrategyFinalization,
    refLine: 'Ref. GBC-AIR-ASSET08-000 · Status: SEALED · File copy — vault audit',
    tag: '[PLACEHOLDER TAG]',
    vaultLocation: '[PLACEHOLDER VAULT LOCATION]',
    distressedDiscount: '[PLACEHOLDER DISCOUNT]',
    category: '[PLACEHOLDER CATEGORY]',
    netProceeds: '[PLACEHOLDER NET PROCEEDS]',
    origin: '[PLACEHOLDER ORIGIN]',
    collateralStatus: '[PLACEHOLDER COLLATERAL STATUS]',
    settlement: '[PLACEHOLDER SETTLEMENT]',
    description:
      '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
    fullWidthSpecs: {
      purityAndWeight: '[PLACEHOLDER SPEC 1]',
      marketSpread: '[PLACEHOLDER SPEC 2]',
      settlementSpeed: '[PLACEHOLDER SPEC 3]',
      regulatoryClearance: '[PLACEHOLDER SPEC 4]',
    },
    clues: DEFAULT_ASSET_CLUES,
  },
];

// ============================================================================
// ROUND 3 DASHBOARD REDESIGN CONSTANTS (Added for presentation layer)
// ============================================================================

export const TEAM_NAME = 'DELEGATION VII · HOUSE OF BLACKVAULT';

export const DAILY_PROPHET_HEADLINES: string[] = [
  'Long queues at the Diagon Alley branch as depositors demand immediate specie settlement…',
  'Goblins call an emergency council in the subterranean counting house over statutory reserve ratios…',
  'Ministry of Magic Department of Magical Commerce monitors Galleon liquidity across British vaults…',
  'Distressed sovereign bullion and heirloom collateral scheduled for immediate chamber auction…',
  'Senior Credit Recovery Envoys dispatched to collect overdue merchant facilities before midnight…',
];

// 45 minutes from initial session load (in milliseconds)
export const DEFAULT_CRISIS_DURATION_MS = 45 * 60 * 1000;

// Placeholder deadline timestamp constant (initialized dynamically on session start if needed)
export const PLACEHOLDER_CRISIS_DEADLINE_OFFSET_MS = DEFAULT_CRISIS_DURATION_MS;

// ============================================================================
// ROUND 3 GAME MAIN-MENU CONSTANTS
// ============================================================================

// 18 minutes 18 seconds (1,098,000 ms) single deadline constant for "18:18 until vault default"
export const ROUND3_DEADLINE_DURATION_MS = (18 * 60 + 18) * 1000;
export const ROUND3_DEADLINE_TIMESTAMP = Date.now() + ROUND3_DEADLINE_DURATION_MS;

export const ROUND3_MENU_BACKGROUNDS = {
  hub: '/images/round3/hub.webp',
  borrowers: '/images/round3/borrowers.webp',
  auction: '/images/round3/auction.webp',
  vault: '/images/round3/vault.webp',
} as const;

export const ROUND3_STATION_DESCRIPTIONS = {
  borrowers:
    'Open each correspondence file, question the borrower, and settle a recovery plan.',
  auction:
    'Inspect vault holdings, unlock confidential hints, and execute distressed sales.',
  vault:
    'Certify recovered reserves and seal the final emergency treasury ledger.',
} as const;

export const REQUIRED_BORROWERS = 6;
/**
 * Assets a team must sell before Final Treasury Submission unlocks. The backend
 * accepts 1–3; the competition requires the full three.
 */
export const REQUIRED_ASSET_SALES = 3;
export const MAX_ASSET_SALES = 3;
export const ROUND3_OPENING_RESERVES = 0;
export const ROUND3_TARGET_RESERVES = 800;



