/**
 * Round 3 auction lots — fields match the Round 3 asset prompt / backend catalog.
 */

import {
  ASSETS,
  DEFAULT_ASSET_CLUES,
  type AssetRecord,
} from '../constants';

export type Lot = {
  slug: string;
  code: string;
  name: string;
  category: string;
  /** Prompt label: "Acquired" or "Established" */
  acquiredLabel: 'Acquired' | 'Established';
  acquiredYear: number;
  ownershipPct: number;
  coOwnerName: string | null;
  coOwnerPct: number;
  coOwnerRole: string | null;
  bookValue: number;
  buyerOffer: number;
  annualRevenue: number;
  annualExpenses: number;
  facilityResult: number;
  gringottsShare: number;
  disposalDeduction: number;
  /** Net sale proceeds for Gringotts */
  offer: number;
  description: string;
  confidentialHint: string;
  strategicTwist: string;
  /** Short hover teaser on the auction hall */
  hint: string;
  image: string;
};

export const AUCTION_LOTS: Lot[] = [
  {
    slug: 'dragon-reserve',
    code: 'Lot 01',
    name: 'Dragon Reserve & Containment Grounds',
    category: 'Magical Wildlife & Conservation',
    acquiredLabel: 'Acquired',
    acquiredYear: 1892,
    ownershipPct: 60,
    coOwnerName: 'Dragon Conservation Trust',
    coOwnerPct: 40,
    coOwnerRole: 'The Trust manages animal welfare and daily conservation operations.',
    bookValue: 320,
    buyerOffer: 300,
    annualRevenue: 60,
    annualExpenses: 78,
    facilityResult: -18,
    gringottsShare: -10.8,
    disposalDeduction: 10,
    offer: 170,
    description:
      'The reserve maintains dragon habitats, feeding facilities, medical care, and containment systems. It earns revenue through conservation and containment agreements, but increasing maintenance and medical expenses have made operations unprofitable.',
    confidentialHint:
      'Two dragon enclosures have structural safety concerns. The Conservation Trust has requested emergency reinforcement funding. If Gringotts retains its ownership, additional capital may be required.',
    strategicTwist:
      'The asset is currently loss-making and may require further investment. However, Gringotts cannot independently control every operational decision because of the co-owner.',
    hint: 'Loss-making wildlife reserve with Trust co-ownership.',
    image: '/images/round3/assets/dragon-reserve.jpg',
  },
  {
    slug: 'goblin-foundry',
    code: 'Lot 02',
    name: 'Abandoned Goblin Foundry',
    category: 'Industrial Manufacturing',
    acquiredLabel: 'Acquired',
    acquiredYear: 1911,
    ownershipPct: 75,
    coOwnerName: 'Goblin Industrial Guild',
    coOwnerPct: 25,
    coOwnerRole: 'The Guild manages specialist manufacturing operations.',
    bookValue: 270,
    buyerOffer: 240,
    annualRevenue: 96,
    annualExpenses: 108,
    facilityResult: -12,
    gringottsShare: -9,
    disposalDeduction: 20,
    offer: 160,
    description:
      'The foundry manufactures enchanted metal components and specialised vault mechanisms. Customer orders have declined, machinery is ageing, and a significant amount of production capacity is unused. Gringotts finances part of the machinery.',
    confidentialHint:
      "The foundry's largest remaining customer has not renewed its contract. Without new orders, production may fall further below break-even next year.",
    strategicTwist:
      'The asset is currently losing money, but its machinery and production capabilities still have commercial value. New customers could potentially restore profitability.',
    hint: 'Idle foundry capacity under Guild management.',
    image: '/images/round3/assets/goblin-foundry.jpg',
  },
  {
    slug: 'black-lake-port',
    code: 'Lot 03',
    name: 'Black Lake Freight Port',
    category: 'Transport & Logistics',
    acquiredLabel: 'Acquired',
    acquiredYear: 1904,
    ownershipPct: 80,
    coOwnerName: 'Northern Shipping Cooperative',
    coOwnerPct: 20,
    coOwnerRole: 'The Cooperative manages shipping relationships and port operations.',
    bookValue: 250,
    buyerOffer: 220,
    annualRevenue: 120,
    annualExpenses: 128,
    facilityResult: -8,
    gringottsShare: -6.4,
    disposalDeduction: 26,
    offer: 150,
    description:
      'The port handles magical cargo and industrial materials and connects northern trading markets. Freight activity has declined, while maintenance and access costs remain high.',
    confidentialHint:
      'A proposed northern shipping route may pass through Black Lake. The Cooperative has approached Gringotts about a long-term freight agreement, but no agreement has been signed.',
    strategicTwist:
      'The asset currently loses money but may become strategically valuable if the proposed shipping route becomes operational. The opportunity is uncertain, not guaranteed.',
    hint: 'Soft freight today; unsigned northern route option.',
    image: '/images/round3/assets/black-lake-port.jpg',
  },
  {
    slug: 'grand-vault-wing',
    code: 'Lot 04',
    name: 'Grand Vault Wing',
    category: 'Banking Infrastructure',
    acquiredLabel: 'Acquired',
    acquiredYear: 1885,
    ownershipPct: 100,
    coOwnerName: null,
    coOwnerPct: 0,
    coOwnerRole: null,
    bookValue: 210,
    buyerOffer: 190,
    annualRevenue: 108,
    annualExpenses: 78,
    facilityResult: 30,
    gringottsShare: 30,
    disposalDeduction: 55,
    offer: 135,
    description:
      'The Grand Vault Wing provides premium underground storage for institutions and wealthy magical families. It operates through long-term storage agreements. Its customers also maintain wider banking relationships with Gringotts.',
    confidentialHint:
      'Three major institutional clients have renewed their storage agreements for another five years. Early disposal would require alternative storage arrangements and could affect these relationships.',
    strategicTwist:
      'The asset is profitable and provides stable recurring income. Selling it produces less than its book value and sacrifices an annual operating contribution of 30 G. The 55 G disposal deduction represents aggregate contractual transfer and relocation settlements.',
    hint: 'Profitable premium storage with heavy disposal settlements.',
    image: '/images/round3/assets/grand-vault-wing.jpg',
  },
  {
    slug: 'floo-exchange-hall',
    code: 'Lot 05',
    name: 'Floo Network Exchange Hall',
    category: 'Magical Transportation',
    acquiredLabel: 'Established',
    acquiredYear: 1920,
    ownershipPct: 80,
    coOwnerName: 'Floo Transit Authority',
    coOwnerPct: 20,
    coOwnerRole: 'The Authority controls network certification.',
    bookValue: 190,
    buyerOffer: 175,
    annualRevenue: 96,
    annualExpenses: 60,
    facilityResult: 36,
    gringottsShare: 28.8,
    disposalDeduction: 20,
    offer: 120,
    description:
      'The Exchange Hall provides regulated Floo access to merchants, institutions, and travellers. It earns access and service fees and connects important banking and trading locations.',
    confidentialHint:
      'The hall has guaranteed minimum annual access payments for another four years, even during periods of reduced customer activity. The agreement may be renegotiated if ownership changes.',
    strategicTwist:
      'The asset has stable recurring income and contractual protection. Selling sacrifices a profitable income stream.',
    hint: 'Stable Floo access fees with Authority certification.',
    image: '/images/round3/assets/floo-exchange-hall.jpg',
  },
  {
    slug: 'diagon-arcade',
    code: 'Lot 06',
    name: 'Diagon Alley Commercial Arcade',
    category: 'Commercial Real Estate',
    acquiredLabel: 'Acquired',
    acquiredYear: 1938,
    ownershipPct: 75,
    coOwnerName: 'Diagon Property Partnership',
    coOwnerPct: 25,
    coOwnerRole: 'The Partnership shares property management.',
    bookValue: 180,
    buyerOffer: 160,
    annualRevenue: 84,
    annualExpenses: 60,
    facilityResult: 24,
    gringottsShare: 18,
    disposalDeduction: 10,
    offer: 110,
    description:
      'The arcade contains retail units rented to apothecaries, robe makers, and specialist merchants. It benefits from diversified rental income, high occupancy, and its location near important banking services.',
    confidentialHint:
      'Several tenants have requested lease renewals at higher rental rates. Current forecasts suggest rental income could increase.',
    strategicTwist:
      'The arcade is profitable and has potential rental growth. Selling it sacrifices future income and potentially valuable commercial relationships.',
    hint: 'Diversified retail rents near banking services.',
    image: '/images/round3/assets/diagon-arcade.jpg',
  },
  {
    slug: 'enchanted-silver-mine',
    code: 'Lot 07',
    name: 'Enchanted Silver Mine',
    category: 'Mining & Natural Resources',
    acquiredLabel: 'Acquired',
    acquiredYear: 1876,
    ownershipPct: 70,
    coOwnerName: 'Silver Extraction Consortium',
    coOwnerPct: 30,
    coOwnerRole: 'The Consortium manages extraction.',
    bookValue: 200,
    buyerOffer: 180,
    annualRevenue: 60,
    annualExpenses: 36,
    facilityResult: 24,
    gringottsShare: 16.8,
    disposalDeduction: 21,
    offer: 105,
    description:
      'The mine supplies silver to potion laboratories and magical manufacturers. It is profitable, but its extraction machinery is becoming less efficient.',
    confidentialHint:
      'Substantial reserves remain underground. A new extraction system could improve production and reduce costs. The Consortium is willing to contribute towards the upgrade if Gringotts retains its ownership.',
    strategicTwist:
      'The mine is profitable and has an investment opportunity, but improving it requires capital and cooperation with the minority owner.',
    hint: 'Profitable mine with Consortium upgrade option.',
    image: '/images/round3/assets/enchanted-silver-mine.jpg',
  },
  {
    slug: 'hogsmeade-branch',
    code: 'Lot 08',
    name: 'Hogsmeade Banking Branch',
    category: 'Retail Banking Infrastructure',
    acquiredLabel: 'Established',
    acquiredYear: 1945,
    ownershipPct: 80,
    coOwnerName: 'Hogsmeade Commercial Trust',
    coOwnerPct: 20,
    coOwnerRole: 'Regional commercial co-stewardship.',
    bookValue: 145,
    buyerOffer: 130,
    annualRevenue: 48,
    annualExpenses: 30,
    facilityResult: 18,
    gringottsShare: 14.4,
    disposalDeduction: 9,
    offer: 95,
    description:
      'The branch serves local residents and merchants through deposits, withdrawals, and small loans. It maintains important customer relationships and supports regional lending activity.',
    confidentialHint:
      'Several established commercial customers maintain substantial deposits at this branch. Closing it may cause these customers to transfer their deposits to competing banks.',
    strategicTwist:
      "Its direct operating profit does not fully reflect the strategic value of its deposit base, customer relationships, and connection to borrower activity.",
    hint: 'Regional deposits and borrower relationships.',
    image: '/images/round3/assets/hogsmeade-branch.jpg',
  },
  {
    slug: 'enchanted-ledger-archive',
    code: 'Lot 09',
    name: 'Enchanted Ledger Archive',
    category: 'Information & Records Infrastructure',
    acquiredLabel: 'Established',
    acquiredYear: 1810,
    ownershipPct: 90,
    coOwnerName: 'Magical Records Foundation',
    coOwnerPct: 10,
    coOwnerRole: 'The Foundation oversees historical preservation.',
    bookValue: 115,
    buyerOffer: 100,
    annualRevenue: 36,
    annualExpenses: 33,
    facilityResult: 3,
    gringottsShare: 2.7,
    disposalDeduction: 15,
    offer: 75,
    description:
      'The archive stores historical banking ledgers, loan agreements, and transaction records. These records support audits, legal investigations, and borrower recovery.',
    confidentialHint:
      'Several defaulted borrower accounts currently under investigation have original agreements stored exclusively in this archive. Transferring ownership could delay access to those records and slow down recovery.',
    strategicTwist:
      'The archive generates very little direct profit, but it directly supports the Round 3 borrower recovery process. Its strategic value may exceed its operating profit.',
    hint: 'Records that support borrower recovery.',
    image: '/images/round3/assets/enchanted-ledger-archive.jpg',
  },
  {
    slug: 'magical-courier-network',
    code: 'Lot 10',
    name: 'Magical Courier Network',
    category: 'Communication & Delivery Services',
    acquiredLabel: 'Established',
    acquiredYear: 1952,
    ownershipPct: 80,
    coOwnerName: 'Independent Courier Guild',
    coOwnerPct: 20,
    coOwnerRole: 'The Guild manages the delivery workforce.',
    bookValue: 105,
    buyerOffer: 90,
    annualRevenue: 42,
    annualExpenses: 40,
    facilityResult: 2,
    gringottsShare: 1.6,
    disposalDeduction: 7,
    offer: 65,
    description:
      "The network transports correspondence, financial documents, and packages between branches and commercial partners. It is integrated into Gringotts' internal document-handling operations.",
    confidentialHint:
      "An external company has offered to replace the courier network. However, its annual service contract would cost more than the current network's operating expenses. Sensitive document handling would also need to be transitioned.",
    strategicTwist:
      'The asset generates very little profit, but selling and outsourcing its operations may actually increase future expenses.',
    hint: 'Internal couriers; outsourcing may cost more.',
    image: '/images/round3/assets/magical-courier-network.jpg',
  },
];

function moneyNumber(value: string | number | null | undefined, fallback: number): number {
  if (value == null || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

/** Overlay authoritative marketplace finance fields onto studio lot visuals. */
export function applyMarketplaceToLots(
  lots: Lot[],
  cards: Array<{
    asset_id: string;
    book_value?: string;
    buyer_offer?: string;
    net_selling_price?: string;
    ownership_pct?: string;
    ownership_percent?: string;
    co_owner_name?: string | null;
    co_owner_pct?: string;
    co_owner_percent?: string;
    co_owner_role?: string | null;
    annual_facility_revenue?: string;
    annual_facility_expenses?: string;
    facility_operating_result?: string;
    gringotts_annual_operating_share?: string;
    disposal_deduction?: string;
    description?: string;
    sale_status?: string;
  }>,
): Lot[] {
  if (!cards.length) return lots;
  const byId = new Map(cards.map((card) => [card.asset_id, card]));
  return lots.map((lot) => {
    const card = byId.get(lot.slug);
    if (!card) return lot;
    const ownership = moneyNumber(card.ownership_pct ?? card.ownership_percent, lot.ownershipPct);
    const offer = moneyNumber(card.net_selling_price, lot.offer);
    return {
      ...lot,
      bookValue: moneyNumber(card.book_value, lot.bookValue),
      buyerOffer: moneyNumber(card.buyer_offer, lot.buyerOffer),
      offer,
      ownershipPct: ownership,
      coOwnerName: card.co_owner_name === undefined ? lot.coOwnerName : card.co_owner_name,
      coOwnerPct: moneyNumber(card.co_owner_pct ?? card.co_owner_percent, lot.coOwnerPct),
      coOwnerRole: card.co_owner_role === undefined ? lot.coOwnerRole : card.co_owner_role,
      annualRevenue: moneyNumber(card.annual_facility_revenue, lot.annualRevenue),
      annualExpenses: moneyNumber(card.annual_facility_expenses, lot.annualExpenses),
      facilityResult: moneyNumber(card.facility_operating_result, lot.facilityResult),
      gringottsShare: moneyNumber(card.gringotts_annual_operating_share, lot.gringottsShare),
      disposalDeduction: moneyNumber(card.disposal_deduction, lot.disposalDeduction),
      description: card.description?.trim() ? card.description : lot.description,
    };
  });
}

export function getAssetRecordBySlug(slug: string): AssetRecord {
  const existingAsset = ASSETS.find((a) => a.slug === slug);
  const lot = AUCTION_LOTS.find((l) => l.slug === slug);

  if (lot) {
    const lotNum = lot.code.replace(/[^0-9]/g, '') || '01';
    const discountG = Math.max(0, lot.bookValue - lot.offer);
    const discountPct =
      lot.bookValue > 0 ? ((discountG / lot.bookValue) * 100).toFixed(1) : '0.0';

    return {
      slug: lot.slug,
      numberLabel: existingAsset?.numberLabel ?? `ASSET ${lotNum}`,
      statusBadge: existingAsset?.statusBadge ?? 'UNSOLD',
      name: lot.name,
      cardDescription: lot.description,
      bookValue: `${lot.bookValue} G`,
      offer: `${lot.offer} G`,
      imageUrl: lot.image,
      refLine: `Ref. GBC-AIR-${lot.slug.toUpperCase()}-${lot.bookValue} · Public facility file`,
      tag: lot.category,
      vaultLocation: 'Gringotts Asset Desk',
      distressedDiscount: `-${discountG} G (${discountPct}% vs book)`,
      category: lot.category,
      netProceeds: `+${lot.offer} G`,
      origin: `${lot.acquiredLabel} ${lot.acquiredYear}`,
      collateralStatus: `Gringotts ownership ${lot.ownershipPct}%`,
      settlement: `Net proceeds ${lot.offer} G`,
      description: lot.description,
      fullWidthSpecs: {
        purityAndWeight: lot.coOwnerName
          ? `${lot.coOwnerName} (${lot.coOwnerPct}%)`
          : 'No co-owner',
        marketSpread: `Facility revenue ${lot.annualRevenue} G · expenses ${lot.annualExpenses} G`,
        settlementSpeed: `Facility result ${lot.facilityResult} G · Gringotts share ${lot.gringottsShare} G`,
        regulatoryClearance: `Disposal ${lot.disposalDeduction} G · Net ${lot.offer} G`,
      },
      clues: existingAsset?.clues ?? DEFAULT_ASSET_CLUES,
    };
  }

  return existingAsset ?? ASSETS[0];
}
