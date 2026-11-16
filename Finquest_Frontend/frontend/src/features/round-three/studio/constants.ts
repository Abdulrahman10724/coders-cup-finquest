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
    company: 'Vance Atelier & Archive',
    tone: 'Diplomatic and measured',
    amount: '80,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Office of the Chief Curator, Gringotts Credit Recovery Division,',
      'I write in immediate response to the emergency treasury notice delivered by owl this morning regarding our outstanding credit facility of 80,000 Galleons.',
      'Vance Atelier & Archive has honored every covenant with Gringotts for nineteen years. The recent delay in our quarterly settlement stems not from insolvency, but from the temporary freeze on continental ministry archival disbursements following the Autumn Clearing.',
      'Our restoration commissions for the International Confederation remain fully contracted, and our vault collateral of catalogued runic manuscripts remains untouched. However, demanding full immediate liquidation of our working capital this week would force us to halt three active restoration contracts just days before their milestone certification.',
      'We are prepared to discuss an expedited settlement structure that delivers immediate gold to your reserve desk while preserving the operational continuity of the Atelier. I await your counsel on how we may proceed sensibly.',
      'Respectfully yours,',
      'Elara Vance — Principal Archivist, Vance Atelier & Archive',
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
    company: 'Thorne Excavation Company',
    tone: 'Sincere and operational',
    amount: '64,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Gringotts Credit Recovery Division,',
      'I received your urgent demand regarding the 64,000 G equipment and deep-shaft credit line held by Thorne Excavation Company.',
      'I will speak plainly: our northern quarry crews hit a flooded basalt seam three weeks ago, which delayed our primary ore shipment to the foundry. The silver-vein timber and heavy warding rigs are intact, and the pumps have already cleared the lower galleries.',
      'If Gringotts calls the entire 64,000 G note today, I cannot pay my ward-engineers or move the refined ore sitting at the railhead. Give us a workable bridge or partial cash release, and you will see real bullion arriving at the counting house.',
      'Yours sincerely,',
      'Rowan Thorne — Managing Overseer, Thorne Excavation Company',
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
    company: 'Selwyn Glassworks',
    tone: 'Proud and composed',
    amount: '95,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Senior Recovery Officer, Gringotts Emergency Treasury,',
      'Selwyn Glassworks acknowledges receipt of your dispatch concerning our 95,000 G kiln expansion facility.',
      'For three generations, Selwyn optical phials and alchemical vessels have supplied every major apothecary in Britain. Our furnaces operate at full capacity, and our order book is subscribed through the coming solstice.',
      'While we recognize the extraordinary reserve pressures currently facing the Bank, an abrupt recall of our entire facility is neither customary nor commercially sound. We are nonetheless willing to examine an early principal remittance on terms befitting our standing.',
      'Faithfully,',
      'Mira Selwyn — Mistress of the Guild, Selwyn Glassworks',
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
    company: 'Vane & Meridian Factors',
    tone: 'Analytical and commercial',
    amount: '120,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Emergency Treasury Intervention Desk, Gringotts,',
      'We have reviewed your notice regarding the 120,000 G commercial trade paper facility extended to Vane & Meridian Factors.',
      'As merchant factors, our liquidity is deployed across thirty-day and sixty-day bills of exchange underwritten by port authorities. Calling the facility prior to maturity creates a mismatch between our clearing receivables and your immediate vault requirements.',
      'If the Treasury requires immediate Turn 0 specie to shore up statutory reserves, we can discount a portion of our prime merchant paper immediately, provided the Bank offers a rational settlement adjustment on the remaining balance.',
      'Yours in commerce,',
      'Cassian Vane — Senior Partner, Vane & Meridian Factors',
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
    company: 'Pendelton Skyroute',
    tone: 'Confident and persuasive',
    amount: '70,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Gringotts Credit Recovery Division,',
      'Your courier caught me just as our flagship charter fleet returned from the Nordic trade corridor. I have your notice regarding the 70,000 G fleet modernization loan in hand.',
      'Pendelton Skyroute is enjoying its highest freight volume in five seasons. Our cash flow is brisk, though a significant tranche is currently earmarked for winter charter deposits that lock in next quarter’s guaranteed revenue.',
      'Let us structure a swift, mutually advantageous settlement that puts immediate gold into your vaults today without grounding our most profitable routes.',
      'Warm regards,',
      'Lyra Pendelton — Director, Pendelton Skyroute',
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
    company: 'Blackwood Conservatory',
    tone: 'Diplomatic and evasive',
    amount: '110,000 G',
    status: 'Unopened',
    summaryText: 'Correspondence has not been opened.',
    letter: [
      'To the Esteemed Directorate of Gringotts Emergency Treasury,',
      'I trust this correspondence finds the Directorate in steadfast spirits despite the regrettable rumours circulating through the Alley regarding reserve balances.',
      'Concerning the 110,000 G endowment and botanical estate facility held by the Blackwood Conservatory: as you are doubtless aware, rare specimen valuations and seasonal patronage disbursements follow a delicate calendar that resists hurried accounting.',
      'We are, of course, wholly sympathetic to the Bank’s desire for liquidity and remain open to discussing how the Conservatory might assist in due course.',
      'With highest consideration,',
      'Dorian Blackwood — Warden, Blackwood Conservatory',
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
/** Minimum sales required to complete the asset desk (backend enforces 1–3). */
export const REQUIRED_ASSET_SALES = 1;
export const MAX_ASSET_SALES = 3;
export const ROUND3_OPENING_RESERVES = 0;
export const ROUND3_TARGET_RESERVES = 800;



