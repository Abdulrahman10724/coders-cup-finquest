/**
 * Investigation Dossier Evidence Data for Round 3 (/round-3/assets/:slug)
 *
 * Lot 01 ("goblin-forged-silver-bullion") uses the complete factual specification.
 * Lots 02 to 10 use "[PLACEHOLDER …]" copy with distinct numerical trade-offs
 * (varying effectiveProceeds vs catalogue offer, operationalImpact, annualIncome,
 * annualUpkeep, demand curves, buyers, and spreadPct).
 * Replace any "[PLACEHOLDER …]" string or number marked with // PLACEHOLDER below.
 */

export type InvestigationFolderId = 'ownership' | 'market' | 'financial';

export type Investigation = {
  slug: string;
  ref: string;
  hotspots: { x: number; y: number; text: string }[];
  ownership: {
    timeline: { year: string; text: string }[];
    liens: string;
    coOwners: string;
    effectiveProceeds: number;
    irrelevant: string;
    extra: { label: string; value: string }[];
    notes: [string, string];
  };
  market: {
    demand: number[]; // 6 monthly values
    buyers: number;
    spreadPct: number;
    trend: string;
    irrelevant: string;
    enquiries: { who: string; qty: string; month: string }[];
    notes: [string, string];
  };
  financial: {
    annualIncome: number;
    annualUpkeep: number;
    operationalRole: string;
    operationalImpact: number;
    irrelevant: string;
    extra: { label: string; value: string }[];
    notes: [string, string];
  };
};

export const GENERIC_FOLDER_TEASERS: Record<InvestigationFolderId, string> = {
  ownership:
    'Custody ledger, registered encumbrances, co-ownership covenants, and net clearing proceeds.',
  market:
    'Six-month merchant inquiry volume, active counter-party count, and current bid-ask spread.',
  financial:
    'Annual treasury yield, vault upkeep expenditure, and internal reserve collateral allocation.',
};

export const ASSET_INVESTIGATIONS: Investigation[] = [
  // =========================================================================
  // LOT 01 — GOBLIN-FORGED SILVER BULLION (Full sample content)
  // =========================================================================
  {
    slug: 'goblin-forged-silver-bullion',
    ref: 'GBC-AIR-SILVERBU-200',
    hotspots: [
      {
        x: 30,
        y: 35,
        text: 'Warding runes are cut into the upper face of the ingots.',
      },
      {
        x: 65,
        y: 60,
        text: 'Foundry stamp: cast 1921, Gringotts Subterranean Foundry.',
      },
      {
        x: 50,
        y: 80,
        text: 'Stacked in standard reserve bar sizes.',
      },
    ],
    ownership: {
      timeline: [
        { year: '1921', text: 'Cast at the Gringotts Subterranean Foundry' },
        { year: '1947', text: 'Deposited as sovereign reserve stock' },
        { year: '1998', text: 'Re-assayed and re-certified, purity confirmed' },
        { year: 'Now', text: 'Held in Central Reserve Deep Vault A-1' },
      ],
      liens: 'None registered',
      coOwners: 'None',
      effectiveProceeds: 185,
      irrelevant: "The foundry master's commemorative mark appears on every bar.",
      extra: [
        { label: 'Registry reference', value: 'REG-1921-0447' },
        { label: 'Custodian', value: 'Deep Vault Division' },
        { label: 'Last audit', value: '1998 re-assay' },
        { label: 'Insurance cover', value: 'Standard reserve cover' },
      ],
      notes: [
        'The bars were cast in 1921 and have remained in Gringotts custody since their 1947 deposit as sovereign reserve stock. A re-assay in 1998 confirmed the recorded purity; no change of holder is recorded since.',
        'No liens are registered and there are no co-owners. If sold, the effective proceeds are 185 G, the same as the catalogue offer.',
      ],
    },
    market: {
      demand: [4, 5, 5, 6, 7, 7],
      buyers: 4,
      spreadPct: 7.5,
      trend: 'Steady, small upward drift',
      irrelevant: "A rumor of a collectors' fair next spring.",
      enquiries: [
        { who: 'A Diagon Alley merchant house', qty: '40 bars', month: 'Last month' },
        { who: 'A continental bullion trader', qty: '25 bars', month: 'Two months ago' },
        { who: 'A private collector', qty: '5 bars', month: 'Four months ago' },
      ],
      notes: [
        'Recorded enquiries for standard reserve bars rose from 4 six months ago to 7 in the latest month, and the last two months are level.',
        'Four buyers currently hold open interest. The bid-ask spread is 7.5% and the price trend is recorded as a steady, small upward drift.',
      ],
    },
    financial: {
      annualIncome: 0,
      annualUpkeep: 6,
      operationalRole: 'Counted as Tier-1 collateral behind two standing credit lines.',
      operationalImpact: 120,
      irrelevant: 'Insurance premium was reduced in 1998.',
      extra: [
        { label: 'Handling cost per audit', value: '2 G' },
        { label: 'Insurance premium', value: 'Reduced in 1998' },
        { label: 'Storage allocation', value: 'Shared deep vault space' },
        { label: 'Last cost review', value: 'Previous quarter' },
      ],
      notes: [
        'The bars produce no annual income. Annual upkeep is recorded at 6 G.',
        'The bars are counted as Tier-1 collateral behind two standing credit lines. Removing them from the vault would reduce borrowing capacity by 120 G.',
      ],
    },
  },

  // =========================================================================
  // LOT 02 — [PLACEHOLDER ASSET 02]
  // Profile: Clean title, zero operational impact, high upkeep drain (18 G/yr),
  // full 140 G effective proceeds matching offer.
  // =========================================================================
  {
    slug: 'placeholder-asset-02',
    ref: 'GBC-AIR-ASSET02-160', // PLACEHOLDER ref
    hotspots: [
      {
        x: 32,
        y: 38,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 02 surface detail observation.]', // PLACEHOLDER
      },
      {
        x: 68,
        y: 55,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 02 maker mark or seal observation.]', // PLACEHOLDER
      },
      {
        x: 48,
        y: 76,
        text: '[PLACEHOLDER HOTSPOT 3 — Lot 02 casing or mount observation.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1934', text: '[PLACEHOLDER — Initial acquisition into vault custody]' }, // PLACEHOLDER
        { year: '1971', text: '[PLACEHOLDER — Transferred to secondary storage wing]' }, // PLACEHOLDER
        { year: '2009', text: '[PLACEHOLDER — Title deed consolidated under Bank name]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Stored in Vault B-4]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 140, // PLACEHOLDER (matches 140 G catalogue offer)
      irrelevant: '[PLACEHOLDER RED HERRING — Original wooden crate is stored in the annex.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1934-0112]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Secondary Storage Wing]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 2009 consolidation]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — General vault policy]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Acquired into vault custody in 1934, moved to the secondary storage wing in 1971, and consolidated under the Bank name in 2009; currently stored in Vault B-4.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered and there are no co-owners. If sold, the effective proceeds are 140 G, matching the 140 G catalogue offer.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [6, 6, 5, 6, 5, 6], // PLACEHOLDER 6 monthly values
      buyers: 3, // PLACEHOLDER
      spreadPct: 12.5, // PLACEHOLDER
      trend: '[PLACEHOLDER — Flat seasonal volume]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Featured in an old guild monograph.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Regional apothecary syndicate]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Diagon Alley factor]',
          qty: '[PLACEHOLDER — Partial lot]',
          month: '[PLACEHOLDER — Three months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Estate archivist]',
          qty: '[PLACEHOLDER — Inspection only]',
          month: '[PLACEHOLDER — Five months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Monthly enquiries fluctuated between 5 and 6 over the six-month period, starting at 6 six months ago and recording 6 in the latest month.]', // PLACEHOLDER
        '[PLACEHOLDER — Three buyers currently hold open interest. The bid-ask spread is 12.5% and the price trend is recorded as flat seasonal volume.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 0, // PLACEHOLDER
      annualUpkeep: 18, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Unassigned surplus holding in storage.]', // PLACEHOLDER
      operationalImpact: 0, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Inventory tag was re-inked last winter.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 3 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Standard tier]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Warded chamber B-4]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Last autumn]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — This holding produces 0 G in annual income while annual upkeep is recorded at 18 G.]', // PLACEHOLDER
        '[PLACEHOLDER — Listed as an unassigned surplus holding in storage. Removing it from the vault carries an operational impact of 0 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 03 — [PLACEHOLDER ASSET 03]
  // Profile: Catalogue offer is 210 G, but a registered guild lien deducts 65 G
  // at settlement, leaving only 145 G effective proceeds.
  // =========================================================================
  {
    slug: 'placeholder-asset-03',
    ref: 'GBC-AIR-ASSET03-240', // PLACEHOLDER ref
    hotspots: [
      {
        x: 28,
        y: 42,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 03 inscription detail.]', // PLACEHOLDER
      },
      {
        x: 64,
        y: 62,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 03 secondary registry ribbon.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1952', text: '[PLACEHOLDER — Pledged under merchant guild covenant]' }, // PLACEHOLDER
        { year: '1988', text: '[PLACEHOLDER — Partial lien recorded by port authority]' }, // PLACEHOLDER
        { year: '2016', text: '[PLACEHOLDER — Custody assumed by Gringotts recovery desk]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Held under dual-key protocol]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — 65 G senior clearing lien payable upon sale]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 145, // PLACEHOLDER (65 G lower than the 210 G catalogue offer)
      irrelevant: '[PLACEHOLDER RED HERRING — Signed in green archival ink by a retired clerk.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1952-0889]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Recovery Custody Desk]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 2016 transfer audit]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Dual-key indemnity]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Pledged in 1952 under a merchant guild covenant, encumbered in 1988 by a port authority lien, and transferred to Gringotts recovery custody in 2016.]', // PLACEHOLDER
        '[PLACEHOLDER — No co-owners are listed, but a 65 G senior clearing lien is payable upon sale. After settling the lien against the 210 G offer, effective proceeds are 145 G.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [5, 6, 7, 7, 8, 8], // PLACEHOLDER
      buyers: 5, // PLACEHOLDER
      spreadPct: 12.5, // PLACEHOLDER
      trend: '[PLACEHOLDER — Rising merchant interest]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — A Vienna broker inquired about display rights.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Bristol port clearing house]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — This month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Continental trade house]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Private guild buyer]',
          qty: '[PLACEHOLDER — Half lot]',
          month: '[PLACEHOLDER — Three months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Recorded enquiries increased from 5 six months ago to 8 in the latest two months.]', // PLACEHOLDER
        '[PLACEHOLDER — Five buyers currently hold open interest. The bid-ask spread is 12.5% and the price trend is recorded as rising merchant interest.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 8, // PLACEHOLDER
      annualUpkeep: 10, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Held in general custody; no active reserve pledge.]', // PLACEHOLDER
      operationalImpact: 15, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Vault lock was lubricated in March.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 2 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Fixed annual rate]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Dual-key locker]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Previous winter]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The asset generates 8 G in annual income while annual upkeep is recorded at 10 G.]', // PLACEHOLDER
        '[PLACEHOLDER — Held in general custody with no active reserve pledge. Removing it from the vault carries a recorded operational impact of 15 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 04 — [PLACEHOLDER ASSET 04]
  // Profile: Modest catalogue offer (125 G), clear title (125 G effective proceeds),
  // zero operational impact, zero income, moderate upkeep (9 G/yr).
  // =========================================================================
  {
    slug: 'placeholder-asset-04',
    ref: 'GBC-AIR-ASSET04-150', // PLACEHOLDER ref
    hotspots: [
      {
        x: 35,
        y: 33,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 04 hallmark observation.]', // PLACEHOLDER
      },
      {
        x: 62,
        y: 58,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 04 clasp and hinge condition.]', // PLACEHOLDER
      },
      {
        x: 46,
        y: 78,
        text: '[PLACEHOLDER HOTSPOT 3 — Lot 04 base numbering plate.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1960', text: '[PLACEHOLDER — Acquired from private estate settlement]' }, // PLACEHOLDER
        { year: '1994', text: '[PLACEHOLDER — Catalogued in non-core vault annex]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Cleared for immediate disposal]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 125, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Accompanied by an undated velvet pouch.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1960-0304]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Annex Vault Division]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 1994 annex review]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Standard annex cover]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Acquired from a private estate settlement in 1960 and catalogued in the non-core vault annex in 1994.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered and there are no co-owners. If sold, the effective proceeds are 125 G, matching the 125 G catalogue offer.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [3, 4, 4, 5, 5, 5], // PLACEHOLDER
      buyers: 3, // PLACEHOLDER
      spreadPct: 16.7, // PLACEHOLDER
      trend: '[PLACEHOLDER — Stable niche demand]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Mentioned in a quarterly auction circular.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Specialist antiquities dealer]',
          qty: '[PLACEHOLDER — 1 unit]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Diagon Alley pawnbroker]',
          qty: '[PLACEHOLDER — 1 unit]',
          month: '[PLACEHOLDER — Two months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Private estate agent]',
          qty: '[PLACEHOLDER — Valuation query]',
          month: '[PLACEHOLDER — Five months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Monthly enquiries moved from 3 six months ago to 5 across each of the most recent three months.]', // PLACEHOLDER
        '[PLACEHOLDER — Three buyers currently hold open interest. The bid-ask spread is 16.7% and the price trend is recorded as stable niche demand.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 0, // PLACEHOLDER
      annualUpkeep: 9, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — No active banking or collateral function.]', // PLACEHOLDER
      operationalImpact: 0, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Stored on the third shelf from the floor.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 1 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Minimal annex rate]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Shelf C-3]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Two quarters ago]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The lot produces 0 G in annual income while annual upkeep is recorded at 9 G.]', // PLACEHOLDER
        '[PLACEHOLDER — The lot performs no active banking or collateral function, and removing it from the vault carries an operational impact of 0 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 05 — [PLACEHOLDER ASSET 05]
  // Profile: Highest catalogue offer (265 G) and full 265 G effective proceeds,
  // but generates 42 G/yr annual income and carries a massive 190 G operational impact.
  // =========================================================================
  {
    slug: 'placeholder-asset-05',
    ref: 'GBC-AIR-ASSET05-310', // PLACEHOLDER ref
    hotspots: [
      {
        x: 29,
        y: 36,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 05 primary seal engraving.]', // PLACEHOLDER
      },
      {
        x: 70,
        y: 52,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 05 binding reinforcement.]', // PLACEHOLDER
      },
      {
        x: 52,
        y: 77,
        text: '[PLACEHOLDER HOTSPOT 3 — Lot 05 verification tally mark.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1899', text: '[PLACEHOLDER — Chartered into Gringotts core holdings]' }, // PLACEHOLDER
        { year: '1958', text: '[PLACEHOLDER — Assigned to inter-bank clearing pool]' }, // PLACEHOLDER
        { year: '2004', text: '[PLACEHOLDER — Re-certified as primary settlement anchor]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Active in Deep Vault A-2]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 265, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Kept inside a cedar-lined dispatch chest.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1899-0019]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Chief Clearing Directorate]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 2004 re-certification]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Sovereign tier cover]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Chartered into Gringotts core holdings in 1899, assigned to the inter-bank clearing pool in 1958, and re-certified in 2004; now held in Deep Vault A-2.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered and there are no co-owners. If sold, the effective proceeds are 265 G, matching the 265 G catalogue offer.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [7, 8, 8, 9, 9, 10], // PLACEHOLDER
      buyers: 6, // PLACEHOLDER
      spreadPct: 14.5, // PLACEHOLDER
      trend: '[PLACEHOLDER — Strong institutional bidding]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Two couriers arrived early this morning.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Continental clearing bank]',
          qty: '[PLACEHOLDER — Entire holding]',
          month: '[PLACEHOLDER — This month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Merchant factor syndicate]',
          qty: '[PLACEHOLDER — Entire holding]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Nordic reserve fund]',
          qty: '[PLACEHOLDER — Half tranche]',
          month: '[PLACEHOLDER — Two months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Recorded enquiries climbed from 7 six months ago to 10 in the latest month.]', // PLACEHOLDER
        '[PLACEHOLDER — Six buyers currently hold open interest. The bid-ask spread is 14.5% and the price trend is recorded as institutional bidding.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 42, // PLACEHOLDER
      annualUpkeep: 8, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Anchors overnight clearing facility for merchant houses.]', // PLACEHOLDER
      operationalImpact: 190, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Ledger folio was rebound in calfskin in 1982.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 4 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Core reserve schedule]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — High-security alcove A-2]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Previous month]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The holding generates 42 G in annual income while annual upkeep is recorded at 8 G.]', // PLACEHOLDER
        '[PLACEHOLDER — It anchors the overnight clearing facility for merchant houses. Removing it from the vault reduces operational capacity by 190 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 06 — [PLACEHOLDER ASSET 06]
  // Profile: Offer 165 G, clear title (165 G effective proceeds), zero operational
  // impact, minimal income (2 G) vs upkeep (11 G).
  // =========================================================================
  {
    slug: 'placeholder-asset-06',
    ref: 'GBC-AIR-ASSET06-190', // PLACEHOLDER ref
    hotspots: [
      {
        x: 34,
        y: 40,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 06 filigree border detail.]', // PLACEHOLDER
      },
      {
        x: 66,
        y: 63,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 06 assay punch mark.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1941', text: '[PLACEHOLDER — Surrendered in satisfaction of loan default]' }, // PLACEHOLDER
        { year: '1983', text: '[PLACEHOLDER — Audited and transferred to reserve annex]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Unencumbered bank property]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 165, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Former owner preferred silver sealing wax.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1941-0520]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Reserve Annex Desk]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 1983 annex audit]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Standard vault cover]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Surrendered in 1941 following a loan default and transferred to the reserve annex after the 1983 audit.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered and there are no co-owners. If sold, the effective proceeds are 165 G, matching the 165 G catalogue offer.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [5, 5, 6, 6, 6, 7], // PLACEHOLDER
      buyers: 4, // PLACEHOLDER
      spreadPct: 13.2, // PLACEHOLDER
      trend: '[PLACEHOLDER — Gradual upward inquiry rate]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Catalogued under the old numeral system.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Diagon Alley silversmith]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Guild bullion broker]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Two months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Private collector]',
          qty: '[PLACEHOLDER — Partial lot]',
          month: '[PLACEHOLDER — Four months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Recorded enquiries moved from 5 six months ago to 6 for three consecutive months and 7 in the latest month.]', // PLACEHOLDER
        '[PLACEHOLDER — Four buyers currently hold open interest. The bid-ask spread is 13.2% and the price trend is recorded as a gradual upward inquiry rate.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 2, // PLACEHOLDER
      annualUpkeep: 11, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Held as passive vault inventory.]', // PLACEHOLDER
      operationalImpact: 0, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Inspected during the solstice inventory.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 2 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Standard schedule]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Annex bay 6]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Previous quarter]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The lot produces 2 G in annual income while annual upkeep is recorded at 11 G.]', // PLACEHOLDER
        '[PLACEHOLDER — Held as passive vault inventory. Removing it from the vault carries an operational impact of 0 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 07 — [PLACEHOLDER ASSET 07]
  // Profile: Offer 195 G, but a 20% co-ownership share reduces effective proceeds
  // to 156 G; modest operational impact (25 G).
  // =========================================================================
  {
    slug: 'placeholder-asset-07',
    ref: 'GBC-AIR-ASSET07-225', // PLACEHOLDER ref
    hotspots: [
      {
        x: 31,
        y: 34,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 07 dual-house crest stamp.]', // PLACEHOLDER
      },
      {
        x: 63,
        y: 57,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 07 hinge ward inscription.]', // PLACEHOLDER
      },
      {
        x: 49,
        y: 79,
        text: '[PLACEHOLDER HOTSPOT 3 — Lot 07 serial chisel mark.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1912', text: '[PLACEHOLDER — Jointly subscribed by Gringotts and syndicate]' }, // PLACEHOLDER
        { year: '1969', text: '[PLACEHOLDER — Syndicate share fixed at twenty percent]' }, // PLACEHOLDER
        { year: '2011', text: '[PLACEHOLDER — Custody renewal signed]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Held in Vault C-2]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — Northern Assay Syndicate holds a 20% proceeds share (39 G)]', // PLACEHOLDER
      effectiveProceeds: 156, // PLACEHOLDER (195 G offer minus 39 G co-owner share)
      irrelevant: '[PLACEHOLDER RED HERRING — Syndicate representative writes from Edinburgh.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1912-0207]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Joint Custody Office]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 2011 renewal audit]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Co-insured syndicate policy]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Jointly subscribed in 1912, with the syndicate share fixed at twenty percent in 1969 and custody renewed in 2011; currently held in Vault C-2.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered, but the Northern Assay Syndicate holds a 20% proceeds share (39 G). If sold at the 195 G offer, effective proceeds to the Bank are 156 G.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [4, 4, 5, 4, 5, 4], // PLACEHOLDER
      buyers: 2, // PLACEHOLDER
      spreadPct: 13.3, // PLACEHOLDER
      trend: '[PLACEHOLDER — Narrow specialist market]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Exhibited once in 1969.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Northern Assay partner]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Two months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Edinburgh merchant house]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Four months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Private archivist]',
          qty: '[PLACEHOLDER — Appraisal request]',
          month: '[PLACEHOLDER — Six months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Monthly enquiries alternated between 4 and 5 across the past six months, standing at 4 in the latest month.]', // PLACEHOLDER
        '[PLACEHOLDER — Two buyers currently hold open interest. The bid-ask spread is 13.3% and the price trend is recorded as a narrow specialist market.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 12, // PLACEHOLDER
      annualUpkeep: 7, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Secondary surety for regional branch transfers.]', // PLACEHOLDER
      operationalImpact: 25, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Key is kept on brass ring #14.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 2 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Split 80/20 with syndicate]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Vault C-2 compart. 4]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Last spring]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The lot produces 12 G in annual income while annual upkeep is recorded at 7 G.]', // PLACEHOLDER
        '[PLACEHOLDER — It serves as secondary surety for regional branch transfers. Removing it from the vault carries an operational impact of 25 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 08 — [PLACEHOLDER ASSET 08]
  // Profile: High offer (240 G) and full 240 G effective proceeds, zero liens,
  // zero operational impact, high upkeep (22 G/yr).
  // =========================================================================
  {
    slug: 'placeholder-asset-08',
    ref: 'GBC-AIR-ASSET08-280', // PLACEHOLDER ref
    hotspots: [
      {
        x: 33,
        y: 37,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 08 heavy containment rim.]', // PLACEHOLDER
      },
      {
        x: 67,
        y: 59,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 08 cooling ward sigils.]', // PLACEHOLDER
      },
      {
        x: 47,
        y: 75,
        text: '[PLACEHOLDER HOTSPOT 3 — Lot 08 plinth weight stamp.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1929', text: '[PLACEHOLDER — Foreclosed from continental merchant house]' }, // PLACEHOLDER
        { year: '1976', text: '[PLACEHOLDER — Full title vested in Gringotts Treasury]' }, // PLACEHOLDER
        { year: '2014', text: '[PLACEHOLDER — Moved to high-upkeep warded chamber]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Held in Deep Vault D-1]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 240, // PLACEHOLDER (full 240 G offer)
      irrelevant: '[PLACEHOLDER RED HERRING — Requires four goblins to lift the outer lid.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1929-0774]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Heavy Containment Division]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 2014 chamber transfer]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Special warded cover]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Foreclosed in 1929, vested in the Gringotts Treasury in 1976, and moved in 2014 to Deep Vault D-1.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered and there are no co-owners. If sold, the effective proceeds are 240 G, matching the 240 G catalogue offer.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [6, 7, 7, 8, 8, 9], // PLACEHOLDER
      buyers: 5, // PLACEHOLDER
      spreadPct: 14.3, // PLACEHOLDER
      trend: '[PLACEHOLDER — Active continental bidding]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Buyer courier requested velvet crating.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Zurich magical foundry]',
          qty: '[PLACEHOLDER — Entire lot]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Diagon Alley wholesale house]',
          qty: '[PLACEHOLDER — Entire lot]',
          month: '[PLACEHOLDER — Two months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Antwerp bullion syndicate]',
          qty: '[PLACEHOLDER — Entire lot]',
          month: '[PLACEHOLDER — Three months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Recorded enquiries rose from 6 six months ago to 9 in the latest month.]', // PLACEHOLDER
        '[PLACEHOLDER — Five buyers currently hold open interest. The bid-ask spread is 14.3% and the price trend is recorded as active continental bidding.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 0, // PLACEHOLDER
      annualUpkeep: 22, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Standalone vault holding; not pledged to any facility.]', // PLACEHOLDER
      operationalImpact: 0, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Ward candles were replaced last Tuesday.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 5 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Elevated containment tier]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Dedicated chamber D-1]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Previous quarter]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The lot produces 0 G in annual income while annual upkeep in the warded chamber is recorded at 22 G.]', // PLACEHOLDER
        '[PLACEHOLDER — Held as a standalone vault item not pledged to any facility. Removing it from the vault carries an operational impact of 0 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 09 — [PLACEHOLDER ASSET 09]
  // Profile: Offer 150 G, effective proceeds 150 G, generates 28 G/yr annual income
  // with low upkeep (4 G/yr) and 85 G operational impact.
  // =========================================================================
  {
    slug: 'placeholder-asset-09',
    ref: 'GBC-AIR-ASSET09-175', // PLACEHOLDER ref
    hotspots: [
      {
        x: 27,
        y: 39,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 09 calibration dial.]', // PLACEHOLDER
      },
      {
        x: 69,
        y: 61,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 09 maker plate.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1938', text: '[PLACEHOLDER — Commissioned for counting-house operations]' }, // PLACEHOLDER
        { year: '1985', text: '[PLACEHOLDER — Upgraded with secondary verification runes]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Stationed in Treasury Sub-Vault B-2]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — None registered]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 150, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Polished with powdered cuttlebone each quarter.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1938-0615]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Counting-House Operations]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 1985 rune verification]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Operational apparatus policy]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Commissioned for counting-house operations in 1938, upgraded with verification runes in 1985, and stationed in Treasury Sub-Vault B-2.]', // PLACEHOLDER
        '[PLACEHOLDER — No liens are registered and there are no co-owners. If sold, the effective proceeds are 150 G, matching the 150 G catalogue offer.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [4, 4, 3, 4, 3, 3], // PLACEHOLDER
      buyers: 2, // PLACEHOLDER
      spreadPct: 14.3, // PLACEHOLDER
      trend: '[PLACEHOLDER — Slowing secondary demand]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Listed on page twelve of the autumn register.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Provincial assay office]',
          qty: '[PLACEHOLDER — 1 unit]',
          month: '[PLACEHOLDER — Two months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Private guild master]',
          qty: '[PLACEHOLDER — 1 unit]',
          month: '[PLACEHOLDER — Five months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Instrument collector]',
          qty: '[PLACEHOLDER — Inquiry only]',
          month: '[PLACEHOLDER — Six months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Monthly enquiries moved from 4 six months ago to 3 in each of the last two months.]', // PLACEHOLDER
        '[PLACEHOLDER — Two buyers currently hold open interest. The bid-ask spread is 14.3% and the price trend is recorded as slowing secondary demand.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 28, // PLACEHOLDER
      annualUpkeep: 4, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Generates recurring assay fees and supports branch float.]', // PLACEHOLDER
      operationalImpact: 85, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Positioned beside the north ventilation shaft.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 1 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Low operational rate]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Sub-Vault B-2 alcove]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Previous quarter]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The lot produces 28 G in annual income while annual upkeep is recorded at 4 G.]', // PLACEHOLDER
        '[PLACEHOLDER — It generates recurring assay fees and supports branch float. Removing it from the vault carries an operational impact of 85 G.]', // PLACEHOLDER
      ],
    },
  },

  // =========================================================================
  // LOT 10 — [PLACEHOLDER ASSET 10]
  // Profile: Offer 220 G, but a 30 G customs encumbrance reduces effective proceeds
  // to 190 G; zero annual income, 14 G upkeep, 40 G operational impact.
  // =========================================================================
  {
    slug: 'placeholder-asset-10',
    ref: 'GBC-AIR-ASSET10-260', // PLACEHOLDER ref
    hotspots: [
      {
        x: 32,
        y: 35,
        text: '[PLACEHOLDER HOTSPOT 1 — Lot 10 bonded customs stamp.]', // PLACEHOLDER
      },
      {
        x: 65,
        y: 56,
        text: '[PLACEHOLDER HOTSPOT 2 — Lot 10 reinforcement band.]', // PLACEHOLDER
      },
      {
        x: 51,
        y: 78,
        text: '[PLACEHOLDER HOTSPOT 3 — Lot 10 base registration number.]', // PLACEHOLDER
      },
    ],
    ownership: {
      timeline: [
        { year: '1919', text: '[PLACEHOLDER — Deposited under bonded transit treaty]' }, // PLACEHOLDER
        { year: '1964', text: '[PLACEHOLDER — Unclaimed bond converted to Treasury holding]' }, // PLACEHOLDER
        { year: '2007', text: '[PLACEHOLDER — Ministry customs levy assessed at 30 G on transfer]' }, // PLACEHOLDER
        { year: 'Now', text: '[PLACEHOLDER — Held in Bonded Vault E-3]' }, // PLACEHOLDER
      ],
      liens: '[PLACEHOLDER — 30 G Ministry bonded-transfer levy payable on sale]', // PLACEHOLDER
      coOwners: '[PLACEHOLDER — None]', // PLACEHOLDER
      effectiveProceeds: 190, // PLACEHOLDER (220 G offer minus 30 G levy)
      irrelevant: '[PLACEHOLDER RED HERRING — Wrapped in waxed linen from Hamburg.]', // PLACEHOLDER
      extra: [
        { label: 'Registry reference', value: '[PLACEHOLDER — REG-1919-0940]' }, // PLACEHOLDER
        { label: 'Custodian', value: '[PLACEHOLDER — Bonded Vault Division]' }, // PLACEHOLDER
        { label: 'Last audit', value: '[PLACEHOLDER — 2007 customs assessment]' }, // PLACEHOLDER
        { label: 'Insurance cover', value: '[PLACEHOLDER — Bonded transit indemnity]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Deposited under a bonded transit treaty in 1919, converted to a Treasury holding in 1964, and assessed for a customs levy in 2007; now held in Bonded Vault E-3.]', // PLACEHOLDER
        '[PLACEHOLDER — No co-owners are listed, but a 30 G Ministry bonded-transfer levy is payable on sale. Against the 220 G offer, effective proceeds are 190 G.]', // PLACEHOLDER
      ],
    },
    market: {
      demand: [5, 5, 6, 5, 6, 6], // PLACEHOLDER
      buyers: 3, // PLACEHOLDER
      spreadPct: 15.4, // PLACEHOLDER
      trend: '[PLACEHOLDER — Steady merchant inquiry level]', // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Catalogue photograph was taken by torchlight.]', // PLACEHOLDER
      enquiries: [
        {
          who: '[PLACEHOLDER — Hamburg shipping factor]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Last month]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Diagon Alley import house]',
          qty: '[PLACEHOLDER — Full lot]',
          month: '[PLACEHOLDER — Three months ago]',
        }, // PLACEHOLDER
        {
          who: '[PLACEHOLDER — Private syndicate]',
          qty: '[PLACEHOLDER — Partial lot]',
          month: '[PLACEHOLDER — Five months ago]',
        }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — Monthly enquiries moved between 5 and 6 over the six-month window, standing at 6 in each of the last two months.]', // PLACEHOLDER
        '[PLACEHOLDER — Three buyers currently hold open interest. The bid-ask spread is 15.4% and the price trend is recorded as a steady merchant inquiry level.]', // PLACEHOLDER
      ],
    },
    financial: {
      annualIncome: 0, // PLACEHOLDER
      annualUpkeep: 14, // PLACEHOLDER
      operationalRole: '[PLACEHOLDER — Partial surety for foreign-exchange correspondent line.]', // PLACEHOLDER
      operationalImpact: 40, // PLACEHOLDER
      irrelevant: '[PLACEHOLDER RED HERRING — Vault door hinges were replaced in 2001.]', // PLACEHOLDER
      extra: [
        { label: 'Handling cost per audit', value: '[PLACEHOLDER — 3 G]' }, // PLACEHOLDER
        { label: 'Insurance premium', value: '[PLACEHOLDER — Bonded schedule]' }, // PLACEHOLDER
        { label: 'Storage allocation', value: '[PLACEHOLDER — Bonded Vault E-3]' }, // PLACEHOLDER
        { label: 'Last cost review', value: '[PLACEHOLDER — Previous autumn]' }, // PLACEHOLDER
      ],
      notes: [
        '[PLACEHOLDER — The lot produces 0 G in annual income while annual upkeep is recorded at 14 G.]', // PLACEHOLDER
        '[PLACEHOLDER — It serves as partial surety for a foreign-exchange correspondent line. Removing it from the vault carries an operational impact of 40 G.]', // PLACEHOLDER
      ],
    },
  },
];

export function getInvestigationBySlug(slug: string): Investigation {
  return (
    ASSET_INVESTIGATIONS.find((item) => item.slug === slug) ?? ASSET_INVESTIGATIONS[0]
  );
}
