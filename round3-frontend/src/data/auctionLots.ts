/**
 * Expected asset object images in /public/images/round3/assets/{slug}.webp:
 * --------------------------------------------------------------------------
 * 01. /images/round3/assets/goblin-forged-silver-bullion.webp
 * 02. /images/round3/assets/placeholder-asset-02.webp
 * 03. /images/round3/assets/placeholder-asset-03.webp
 * 04. /images/round3/assets/placeholder-asset-04.webp
 * 05. /images/round3/assets/placeholder-asset-05.webp
 * 06. /images/round3/assets/placeholder-asset-06.webp
 * 07. /images/round3/assets/placeholder-asset-07.webp
 * 08. /images/round3/assets/placeholder-asset-08.webp
 * 09. /images/round3/assets/placeholder-asset-09.webp
 * 10. /images/round3/assets/placeholder-asset-10.webp
 *
 * Until a real WebP image is placed at the path above, the glass display case
 * automatically renders a gold line-icon coin-stack silhouette with the lot number.
 */

import {
  ASSETS,
  DEFAULT_ASSET_CLUES,
  IMAGES,
  type AssetRecord,
} from '../constants';

export type Lot = {
  slug: string;
  code: string;
  name: string;
  bookValue: number;
  offer: number;
  hint: string;
  image: string;
};

export const AUCTION_LOTS: Lot[] = [
  {
    slug: 'goblin-forged-silver-bullion',
    code: 'Lot 01',
    name: 'Goblin-Forged Silver Bullion',
    bookValue: 200,
    offer: 185,
    hint: 'Hallmarked in the subterranean foundry in 1921; the warding runes remain warm to the touch, and continental clearing houses still weigh these bars without assay.',
    image: '/images/round3/assets/goblin-forged-silver-bullion.webp',
  },
  {
    slug: 'placeholder-asset-02',
    code: 'Lot 02',
    name: '[PLACEHOLDER ASSET 02]',
    bookValue: 160,
    offer: 140,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 02; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-02.webp',
  },
  {
    slug: 'placeholder-asset-03',
    code: 'Lot 03',
    name: '[PLACEHOLDER ASSET 03]',
    bookValue: 240,
    offer: 210,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 03; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-03.webp',
  },
  {
    slug: 'placeholder-asset-04',
    code: 'Lot 04',
    name: '[PLACEHOLDER ASSET 04]',
    bookValue: 150,
    offer: 125,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 04; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-04.webp',
  },
  {
    slug: 'placeholder-asset-05',
    code: 'Lot 05',
    name: '[PLACEHOLDER ASSET 05]',
    bookValue: 310,
    offer: 265,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 05; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-05.webp',
  },
  {
    slug: 'placeholder-asset-06',
    code: 'Lot 06',
    name: '[PLACEHOLDER ASSET 06]',
    bookValue: 190,
    offer: 165,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 06; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-06.webp',
  },
  {
    slug: 'placeholder-asset-07',
    code: 'Lot 07',
    name: '[PLACEHOLDER ASSET 07]',
    bookValue: 225,
    offer: 195,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 07; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-07.webp',
  },
  {
    slug: 'placeholder-asset-08',
    code: 'Lot 08',
    name: '[PLACEHOLDER ASSET 08]',
    bookValue: 280,
    offer: 240,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 08; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-08.webp',
  },
  {
    slug: 'placeholder-asset-09',
    code: 'Lot 09',
    name: '[PLACEHOLDER ASSET 09]',
    bookValue: 175,
    offer: 150,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 09; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-09.webp',
  },
  {
    slug: 'placeholder-asset-10',
    code: 'Lot 10',
    name: '[PLACEHOLDER ASSET 10]',
    bookValue: 260,
    offer: 220,
    hint: '[PLACEHOLDER HINT — Soft atmospheric observation for Lot 10; replace in src/data/auctionLots.ts]',
    image: '/images/round3/assets/placeholder-asset-10.webp',
  },
];

/**
 * Resolves any lot slug in AUCTION_LOTS (Lots 01..10) to a full AssetRecord
 * for the /round-3/assets/:slug ("Asset Investigation Record") screen.
 * Uses the existing ASSETS record template with the lot's valuation data and
 * placeholder clue text (DEFAULT_ASSET_CLUES) for Lots 02 to 10.
 */
export function getAssetRecordBySlug(slug: string): AssetRecord {
  const existingAsset = ASSETS.find((a) => a.slug === slug);
  const lot = AUCTION_LOTS.find((l) => l.slug === slug);

  // Lot 01 (or any custom asset not in AUCTION_LOTS) uses its exact ASSETS entry if complete
  if (existingAsset && existingAsset.slug === 'goblin-forged-silver-bullion') {
    return existingAsset;
  }

  if (lot) {
    const lotNum = lot.code.replace(/[^0-9]/g, '') || '02';
    const discountG = Math.max(0, lot.bookValue - lot.offer);
    const discountPct =
      lot.bookValue > 0 ? ((discountG / lot.bookValue) * 100).toFixed(1) : '0.0';

    return {
      slug: lot.slug,
      numberLabel: existingAsset?.numberLabel ?? `ASSET ${lotNum}`,
      statusBadge: existingAsset?.statusBadge ?? 'UNSOLD',
      name: lot.name,
      cardDescription:
        existingAsset?.cardDescription ??
        `[PLACEHOLDER ONE-LINE DESCRIPTION FOR ${lot.code.toUpperCase()}]`,
      bookValue: `${lot.bookValue} G`,
      offer: `${lot.offer} G`,
      imageUrl: existingAsset?.imageUrl ?? IMAGES.trackAssetLiquidation,
      refLine:
        existingAsset?.refLine ??
        `Ref. GBC-AIR-ASSET${lotNum}-${lot.bookValue} · Status: SEALED · File copy — vault audit`,
      tag: existingAsset?.tag ?? '[PLACEHOLDER TAG]',
      vaultLocation: existingAsset?.vaultLocation ?? '[PLACEHOLDER VAULT LOCATION]',
      distressedDiscount: `-${discountG} G (${discountPct}% discount)`,
      category: existingAsset?.category ?? '[PLACEHOLDER CATEGORY]',
      netProceeds: `+${lot.offer} G`,
      origin: existingAsset?.origin ?? '[PLACEHOLDER ORIGIN]',
      collateralStatus: existingAsset?.collateralStatus ?? '[PLACEHOLDER COLLATERAL STATUS]',
      settlement: existingAsset?.settlement ?? '[PLACEHOLDER SETTLEMENT]',
      description:
        existingAsset?.description ??
        '[PLACEHOLDER DESCRIPTION: Replace with specific asset description in src/constants.ts.]',
      fullWidthSpecs: existingAsset?.fullWidthSpecs ?? {
        purityAndWeight: '[PLACEHOLDER SPEC 1]',
        marketSpread: '[PLACEHOLDER SPEC 2]',
        settlementSpeed: '[PLACEHOLDER SPEC 3]',
        regulatoryClearance: '[PLACEHOLDER SPEC 4]',
      },
      clues: existingAsset?.clues ?? DEFAULT_ASSET_CLUES,
    };
  }

  return existingAsset ?? ASSETS[0];
}

