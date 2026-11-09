"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowLeft, CheckCircle2, ChevronRight, Coins, Eye, FileText,
  Flame, Landmark, Lock, Search, ShieldAlert, Sparkles, Zap,
  Boxes, Award, Clock3, AlertCircle, FileCheck2, Scale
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

  // Use persistent props if available, otherwise local state
  const investigatedIds = externalInvestigatedIds ?? localInvestigatedIds;
  const credits = externalCredits !== undefined ? externalCredits : localCredits;

  const soldCount = stagedAssetKeys.length;
  const activeAsset = ASSET_CATALOGUE.find((a) => a.id === selectedAssetId);

  // Trigger investigation on active asset
  const handlePerformInvestigation = () => {
    if (!activeAsset || investigatedIds.includes(activeAsset.id) || credits <= 0) return;

    setIsInvestigating(true);
    setTimeout(() => {
      if (externalOnInvestigate) {
        externalOnInvestigate(activeAsset.id);
      } else {
        setLocalInvestigatedIds((prev) => [...prev, activeAsset.id]);
        setLocalCredits((prev) => Math.max(0, prev - 1));
      }
      setIsInvestigating(false);
    }, 600);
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

  // ══════════════════════════════════════════════════════════════════════════════
  // VIEW 2: ASSET DETAIL / INVESTIGATION PAGE (PREMIUM E-COMMERCE PRODUCT LAYOUT)
  // ══════════════════════════════════════════════════════════════════════════════
  if (selectedAssetId && activeAsset) {
    const isInvestigated = investigatedIds.includes(activeAsset.id);
    const isSold = stagedAssetKeys.includes(activeAsset.id);

    return (
      <section className="r3-asset-detail-screen" aria-label="Asset Product Detail & Investigation Dossier">
        {/* Top Product Navigation & Credit Counter Bar */}
        <header className="r3-detail-topbar">
          <button className="r3-detail-back-btn" onClick={() => setSelectedAssetId(null)}>
            <ArrowLeft /> BACK TO ASSET CATALOGUE
          </button>

          <div className="r3-detail-nav-indicator">
            <span>ASSET CATALOGUE</span>
            <span className="sep">/</span>
            <span>{activeAsset.category}</span>
            <span className="sep">/</span>
            <span className="curr">{activeAsset.name}</span>
          </div>

          <div className="r3-cat-metric-box is-credit-metric">
            <Eye />
            <div>
              <small>INVESTIGATION CREDITS</small>
              <strong className="r3-credit-val">{credits} / 5 REMAINING</strong>
            </div>
          </div>
        </header>

        {isLocked && (
          <div className="r3-track-locked-banner" style={{ margin: "16px 0 24px" }}>
            <CheckCircle2 />
            <span>Asset Liquidation decisions are locked in. Viewing canonical auction dossiers in read-only audit mode.</span>
          </div>
        )}

        {/* Clean Two-Column Luxury Product Detail Layout */}
        <div className="r3-product-detail-layout">
          {/* ══════════════════════════════════════════════════════════════════════
              LEFT SIDE — Asset Showcase (The Luxury Product Gallery)
              ══════════════════════════════════════════════════════════════════════ */}
          <div className="r3-product-showcase-col">
            {/* 1. Large, Prominent Asset Image Frame */}
            <div className="r3-product-hero-gallery">
              <div className="r3-hero-image-wrapper">
                <Image
                  src={activeAsset.image}
                  alt={activeAsset.name}
                  fill
                  priority
                  sizes="(max-width: 900px) 100vw, 45vw"
                  className="r3-hero-product-img"
                />
                <div className="r3-hero-image-vignette" />

                {/* Floating Product Badges */}
                <div className="r3-hero-badges-strip">
                  <span className="r3-hero-category-tag">{activeAsset.category}</span>
                  {isInvestigated ? (
                    <span className="r3-hero-investigated-badge">
                      <CheckCircle2 /> INVESTIGATED
                    </span>
                  ) : (
                    <span className="r3-hero-uninvestigated-badge">
                      <Eye /> NOT INVESTIGATED
                    </span>
                  )}
                </div>

                {isSold && (
                  <div className="r3-hero-sold-stamp">
                    <span>AUCTION ORDER STAGED</span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Asset Title, Category & Book Value Banner */}
            <div className="r3-showcase-title-block">
              <div className="r3-showcase-category-row">
                <span className="r3-showcase-category-label">{activeAsset.category}</span>
                <span className="r3-showcase-tag-pill">{activeAsset.tag}</span>
              </div>
              <h1 className="r3-showcase-asset-name">{activeAsset.name}</h1>

              {/* Primary Book Value Display */}
              <div className="r3-showcase-bookvalue-banner">
                <div className="r3-bv-label-group">
                  <span className="r3-bv-caption">OFFICIAL BOOK VALUE</span>
                  <span className="r3-bv-amount">{activeAsset.bookValue.toLocaleString("en-GB")} G</span>
                </div>
                <div className="r3-bv-net-group">
                  <span className="r3-bv-net-caption">ESTIMATED NET PROCEEDS</span>
                  <span className="r3-bv-net-amount">+{activeAsset.saleValue.toLocaleString("en-GB")} G</span>
                </div>
              </div>
            </div>

            {/* 3. Compact Commercial Metadata Details */}
            <div className="r3-showcase-metadata-grid">
              <div className="r3-showcase-meta-box">
                <span className="meta-lbl">Vault Location</span>
                <strong className="meta-val">{activeAsset.vaultTier}</strong>
              </div>
              <div className="r3-showcase-meta-box">
                <span className="meta-lbl">Collateral Status</span>
                <strong className="meta-val">{activeAsset.collateralType}</strong>
              </div>
              <div className="r3-showcase-meta-box">
                <span className="meta-lbl">Distressed Discount</span>
                <strong className="meta-val is-danger">-{activeAsset.bookValue - activeAsset.saleValue} G ({activeAsset.discount})</strong>
              </div>
              <div className="r3-showcase-meta-box">
                <span className="meta-lbl">Settlement Speed</span>
                <strong className="meta-val is-gold">Instant (Turn 0 Gold)</strong>
              </div>
            </div>

            {/* 4. Liquidation / Sale Action Area */}
            <div className="r3-showcase-sale-action-card">
              <div className="r3-sale-quota-header">
                <span className="quota-title">EMERGENCY LIQUIDATION ORDER</span>
                <span className={`quota-pill ${soldCount >= 3 ? "is-max" : ""}`}>
                  {soldCount}/3 SALES COMPLETED
                </span>
              </div>

              {isSold ? (
                <div className="r3-sale-staged-banner">
                  <CheckCircle2 />
                  <div>
                    <strong>AUCTION ORDER STAGED IN ACTION PLAN</strong>
                    <small>+{activeAsset.saleValue} G proceeds committed to Turn 0</small>
                  </div>
                </div>
              ) : isLocked ? (
                <div className="r3-sale-locked-banner">
                  <Lock />
                  <span>Decisions Locked In (Read-Only Audit Mode)</span>
                </div>
              ) : soldCount >= 3 ? (
                <button className="r3-sale-cta-btn is-disabled-quota" disabled>
                  <Lock /> MAXIMUM 3 ASSET SALES LIMIT REACHED
                </button>
              ) : (
                <button className="r3-sale-cta-btn" onClick={() => setConfirmModal(true)}>
                  <Zap /> LIQUIDATE ASSET (+{activeAsset.saleValue} G)
                </button>
              )}
              <p className="r3-sale-disclaimer">
                Liquidating an asset permanently unloads it from Gringotts' balance sheet in exchange for immediate cash.
              </p>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              RIGHT SIDE — Asset Information & Investigation File
              ══════════════════════════════════════════════════════════════════════ */}
          <div className="r3-product-intel-col">
            {/* Part 1: Basic Product Details (E-commerce Style) */}
            <section className="r3-product-overview-section">
              <div className="r3-section-title-wrap">
                <span className="r3-section-eyebrow">OFFICIAL VAULT ARCHIVE</span>
                <h2 className="r3-section-title">Asset Overview &amp; Specifications</h2>
              </div>

              <p className="r3-product-lead-description">
                {activeAsset.description}
              </p>

              {/* Technical Specifications Sheet */}
              <div className="r3-specs-sheet">
                <h4 className="r3-specs-title">TECHNICAL ARCHIVE SPECIFICATIONS</h4>
                <div className="r3-specs-grid">
                  <div className="r3-spec-row">
                    <span className="r3-spec-name">Origin &amp; Provenance</span>
                    <span className="r3-spec-val">{activeAsset.origin}</span>
                  </div>
                  {activeAsset.specifications.map((spec, i) => (
                    <div key={i} className="r3-spec-row">
                      <span className="r3-spec-name">{spec.label}</span>
                      <span className="r3-spec-val">{spec.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Part 2: "INVESTIGATION FILE" Section */}
            <section className="r3-investigation-file-section">
              <div className="r3-investigation-header-bar">
                <div className="r3-inv-title-group">
                  <div className="r3-inv-badge">RESTRICTED DOSSIER</div>
                  <h3 className="r3-inv-heading">INVESTIGATION FILE</h3>
                  <p className="r3-inv-sub">Classified Vault Intelligence &amp; Financial Forensics</p>
                </div>

                <div className="r3-inv-credits-counter">
                  <small>AVAILABLE CREDITS</small>
                  <strong>{credits} / 5 REMAINING</strong>
                </div>
              </div>

              {/* Investigation Trigger / Status Prompt */}
              {!isInvestigated ? (
                <div className="r3-investigation-trigger-banner">
                  <div className="r3-trigger-icon-box">
                    <Search />
                  </div>
                  <div className="r3-trigger-text">
                    <h4>Confidential Intelligence Sealed</h4>
                    <p>
                      Deploy a senior vault investigator to inspect secret ownership deeds, merchant demand, and hidden balance-sheet encumbrances before committing to auction.
                    </p>
                  </div>
                  <button
                    className="r3-investigate-now-btn"
                    onClick={handlePerformInvestigation}
                    disabled={isInvestigating || credits <= 0}
                  >
                    {isInvestigating ? (
                      <>
                        <Sparkles className="animate-spin" /> Unsealing Vault Docket...
                      </>
                    ) : (
                      <>
                        <Eye /> INVESTIGATE ASSET (-1 CREDIT)
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="r3-investigation-complete-banner">
                  <CheckCircle2 />
                  <div>
                    <strong>INVESTIGATION DOSSIER UNSEALED</strong>
                    <span>All three confidential intelligence dockets have been audited and verified.</span>
                  </div>
                </div>
              )}

              {/* Three Separate Clues: CLUE 01, CLUE 02, CLUE 03 */}
              <div className="r3-clues-dossier-stack">
                {/* CLUE 01 — OWNERSHIP RECORD */}
                <article className={`r3-dossier-clue-item ${isInvestigated ? "is-unfolded" : "is-sealed"}`}>
                  <div className="r3-clue-docket-header">
                    <div className="r3-clue-stamp-pill">CLUE 01</div>
                    <h4 className="r3-clue-docket-title">
                      {isInvestigated ? activeAsset.clues.ownership.title : "CLUE 01 — CONFIDENTIAL OWNERSHIP DEED"}
                    </h4>
                    {isInvestigated ? (
                      <span className="r3-clue-status-tag is-revealed-tag"><CheckCircle2 /> UNSEALED</span>
                    ) : (
                      <span className="r3-clue-status-tag is-locked-tag"><Lock /> SEALED DOCKET</span>
                    )}
                  </div>
                  <div className="r3-clue-docket-body">
                    {isInvestigated ? (
                      <p className="r3-clue-active-text">{activeAsset.clues.ownership.text}</p>
                    ) : (
                      <div className="r3-clue-redacted-box">
                        <p className="r3-clue-placeholder-text">
                          Classified under Gringotts Bank Security Protocol IV. Investigation required to inspect deeds and registry records.
                        </p>
                        <div className="r3-redacted-line-hint" />
                      </div>
                    )}
                  </div>
                </article>

                {/* CLUE 02 — MARKET INTELLIGENCE */}
                <article className={`r3-dossier-clue-item ${isInvestigated ? "is-unfolded" : "is-sealed"}`}>
                  <div className="r3-clue-docket-header">
                    <div className="r3-clue-stamp-pill">CLUE 02</div>
                    <h4 className="r3-clue-docket-title">
                      {isInvestigated ? activeAsset.clues.market.title : "CLUE 02 — MARKET INTELLIGENCE &amp; DEMAND"}
                    </h4>
                    {isInvestigated ? (
                      <span className="r3-clue-status-tag is-revealed-tag"><CheckCircle2 /> UNSEALED</span>
                    ) : (
                      <span className="r3-clue-status-tag is-locked-tag"><Lock /> SEALED DOCKET</span>
                    )}
                  </div>
                  <div className="r3-clue-docket-body">
                    {isInvestigated ? (
                      <p className="r3-clue-active-text">{activeAsset.clues.market.text}</p>
                    ) : (
                      <div className="r3-clue-redacted-box">
                        <p className="r3-clue-placeholder-text">
                          Diagon Alley and European merchant demand metrics sealed pending investigator audit.
                        </p>
                        <div className="r3-redacted-line-hint" />
                      </div>
                    )}
                  </div>
                </article>

                {/* CLUE 03 — FINANCIAL HISTORY */}
                <article className={`r3-dossier-clue-item ${isInvestigated ? "is-unfolded" : "is-sealed"}`}>
                  <div className="r3-clue-docket-header">
                    <div className="r3-clue-stamp-pill">CLUE 03</div>
                    <h4 className="r3-clue-docket-title">
                      {isInvestigated ? activeAsset.clues.financial.title : "CLUE 03 — FINANCIAL HISTORY &amp; CASH FLOW"}
                    </h4>
                    {isInvestigated ? (
                      <span className="r3-clue-status-tag is-revealed-tag"><CheckCircle2 /> UNSEALED</span>
                    ) : (
                      <span className="r3-clue-status-tag is-locked-tag"><Lock /> SEALED DOCKET</span>
                    )}
                  </div>
                  <div className="r3-clue-docket-body">
                    {isInvestigated ? (
                      <p className="r3-clue-active-text">{activeAsset.clues.financial.text}</p>
                    ) : (
                      <div className="r3-clue-redacted-box">
                        <p className="r3-clue-placeholder-text">
                          Recurring cash flow yields and maintenance overhead records restricted.
                        </p>
                        <div className="r3-redacted-line-hint" />
                      </div>
                    )}
                  </div>
                </article>
              </div>

              {/* Part 3: Compact Investigation Findings (Revealed after investigation) */}
              {isInvestigated && (
                <div className="r3-compact-findings-card">
                  <div className="r3-findings-topline">
                    <div className="r3-findings-crest-box">
                      <Scale />
                    </div>
                    <div className="r3-findings-headline-group">
                      <h4>INVESTIGATION FINDINGS</h4>
                      <small>Official Liquidation Audit &amp; Risk Rating</small>
                    </div>
                    <span className={`r3-findings-risk-badge ${
                      activeAsset.findings.risk === "Low Risk"
                        ? "is-low"
                        : activeAsset.findings.risk === "Moderate Risk"
                        ? "is-mod"
                        : "is-high"
                    }`}>
                      {activeAsset.findings.risk}
                    </span>
                  </div>

                  <p className="r3-findings-summary-text">
                    {activeAsset.findings.summary}
                  </p>

                  <div className="r3-findings-metrics-row">
                    <div className="r3-find-item">
                      <span className="f-lbl">Net Cash Recovery</span>
                      <strong className="f-val is-gold">+{activeAsset.findings.netCash} G</strong>
                    </div>
                    <div className="r3-find-item r3-find-item-wide">
                      <span className="f-lbl">Council Recommendation</span>
                      <strong className="f-val">{activeAsset.findings.recommendation}</strong>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Irreversible Confirmation Dialog */}
        {confirmModal && (
          <div className="commit-dialog" role="dialog" aria-modal="true">
            <div>
              <div className="r3-parchment-notice">
                <div className="r3-seal-stamp">AUCTION ORDER</div>
                <h3>CONFIRM ASSET LIQUIDATION</h3>
                <p>
                  You are ordering the emergency auction of <strong>{activeAsset.name}</strong> to raise immediate cash reserves.
                </p>
                <dl className="r3-confirm-table">
                  <div><span>Net Cash Proceeds:</span> <strong>+{activeAsset.saleValue} G</strong></div>
                  <div><span>Book Value Lost:</span> <span>-{activeAsset.bookValue} G</span></div>
                  <div><span>Permanent Concession:</span> <span className="is-danger">-{activeAsset.bookValue - activeAsset.saleValue} G ({activeAsset.discount})</span></div>
                  <div><span>Settlement:</span> <strong>Instant (Turn 0 Unrestricted Gold)</strong></div>
                </dl>
                <p className="is-warning-text">
                  ⚠ This sale cannot be rescinded. The asset will be permanently removed from Gringotts' balance sheet.
                </p>
                <div className="r3-dialog-btns">
                  <button className="lv-primary" onClick={handleConfirmSale}>CONFIRM &amp; STAGE SALE</button>
                  <button className="lv-secondary" onClick={() => setConfirmModal(false)}>CANCEL</button>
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
