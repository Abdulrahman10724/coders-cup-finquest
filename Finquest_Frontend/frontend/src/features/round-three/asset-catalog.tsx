"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  ArrowLeft, CheckCircle2, ChevronRight, Eye, Boxes,
} from "lucide-react";
import type { CrisisAction } from "@/types/api";

export interface AssetRecord {
  id: string;
  name: string;
  category: "Magical Artefacts" | "Real Estate" | "Investments" | "Banking Equipment" | "Collectibles";
  bookValue: number;
  saleValue: number;
  discount: string;
  image: string;
  tag: string;
  origin: string;
  vaultTier: string;
  collateralType: string;
  description: string;
  specifications: { label: string; value: string }[];
  clues: {
    ownership: { title: string; text: string };
    market: { title: string; text: string };
    financial: { title: string; text: string };
  };
  findings: {
    summary: string;
    netCash: number;
    risk: "Low Risk" | "Moderate Risk" | "High Strategic Loss";
    recommendation: string;
  };
}

export const ASSET_CATALOGUE: AssetRecord[] = [
  {
    id: "golden-astrolabe",
    name: "The Golden Astrolabe",
    category: "Magical Artefacts",
    bookValue: 380,
    saleValue: 320,
    discount: "15.8% discount",
    image: "/assets/vaults.jpg",
    tag: "High Liquidity",
    origin: "Acquired 1892 · Estate Foreclosure",
    vaultTier: "Tier 4 High-Security Vault (Lower Diagon Wards)",
    collateralType: "Unencumbered Astrological Relic",
    description: "Forged in the late 17th century by celestial artificers, this electrum-and-brass astrolabe tracks planetary alignments with enchanted precision. Held in Gringotts custody since the foreclosure of the Black estate in 1892.",
    specifications: [
      { label: "Purity & Metal", value: "22k Electrum & Dwarf-Forged Brass" },
      { label: "Ward Status", value: "Level IV Stasis Ward (Active)" },
      { label: "Auction Liquidity", value: "Immediate (High Collector Demand)" },
      { label: "Annual Storage Cost", value: "12 G / year (Eliminated upon sale)" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Seized from the estate of Lord Septimus Black following unpaid vault storage arrears in 1892. Legally unencumbered and held securely in high-security Tier 4 vaults with full ownership rights vested in Gringotts.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Antiquity dealers and celestial guilds in Diagon Alley seek authentic astrological relics. Active bidder pool guarantees rapid sale execution without price erosion.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Appraised by the High Council at 380 G. Generates zero recurring income and requires no ongoing enchanted maintenance beyond vault fees.",
      },
    },
    findings: {
      summary: "High immediate market liquidity. Rapid cash execution with minimal balance sheet friction.",
      netCash: 320,
      risk: "Low Risk",
      recommendation: "Prime candidate for early liquidation to capture +320 G instantly without recurring loss.",
    },
  },
  {
    id: "silver-bullion",
    name: "Goblin-Forged Silver Bullion",
    category: "Collectibles",
    bookValue: 200,
    saleValue: 185,
    discount: "7.5% discount",
    image: "/assets/bank.jpg",
    tag: "Instant Settlement",
    origin: "Cast 1921 · Gringotts Subterranean Foundry",
    vaultTier: "Central Reserve Deep Vault A-1",
    collateralType: "Tier-1 Sovereign Bullion",
    description: "Pure goblin silver alloyed with ancient warding spells that repel tarnish and magical transmutation. Certified standard banking reserve ingots accepted across all European magical financial houses.",
    specifications: [
      { label: "Purity & Weight", value: "99.9% Fine Goblin Silver (500 oz)" },
      { label: "Market Spread", value: "Tightest Bid-Ask in Diagon Alley (7.5%)" },
      { label: "Settlement Speed", value: "Instant Cash Conversion (Turn 0)" },
      { label: "Regulatory Clearance", value: "Pre-cleared Banking Reserve" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Direct bank reserve ingot cast by master goblin metalsmiths in the Gringotts Subterranean Foundry. Fully registered in bank reserves with immaculate audit pedigree.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Directly convertible on the London magical bullion exchange with near-zero transaction friction. Tightest bid-ask spread in Diagon Alley.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Standard tier-one reserve asset. Free from legal liens, Wizengamot permits, or counterparty claims. Delivers the lowest discount sacrifice of all bank assets.",
      },
    },
    findings: {
      summary: "Immediate cash settlement available within Turn 0. Retains 92.5% of canonical book valuation.",
      netCash: 185,
      risk: "Low Risk",
      recommendation: "Safest liquid asset for immediate emergency reserve restoration.",
    },
  },
  {
    id: "diagon-real-estate",
    name: "Commercial Deed — #12 Horizont Alley",
    category: "Real Estate",
    bookValue: 450,
    saleValue: 360,
    discount: "20.0% discount",
    image: "/assets/r2-hall.jpg",
    tag: "High Capital Injection",
    origin: "Foreclosure 1914 · Apothecary Guild Insolvency",
    vaultTier: "Deed Vault · Ground Floor Archives",
    collateralType: "Commercial Real Estate Freehold",
    description: "Prime two-storey Diagon commercial frontage currently leased to a licensed potion ingredient distributor. Generates dependable quarterly lease cash flows but provides enormous immediate liquidity if sold under fire-sale conditions.",
    specifications: [
      { label: "Tenure", value: "Perpetual Magical Freehold" },
      { label: "Current Lease Yield", value: "28 G / Quarter (Permanent sacrifice if sold)" },
      { label: "Distressed Discount", value: "20.0% below pre-crisis appraisal" },
      { label: "Wizengamot Transfer", value: "Expedited Title Registry (Instant)" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Freehold commercial deed acquired via debt foreclosure from an insolvent apothecary guild. Registered with the Department of Magical Housing with clean title.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Prime commercial frontage in the Diagon retail district. Retail real estate prices temporarily depressed due to depositor panic, explaining the 20% haircut.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Currently leased for 28 G quarterly rental income. Irreversible liquidation permanently eliminates this recurring cash yield from Gringotts' operating income.",
      },
    },
    findings: {
      summary: "Provides massive immediate liquidity (+360 G) but permanently sacrifices recurring quarterly commercial revenue.",
      netCash: 360,
      risk: "High Strategic Loss",
      recommendation: "Liquidate only if the bank is facing imminent reserve default.",
    },
  },
  {
    id: "dragon-egg",
    name: "Hungarian Horntail Unhatched Egg",
    category: "Magical Artefacts",
    bookValue: 320,
    saleValue: 250,
    discount: "21.8% discount",
    image: "/assets/r3-vault.jpg",
    tag: "Hazardous Collateral",
    origin: "Seized 1923 · Smuggler Impoundment",
    vaultTier: "Flame-Warded Incubation Cell VII",
    collateralType: "Class-A Restricted Creature Collateral",
    description: "A viable dragon egg encased in volcanic stone and cooled with goblin stasis-charms. Impounded from dark wizard smugglers, it requires costly enchanted temperature maintenance each quarter until sold.",
    specifications: [
      { label: "Classification", value: "Ministry Class A Non-Tradeable (Exempt Bank Sale)" },
      { label: "Containment Overhead", value: "18 G / cycle (High hazard surcharge)" },
      { label: "Private Guild Interest", value: "Active Continental Dragon Reserves" },
      { label: "Hazard Risk", value: "Requires specialized dragon handler transfer" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Seized by Gringotts vault guards from an illicit dark wizard smuggling operation. Held under Department for Regulation of Magical Creatures permits as defaulted contraband collateral.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Licensed dragon breeding sanctuaries in Romania and European magical research institutions have standing bids awaiting Ministry transfer paperwork.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "High containment overhead (18 G per cycle) for enchanted ice-wards and specialized handlers. Liquidation removes an active expense drain.",
      },
    },
    findings: {
      summary: "High capital recovery with the added benefit of eliminating costly containment maintenance expenses.",
      netCash: 250,
      risk: "Moderate Risk",
      recommendation: "Favourable liquidation to remove hazardous maintenance costs and gain +250 G.",
    },
  },
  {
    id: "flamel-crucibles",
    name: "Nicolas Flamel Tribute Alchemical Vats",
    category: "Collectibles",
    bookValue: 260,
    saleValue: 215,
    discount: "17.3% discount",
    image: "/assets/ledger.jpg",
    tag: "Heritage Asset",
    origin: "Commissioned 1780 · Ceremonial Collection",
    vaultTier: "Heritage Relic Archive #09",
    collateralType: "Historical Heritage Relic",
    description: "A set of four lead-lined alchemical crucibles cast in tribute to Nicolas Flamel. Exhibited in the Gringotts ceremonial hall for over a century, carrying immense historic prestige and coveted by continental research academies.",
    specifications: [
      { label: "Artisan Provenance", value: "Goblin Guildmaster Gornuk the Elder" },
      { label: "Appraisal Status", value: "Canonical Historical Evaluation (260 G)" },
      { label: "Council Sentiment", value: "Mild ceremonial dissent (Zero balance sheet risk)" },
      { label: "Buyer Pool", value: "Beauxbatons Academy & Alchemical Societies" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Centuries-old commemorative lead-gold vessels crafted in honour of Flamel. Displayed in the Gringotts Ceremonial Archive with unconditional bank ownership.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Prestigious institutional collector interest from Beauxbatons Academy and continental alchemical museums ensures dependable auction bids.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Static heritage piece. Liquidation carries slight Council sentimental discontent but zero balance sheet contagion or ongoing operational disruption.",
      },
    },
    findings: {
      summary: "Prestigious collector asset that sells reliably with minimal market pushback.",
      netCash: 215,
      risk: "Low Risk",
      recommendation: "Strong candidate for distressed auction with high completion probability.",
    },
  },
  {
    id: "ministry-bonds",
    name: "Ministry of Magic 4% Perpetual Consols",
    category: "Investments",
    bookValue: 280,
    saleValue: 230,
    discount: "17.8% discount",
    image: "/assets/records.jpg",
    tag: "Sovereign Debt",
    origin: "Issued 1898 · Dept of Magical Taxation",
    vaultTier: "Sovereign Debt Registry Depot",
    collateralType: "Sovereign Gilt Bond",
    description: "Guaranteed perpetual annuity certificates backed by the Department of Magical Taxation. Features a guaranteed statutory coupon with zero historical default rate, though secondary market liquidation commands a 17.8% discount under current panic conditions.",
    specifications: [
      { label: "Issuer", value: "Ministry of Magic Financial Secretariat" },
      { label: "Coupon Rate", value: "4.0% per annum (Guaranteed by Magical Statute)" },
      { label: "Market Liquidity", value: "High (Institutions & Wizarding Estates)" },
      { label: "Legal Status", value: "Fully Unencumbered Gilt" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Official perpetual gilt debt certificate backed by the Department of Magical Taxation. Direct sovereign obligation registered in Gringotts' institutional book.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Slight pricing concession due to secondary market liquidity tightening. Readily purchased by institutional wizarding banks and wealthy family trusts.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Yields 4% per cycle with statutory government backing. Zero historical default rate, making it an extremely clean asset to monetize.",
      },
    },
    findings: {
      summary: "Predictable sovereign debt auction that executes without legal or regulatory delay.",
      netCash: 230,
      risk: "Low Risk",
      recommendation: "Very clean liquidation with statutory government backing and immediate gold transfer.",
    },
  },
  {
    id: "phoenix-feathers",
    name: "Parcel of Fawkes Ancestral Feathers",
    category: "Magical Artefacts",
    bookValue: 160,
    saleValue: 140,
    discount: "12.5% discount",
    image: "/assets/vault-bg.jpg",
    tag: "High Value Density",
    origin: "Donated 1874 · Highland Sanctuary",
    vaultTier: "Restricted Biomaterial Stasis Chamber",
    collateralType: "Class-AAA Wandmaker Core Ingredient",
    description: "Three pristine tail feathers naturally molted by an ancestral firebird. Coveted by elite wandmakers and defensive ward crafters. Extremely stable value retention with a very tight distressed discount.",
    specifications: [
      { label: "Core Rarity", value: "Supreme Wand Core Classification" },
      { label: "Discount", value: "12.5% (Very tight for emergency sale)" },
      { label: "Buyer Readiness", value: "Instant Ollivander Purchase Syndicate" },
      { label: "Preservation", value: "Everlasting Stasis Ward (Zero decay)" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Held in bank trust following the dissolution of the North Sea Phoenix Sanctuary. Full legal conveyance granted to Gringotts under the Highland Trust Act.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Wandmakers and defense ward artificers maintain active standing purchase warrants. Readily convertible to merchant gold in Diagon Alley within hours.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Tightest discount among all magical relics (12.5%). Highly portable and incurs minimal balance sheet loss upon sale execution.",
      },
    },
    findings: {
      summary: "Ultra-low discount concession with immediate buyer demand from premier London wandmakers.",
      netCash: 140,
      risk: "Low Risk",
      recommendation: "Excellent rapid liquidity generator with minimal haircut.",
    },
  },
  {
    id: "mine-cart-fleet",
    name: "Subterranean Vault Mine Carts (x6)",
    category: "Banking Equipment",
    bookValue: 120,
    saleValue: 90,
    discount: "25.0% discount",
    image: "/assets/chamber.jpg",
    tag: "Surplus Equipment",
    origin: "Manufactured 1910 · Iron Rail Works",
    vaultTier: "Lower Tunnel Depot Track 7",
    collateralType: "Heavy Rolling Stock / Equipment",
    description: "Surplus reinforced iron mine carts used for traversing subterranean chasms. Operates at breakneck speeds using kinetic magic and runic braking. Sells immediately to private wizarding mining operations.",
    specifications: [
      { label: "Composition", value: "Goblin Reinforced Cast Iron & Runic Axles" },
      { label: "Condition", value: "Commission Ready (Fully Maintained)" },
      { label: "Discount", value: "25.0% (Distressed equipment clearance)" },
      { label: "Strategic Impact", value: "Low Risk (Surplus rolling stock)" },
    ],
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Surplus rolling stock from the 1890s lower level expansion. Commissioned by Gringotts engineering and held unencumbered in lower maintenance sidings.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Goblin mining syndicates and Welsh dragon reserve operators seek reinforced rolling stock. Quick fire-sale transaction with immediate wagon removal.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "25% discount reflects heavy industrial wear, but sale frees up tunnel siding space and eliminates annual maintenance grease costs.",
      },
    },
    findings: {
      summary: "Low-value surplus hardware liquidation that raises +90 G without touching core collateral or strategic assets.",
      netCash: 90,
      risk: "Low Risk",
      recommendation: "Ideal for rounding out cash reserves without sacrificing valuable collateral.",
    },
  },
];

const CLUE_ENTRIES = [
  {
    key: "ownership" as const,
    ref: "01",
    heading: "OWNERSHIP & LEGAL RECORD",
    sealed: "Classified under Gringotts Bank Security Protocol IV. Investigation required to inspect deeds and registry records.",
  },
  {
    key: "market" as const,
    ref: "02",
    heading: "MARKET INTELLIGENCE",
    sealed: "Diagon Alley and European merchant demand metrics sealed pending investigator audit.",
  },
  {
    key: "financial" as const,
    ref: "03",
    heading: "FINANCIAL HISTORY",
    sealed: "Recurring cash flow yields and maintenance overhead records restricted.",
  },
];

function documentReference(asset: AssetRecord) {
  const serial = asset.id.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase();
  return `GBC-AIR-${serial}-${asset.bookValue}`;
}

function highlightFigures(text: string): ReactNode[] {
  const parts = text.split(/(\+?-?\d[\d,]*(?:\.\d+)?(?:\s*%|\s*G)?)/g);
  return parts.map((part, index) =>
    /^\+?-?\d/.test(part) ? (
      <em key={`${part}-${index}`} className="r3-air-figure">
        {part}
      </em>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    ),
  );
}

function InkText({
  text,
  animate,
  className,
}: {
  text: string;
  animate: boolean;
  className?: string;
}) {
  const [shown, setShown] = useState(animate ? 0 : text.length);

  useEffect(() => {
    if (!animate) {
      setShown(text.length);
      return;
    }

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      setShown(text.length);
      return;
    }

    setShown(0);
    let cursor = 0;
    const timer = window.setInterval(() => {
      cursor += 2;
      setShown(Math.min(cursor, text.length));
      if (cursor >= text.length) window.clearInterval(timer);
    }, 14);

    return () => window.clearInterval(timer);
  }, [text, animate]);

  return (
    <p className={className}>
      {highlightFigures(text.slice(0, shown))}
      {shown < text.length ? <span className="r3-air-caret" aria-hidden="true" /> : null}
    </p>
  );
}

export interface AssetCatalogProps {
  onReturnToDashboard: () => void;
  onActionStaged: (action: CrisisAction) => void;
  stagedAssetKeys: string[];
  isLocked?: boolean;
  investigatedIds?: string[];
  onInvestigate?: (assetId: string) => void;
  investigationCredits?: number;
}

export function AssetCatalogWorkspace({
  onReturnToDashboard,
  onActionStaged,
  stagedAssetKeys,
  isLocked = false,
  investigatedIds: externalInvestigatedIds,
  onInvestigate: externalOnInvestigate,
  investigationCredits: externalCredits,
}: AssetCatalogProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [localInvestigatedIds, setLocalInvestigatedIds] = useState<string[]>([]);
  const [localCredits, setLocalCredits] = useState<number>(5);
  const [isInvestigating, setIsInvestigating] = useState<boolean>(false);
  const [confirmModal, setConfirmModal] = useState<boolean>(false);
  const [revealStage, setRevealStage] = useState(0);

  // Use persistent props if available, otherwise local state
  const investigatedIds = externalInvestigatedIds ?? localInvestigatedIds;
  const credits = externalCredits !== undefined ? externalCredits : localCredits;

  const soldCount = stagedAssetKeys.length;
  const activeAsset = ASSET_CATALOGUE.find((a) => a.id === selectedAssetId);

  useEffect(() => {
    if (!activeAsset) return;
    setIsInvestigating(false);
    setRevealStage(investigatedIds.includes(activeAsset.id) ? 4 : 0);
    // Intentionally keyed only to the selected asset so a credit charge does not skip sequential reveal.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAsset?.id]);

  useEffect(() => {
    if (!isInvestigating || !activeAsset) return;

    const timers = [
      window.setTimeout(() => setRevealStage(1), 80),
      window.setTimeout(() => setRevealStage(2), 1250),
      window.setTimeout(() => setRevealStage(3), 2500),
      window.setTimeout(() => {
        setRevealStage(4);
        setIsInvestigating(false);
      }, 3750),
    ];

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isInvestigating, activeAsset?.id]);

  const handlePerformInvestigation = () => {
    if (!activeAsset || investigatedIds.includes(activeAsset.id) || credits <= 0) return;

    setIsInvestigating(true);
    setRevealStage(0);

    if (externalOnInvestigate) {
      externalOnInvestigate(activeAsset.id);
    } else {
      setLocalInvestigatedIds((prev) => [...prev, activeAsset.id]);
      setLocalCredits((prev) => Math.max(0, prev - 1));
    }
  };

  // Stage asset sale
  const handleConfirmSale = () => {
    if (!activeAsset || isLocked || soldCount >= 3) return;
    setConfirmModal(false);
    onActionStaged({
      kind: "sell_asset",
      asset_key: activeAsset.id,
      amount: String(activeAsset.saleValue),
    });
  };

  // VIEW 2: ASSET INVESTIGATION RECORD (single Gringotts banking document)
  if (selectedAssetId && activeAsset) {
    const isInvestigated = investigatedIds.includes(activeAsset.id);
    const isSold = stagedAssetKeys.includes(activeAsset.id);
    const findingsOpen = revealStage >= 4;
    const investigationStatus = findingsOpen
      ? "COMPLETE"
      : isInvestigating || revealStage > 0
        ? "IN PROGRESS"
        : "SEALED";
    const bookLoss = activeAsset.bookValue - activeAsset.saleValue;
    const canProceedToSale = !isSold && !isLocked && soldCount < 3;

    return (
      <section className="r3-air-screen" aria-label="Gringotts Asset Investigation Record">
        <article className="r3-air-doc">
          <span className="r3-air-stamp r3-air-stamp-confidential" aria-hidden="true">CONFIDENTIAL</span>
          {isSold ? (
            <span className="r3-air-stamp r3-air-stamp-order" aria-hidden="true">AUCTION ORDER</span>
          ) : null}

          <header className="r3-air-masthead">
            <div className="r3-air-identity">
              <p className="r3-air-corp">GRINGOTTS BANKING CORPORATION</p>
              <h1 className="r3-air-title">ASSET INVESTIGATION RECORD</h1>
              <p className="r3-air-meta">
                <span>Ref. {documentReference(activeAsset)}</span>
                <span className="r3-air-meta-dot" aria-hidden="true">·</span>
                <span>Status: {investigationStatus}</span>
                <span className="r3-air-meta-dot" aria-hidden="true">·</span>
                <span>File copy — vault audit</span>
              </p>
            </div>

            <figure className="r3-air-photo">
              <Image
                src={activeAsset.image}
                alt={activeAsset.name}
                fill
                priority
                sizes="(max-width: 700px) 100vw, 148px"
                className="r3-air-photo-img"
              />
            </figure>
          </header>

          <div className="r3-air-asset-block">
            <h2 className="r3-air-asset-name">{activeAsset.name}</h2>
            <dl className="r3-air-fields">
              <div>
                <dt>Asset</dt>
                <dd>{activeAsset.name}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{activeAsset.category}</dd>
              </div>
              <div>
                <dt>Book Value</dt>
                <dd className="r3-air-mono">{activeAsset.bookValue.toLocaleString("en-GB")} G</dd>
              </div>
              <div>
                <dt>Net Proceeds</dt>
                <dd className="r3-air-mono">+{activeAsset.saleValue.toLocaleString("en-GB")} G</dd>
              </div>
              <div>
                <dt>Tag</dt>
                <dd>{activeAsset.tag}</dd>
              </div>
              <div>
                <dt>Origin</dt>
                <dd>{activeAsset.origin}</dd>
              </div>
              <div>
                <dt>Vault Location</dt>
                <dd>{activeAsset.vaultTier}</dd>
              </div>
              <div>
                <dt>Collateral Status</dt>
                <dd>{activeAsset.collateralType}</dd>
              </div>
              <div>
                <dt>Distressed Discount</dt>
                <dd className="r3-air-mono">-{bookLoss} G ({activeAsset.discount})</dd>
              </div>
              <div>
                <dt>Settlement</dt>
                <dd>Instant (Turn 0 Gold)</dd>
              </div>
            </dl>
            <p className="r3-air-description">{activeAsset.description}</p>
            <dl className="r3-air-specs">
              {activeAsset.specifications.map((spec) => (
                <div key={spec.label}>
                  <dt>{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <section className="r3-air-section" aria-labelledby="r3-air-clues-heading">
            <div className="r3-air-section-head">
              <h3 id="r3-air-clues-heading">CONFIDENTIAL INVESTIGATION RECORD</h3>
              {revealStage === 0 && !isInvestigated ? (
                <button
                  className="r3-air-btn-gold"
                  onClick={handlePerformInvestigation}
                  disabled={isInvestigating || credits <= 0}
                >
                  {credits <= 0 ? "NO CREDITS REMAINING" : "UNSEAL RECORD (−1 CREDIT)"}
                </button>
              ) : null}
            </div>

            {CLUE_ENTRIES.map((entry, index) => {
              const revealed = revealStage > index;
              const justRevealed = isInvestigating && revealStage === index + 1;
              const clue = activeAsset.clues[entry.key];

              return (
                <div
                  key={entry.key}
                  className={`r3-air-clue ${revealed ? "is-open" : "is-sealed"}`}
                >
                  <div className="r3-air-clue-head">
                    <span className="r3-air-clue-ref">CLUE {entry.ref}</span>
                    <h4>CLUE {entry.ref} — {entry.heading}</h4>
                    {revealed ? (
                      <span className="r3-air-mini-stamp">REVEALED</span>
                    ) : (
                      <span className="r3-air-clue-sealed-mark">SEALED</span>
                    )}
                  </div>
                  {revealed ? (
                    <InkText
                      text={clue.text}
                      animate={justRevealed}
                      className="r3-air-clue-body"
                    />
                  ) : (
                    <p className="r3-air-clue-body is-redacted">{entry.sealed}</p>
                  )}
                </div>
              );
            })}
          </section>

          {findingsOpen ? (
            <section className="r3-air-section" aria-labelledby="r3-air-findings-heading">
              <h3 id="r3-air-findings-heading">INVESTIGATION FINDINGS</h3>
              <dl className="r3-air-findings">
                <div>
                  <dt>Collective indication</dt>
                  <dd>{activeAsset.findings.summary}</dd>
                </div>
                <div>
                  <dt>Financial implications</dt>
                  <dd>
                    Immediate recovery of{" "}
                    <em className="r3-air-figure">+{activeAsset.findings.netCash} G</em>
                    {" "}against book value of{" "}
                    <em className="r3-air-figure">{activeAsset.bookValue} G</em>
                    , a permanent concession of{" "}
                    <em className="r3-air-figure">-{bookLoss} G</em>
                    {" "}({activeAsset.discount}).
                  </dd>
                </div>
                <div>
                  <dt>Risks / limitations</dt>
                  <dd>{activeAsset.findings.risk}.</dd>
                </div>
                <div>
                  <dt>Asset assessment</dt>
                  <dd>{activeAsset.findings.recommendation}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          <p className="r3-air-credits">
            INVESTIGATION CREDITS REMAINING: <strong>{credits}</strong>
          </p>

          {isLocked ? (
            <p className="r3-air-lock-note">Liquidation decisions are locked. This record is read-only.</p>
          ) : null}

          <footer className="r3-air-actions">
            <button className="r3-air-btn-mute" onClick={() => setSelectedAssetId(null)}>
              BACK TO ASSET CATALOGUE
            </button>
            {isSold ? (
              <span className="r3-air-staged-note">Auction order already staged (+{activeAsset.saleValue} G)</span>
            ) : (
              <button
                className="r3-air-btn-gold"
                onClick={() => setConfirmModal(true)}
                disabled={!canProceedToSale}
              >
                {soldCount >= 3 ? "SALE QUOTA REACHED" : "PROCEED TO LIQUIDATION DECISION"}
              </button>
            )}
          </footer>
        </article>

        {confirmModal && (
          <div className="commit-dialog r3-air-sale-dialog" role="dialog" aria-modal="true">
            <div>
              <div className="r3-parchment-notice r3-air-sale-sheet">
                <div className="r3-seal-stamp">AUCTION ORDER</div>
                <h3>CONFIRM ASSET LIQUIDATION</h3>
                <p>
                  You are ordering the emergency auction of <strong>{activeAsset.name}</strong> to raise immediate cash reserves.
                </p>
                <dl className="r3-confirm-table">
                  <div><span>Net Cash Proceeds:</span> <strong>+{activeAsset.saleValue} G</strong></div>
                  <div><span>Book Value Lost:</span> <span>-{activeAsset.bookValue} G</span></div>
                  <div>
                    <span>Permanent Concession:</span>
                    <span className="is-danger">-{bookLoss} G ({activeAsset.discount})</span>
                  </div>
                  <div><span>Settlement:</span> <strong>Instant (Turn 0 Unrestricted Gold)</strong></div>
                </dl>
                <p className="is-warning-text">
                  ⚠ This sale cannot be rescinded. The asset will be permanently removed from Gringotts&apos; balance sheet.
                </p>
                <div className="r3-dialog-btns">
                  <button className="r3-air-btn-gold" onClick={handleConfirmSale}>CONFIRM &amp; STAGE SALE</button>
                  <button className="r3-air-btn-mute" onClick={() => setConfirmModal(false)}>CANCEL</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // VIEW 1: ASSET CATALOGUE (CLEAN SHOPPING WEBSITE PRODUCT LISTING)
  // ══════════════════════════════════════════════════════════════════════════════
  return (
    <section className="r3-asset-catalogue-screen" aria-label="Gringotts Bank Asset Catalogue">
      {/* 1. Header & Live Metrics Strip */}
      <header className="r3-catalogue-header">
        <div className="r3-catalogue-header-left">
          <button className="r3-return-dash-btn" onClick={onReturnToDashboard}>
            <ArrowLeft /> RETURN TO TREASURY DASHBOARD
          </button>
          <div className="r3-catalogue-titles">
            <span className="eyebrow">Track 02 · Distressed Sales</span>
            <h2>CHAMBER OF LAST RESORTS · ASSET CATALOGUE</h2>
            <p className="r3-catalogue-sub">
              Bank-owned collateral, real estate deeds, and ceremonial bullion available for emergency distressed auction.
            </p>
          </div>
        </div>

        {/* Key Metrics Strip */}
        <div className="r3-catalogue-metrics-strip">
          <div className="r3-cat-metric-box is-credit-metric">
            <Eye />
            <div>
              <small>INVESTIGATION CREDITS</small>
              <strong className="r3-credit-val">{credits} / 5 REMAINING</strong>
            </div>
          </div>

          <div className="r3-cat-metric-box is-quota-metric">
            <Boxes />
            <div>
              <small>LIQUIDATION QUOTA</small>
              <strong className={`r3-quota-val ${soldCount >= 3 ? "is-limit" : ""}`}>
                {soldCount} / 3 MAXIMUM SALES
              </strong>
            </div>
          </div>
        </div>
      </header>

      {isLocked && (
        <div className="r3-track-locked-banner" style={{ marginBottom: "22px" }}>
          <CheckCircle2 />
          <span>Asset Liquidation decisions are locked in. Viewing catalogue in read-only audit mode.</span>
        </div>
      )}

      {/* 2. Multi-Column E-Commerce Product Listing Grid */}
      <div className="r3-catalogue-products-grid">
        {ASSET_CATALOGUE.map((asset) => {
          const isInvestigated = investigatedIds.includes(asset.id);
          const isSold = stagedAssetKeys.includes(asset.id);

          return (
            <article
              key={asset.id}
              className={`r3-catalogue-card ${isSold ? "is-sold-card" : ""}`}
              onClick={() => setSelectedAssetId(asset.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && setSelectedAssetId(asset.id)}
            >
              {/* Large Asset Image (Primary visual element) */}
              <div className="r3-card-media-wrapper">
                <Image
                  src={asset.image}
                  alt={asset.name}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                  className="r3-card-product-img"
                />
                <div className="r3-card-media-gradient" />

                {/* Status Badges Overlay */}
                <div className="r3-card-status-badges">
                  {isInvestigated ? (
                    <span className="r3-badge-investigated">
                      <CheckCircle2 /> INVESTIGATED
                    </span>
                  ) : (
                    <span className="r3-badge-uninvestigated">
                      NOT INVESTIGATED
                    </span>
                  )}
                  {isSold && (
                    <span className="r3-badge-sold-stamp">
                      AUCTION STAGED
                    </span>
                  )}
                </div>
              </div>

              {/* Product Details (Clean & Minimalist: Name, Category, Book Value, Action) */}
              <div className="r3-card-product-info">
                <span className="r3-product-category">{asset.category}</span>
                <h3 className="r3-product-name">{asset.name}</h3>

                <div className="r3-product-pricing-row">
                  <div className="r3-price-col">
                    <small>Book Value</small>
                    <strong className="r3-book-value">{asset.bookValue.toLocaleString("en-GB")} G</strong>
                  </div>
                  <div className="r3-price-col r3-price-right">
                    <small>Net Proceeds</small>
                    <span className="r3-sale-estimate">+{asset.saleValue} G</span>
                  </div>
                </div>

                {/* Investigate Action Button */}
                <button
                  className="r3-card-investigate-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedAssetId(asset.id);
                  }}
                >
                  <Eye />
                  <span>{isInvestigated ? "VIEW DOSSIER" : "INVESTIGATE"}</span>
                  <ChevronRight />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
