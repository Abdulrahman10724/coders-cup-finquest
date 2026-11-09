"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowLeft, CheckCircle2, ChevronRight, Coins, Eye, FileText,
  Flame, Landmark, Lock, Search, ShieldAlert, Sparkles, Zap,
  Boxes, Award, Clock3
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
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Seized from the estate of Lord Septimus Black following unpaid vault storage arrears in 1892. Held securely in high-security Tier 4 vaults.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Antiquity dealers and celestial guilds in Diagon Alley seek authentic astrological relics. Active bidder pool guarantees rapid sale execution.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Appraised by the High Council at 380 G. Generates zero recurring income and requires no ongoing enchanted maintenance.",
      },
    },
    findings: {
      summary: "High immediate market liquidity. Rapid cash execution with minimal balance sheet friction.",
      netCash: 320,
      risk: "Low Risk",
      recommendation: "Prime candidate for early liquidation to capture +320 G instantly.",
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
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Direct bank reserve ingot cast by master goblin metalsmiths in the Gringotts Subterranean Foundry. Fully registered in bank reserves.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Directly convertible on the London magical bullion exchange with near-zero transaction friction. Tightest bid-ask spread in Diagon Alley.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Standard tier-one reserve asset. Free from legal liens, Wizengamot permits, or counterparty claims.",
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
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Freehold commercial deed acquired via debt foreclosure from an insolvent apothecary guild. Registered with the Department of Magical Housing.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Prime commercial frontage in the Diagon retail district. Retail real estate prices temporarily depressed due to depositor panic.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Currently leased for 28 G quarterly rental income. Irreversible liquidation permanently eliminates this recurring cash yield.",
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
    tag: "Hazardous Asset",
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Seized by Gringotts vault guards from an illicit dark wizard smuggling operation. Held under Department for Regulation of Magical Creatures permits.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "High demand among certified dragon sanctuaries and specialized European alchemists. Requires Ministry transfer dispensation.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Requires active thermal stasis runes costing 6 G per turn in security maintenance. Ongoing drain on bank operating budget.",
      },
    },
    findings: {
      summary: "Eliminates dangerous containment operating expenses while realizing +250 G in immediate cash.",
      netCash: 250,
      risk: "Moderate Risk",
      recommendation: "Favourable liquidation to remove hazardous maintenance costs.",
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
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Centuries-old commemorative lead-gold vessels crafted in honour of Flamel. Displayed in the Gringotts Ceremonial Archive.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Prestigious institutional collector interest from Beauxbatons Academy and continental alchemical museums.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Static heritage piece. Liquidation carries slight Council sentimental discontent but zero balance sheet contagion.",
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
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Official perpetual gilt debt certificate backed by the Department of Magical Taxation. Direct sovereign obligation.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Slight pricing concession due to secondary market liquidity tightening. Readily purchased by institutional wizarding banks.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Yields 4% per cycle with statutory government backing. Zero historical default rate.",
      },
    },
    findings: {
      summary: "Predictable sovereign debt auction that executes without legal or regulatory delay.",
      netCash: 230,
      risk: "Low Risk",
      recommendation: "Liquidate safely to inject +230 G without operational encumbrance.",
    },
  },
  {
    id: "phoenix-feathers",
    name: "Parcel of Fawkes Ancestral Feathers",
    category: "Magical Artefacts",
    bookValue: 160,
    saleValue: 140,
    discount: "12.5% discount",
    image: "/assets/r2-shadow.jpg",
    tag: "Core Wand Material",
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Ultra-rare wandmaker core reserve pledged as collateral by an antique wandmaker guild founder in 1914.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Garrick Ollivander and prominent European wandwrights bid aggressively whenever authentic phoenix plumes enter the market.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Stored in enchanted vacuum chests. Zero maintenance overhead and pristine condition grade.",
      },
    },
    findings: {
      summary: "Eager private buyer demand ensures an instant sale with one of the lowest liquidation discounts (12.5%).",
      netCash: 140,
      risk: "Low Risk",
      recommendation: "Highly efficient liquidation for rapid vault cash generation.",
    },
  },
  {
    id: "mine-cart-fleet",
    name: "Subterranean Vault Mine Carts (x6)",
    category: "Banking Equipment",
    bookValue: 120,
    saleValue: 90,
    discount: "25.0% discount",
    image: "/assets/vaults.jpg",
    tag: "Surplus Equipment",
    clues: {
      ownership: {
        title: "CLUE 01 — OWNERSHIP RECORD",
        text: "Surplus heavy-duty iron track carts formerly allocated to the decommissioned 600-series lower level tunnels.",
      },
      market: {
        title: "CLUE 02 — MARKET INTELLIGENCE",
        text: "Regional dragon reserves, goblin engineering guilds, and deep mining operations seek rugged transport equipment.",
      },
      financial: {
        title: "CLUE 03 — FINANCIAL HISTORY",
        text: "Carries 25% equipment depreciation on the bank's operational register. Capital loss is largely accounting write-off.",
      },
    },
    findings: {
      summary: "Disposes of non-essential operational equipment with zero strategic or reputational fallout.",
      netCash: 90,
      risk: "Low Risk",
      recommendation: "Ideal for rounding out cash reserves without sacrificing valuable collateral.",
    },
  },
];

interface AssetCatalogProps {
  onReturnToDashboard: () => void;
  onActionStaged: (action: CrisisAction) => void;
  stagedAssetKeys: string[];
  isLocked?: boolean;
}

export function AssetCatalogWorkspace({
  onReturnToDashboard,
  onActionStaged,
  stagedAssetKeys,
  isLocked = false,
}: AssetCatalogProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [investigatedIds, setInvestigatedIds] = useState<string[]>([]);
  const [investigationCredits, setInvestigationCredits] = useState<number>(5);
  const [isInvestigating, setIsInvestigating] = useState<boolean>(false);
  const [confirmModal, setConfirmModal] = useState<boolean>(false);

  const soldCount = stagedAssetKeys.length;
  const activeAsset = ASSET_CATALOGUE.find((a) => a.id === selectedAssetId);

  // Trigger investigation on active asset
  const handlePerformInvestigation = () => {
    if (!activeAsset || investigatedIds.includes(activeAsset.id) || investigationCredits <= 0) return;

    setIsInvestigating(true);
    setTimeout(() => {
      setInvestigatedIds((prev) => [...prev, activeAsset.id]);
      setInvestigationCredits((prev) => Math.max(0, prev - 1));
      setIsInvestigating(false);
    }, 700);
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
  // VIEW 2: ASSET INVESTIGATION PAGE (DEDICATED FULL-SCREEN DOSSIER)
  // ══════════════════════════════════════════════════════════════════════════════
  if (selectedAssetId && activeAsset) {
    const isInvestigated = investigatedIds.includes(activeAsset.id);
    const isSold = stagedAssetKeys.includes(activeAsset.id);

    return (
      <section className="r3-asset-detail-screen" aria-label="Asset Investigation Dossier">
        {/* Top Navigation & Credit Counter Bar */}
        <header className="r3-detail-topbar">
          <button className="r3-back-catalogue-btn" onClick={() => setSelectedAssetId(null)}>
            <ArrowLeft /> BACK TO ASSET CATALOGUE
          </button>

          <div className="r3-detail-credits-badge">
            <Eye />
            <span>INVESTIGATION CREDITS:</span>
            <strong>{investigationCredits} / 5 REMAINING</strong>
          </div>
        </header>

        {isLocked && (
          <div className="r3-track-locked-banner" style={{ margin: "16px 0 0" }}>
            <CheckCircle2 />
            <span>Asset Liquidation decisions are locked in. Viewing canonical auction dossiers in read-only audit mode.</span>
          </div>
        )}

        {/* Dedicated 2-Section Investigation Dossier */}
        <div className="r3-asset-dossier-layout">
          {/* LEFT SECTION — ASSET IMAGE & COMMERCIAL PROFILE */}
          <div className="r3-dossier-left-col">
            <div className="r3-dossier-image-frame">
              <Image
                src={activeAsset.image}
                alt={activeAsset.name}
                fill
                sizes="(max-width: 900px) 100vw, 42vw"
                className="r3-dossier-img"
              />
              <div className="r3-dossier-image-gradient" />
              <div className="r3-dossier-category-pill">
                <span>{activeAsset.category}</span>
              </div>
            </div>

            <div className="r3-dossier-meta-card">
              <h2 className="r3-dossier-asset-name">{activeAsset.name}</h2>
              <span className="r3-dossier-tag">{activeAsset.tag}</span>

              <div className="r3-dossier-values-grid">
                <div className="r3-val-box">
                  <small>Book Value</small>
                  <strong>{activeAsset.bookValue.toLocaleString("en-GB")} G</strong>
                </div>
                <div className="r3-val-box is-highlight">
                  <small>Net Auction Proceeds</small>
                  <strong className="is-gold">+{activeAsset.saleValue.toLocaleString("en-GB")} G</strong>
                </div>
                <div className="r3-val-box">
                  <small>Realized Concession</small>
                  <span className="is-danger">-{activeAsset.bookValue - activeAsset.saleValue} G ({activeAsset.discount})</span>
                </div>
                <div className="r3-val-box">
                  <small>Settlement Speed</small>
                  <span>Instant (Turn 0)</span>
                </div>
              </div>

              {/* SEPARATE LIQUIDATION ACTION */}
              <div className="r3-dossier-action-area">
                <div className="r3-action-label-strip">
                  <span>LIQUIDATION ACTION</span>
                  <small>Max 3 sales allowed · {soldCount}/3 staged</small>
                </div>

                {isSold ? (
                  <div className="r3-dossier-staged-notice">
                    <CheckCircle2 />
                    <span>AUCTION ORDER STAGED IN ACTION PLAN (+{activeAsset.saleValue} G)</span>
                  </div>
                ) : isLocked ? (
                  <div className="r3-track-locked-badge">
                    <CheckCircle2 /> Decisions Locked In (Read-Only)
                  </div>
                ) : soldCount >= 3 ? (
                  <button className="r3-station-enter-btn is-disabled-lock" disabled>
                    <Lock /> MAXIMUM 3 ASSET SALES COMPLETED
                  </button>
                ) : (
                  <button className="lv-primary r3-liquidate-now-btn" onClick={() => setConfirmModal(true)}>
                    <Zap /> LIQUIDATE ASSET (+{activeAsset.saleValue} G)
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SECTION — THREE INVESTIGATION CLUES & FINDINGS */}
          <div className="r3-dossier-right-col">
            {/* Investigation Status Header */}
            <div className="r3-dossier-intel-header">
              <div className="r3-intel-title-group">
                <span className="eyebrow">Department of Treasury Intelligence</span>
                <h3>ASSET INVESTIGATION DOSSIER</h3>
              </div>

              <div className="r3-intel-status-pill">
                {isInvestigated ? (
                  <span className="is-investigated-badge"><CheckCircle2 /> INVESTIGATED</span>
                ) : (
                  <span className="is-uninvestigated-badge"><Eye /> NOT INVESTIGATED</span>
                )}
              </div>
            </div>

            {/* If not yet investigated, offer investigate action */}
            {!isInvestigated ? (
              <div className="r3-investigation-prompt-card">
                <div className="r3-prompt-icon-box">
                  <Search />
                </div>
                <h4>Classified Intelligence Required</h4>
                <p>
                  Deploy an emergency investigator to examine ownership deeds, merchant demand, and hidden encumbrances before committing this asset to distressed auction.
                </p>
                <div className="r3-prompt-action-row">
                  <button
                    className="lv-primary r3-trigger-investigation-btn"
                    onClick={handlePerformInvestigation}
                    disabled={isInvestigating || investigationCredits <= 0}
                  >
                    {isInvestigating ? (
                      <>
                        <Sparkles className="animate-spin" /> Unsealing Vault Archives...
                      </>
                    ) : (
                      <>
                        <Eye /> INVESTIGATE ASSET (1 Credit)
                      </>
                    )}
                  </button>
                  <small className="r3-credits-cost-note">
                    {investigationCredits > 0
                      ? `${investigationCredits} credits remaining`
                      : "Zero credits remaining — no further investigations available"}
                  </small>
                </div>
              </div>
            ) : null}

            {/* Three Distinct Clue Sections */}
            <div className={`r3-clues-container ${!isInvestigated ? "is-blurred-preview" : "is-revealed"}`}>
              {/* CLUE 01 */}
              <article className="r3-clue-card">
                <div className="r3-clue-badge">
                  <span>CLUE 01</span>
                </div>
                <div className="r3-clue-content">
                  <h5>{activeAsset.clues.ownership.title}</h5>
                  <p>{isInvestigated ? activeAsset.clues.ownership.text : "Classified ownership deeds and security tier records locked under goblin seal."}</p>
                </div>
              </article>

              {/* CLUE 02 */}
              <article className="r3-clue-card">
                <div className="r3-clue-badge">
                  <span>CLUE 02</span>
                </div>
                <div className="r3-clue-content">
                  <h5>{activeAsset.clues.market.title}</h5>
                  <p>{isInvestigated ? activeAsset.clues.market.text : "Diagon Alley and European merchant demand metrics sealed pending investigator audit."}</p>
                </div>
              </article>

              {/* CLUE 03 */}
              <article className="r3-clue-card">
                <div className="r3-clue-badge">
                  <span>CLUE 03</span>
                </div>
                <div className="r3-clue-content">
                  <h5>{activeAsset.clues.financial.title}</h5>
                  <p>{isInvestigated ? activeAsset.clues.financial.text : "Recurring cash flow yields and maintenance overhead records restricted."}</p>
                </div>
              </article>
            </div>

            {/* INVESTIGATION FINDINGS (Revealed upon investigation) */}
            {isInvestigated && (
              <div className="r3-findings-card">
                <div className="r3-findings-header">
                  <span className="r3-findings-crest">G</span>
                  <div>
                    <h4>INVESTIGATION FINDINGS</h4>
                    <small>Official Liquidation Assessment</small>
                  </div>
                  <span className={`r3-risk-pill ${activeAsset.findings.risk === "Low Risk" ? "is-low" : activeAsset.findings.risk === "Moderate Risk" ? "is-mod" : "is-high"}`}>
                    {activeAsset.findings.risk}
                  </span>
                </div>

                <p className="r3-findings-summary">{activeAsset.findings.summary}</p>

                <div className="r3-findings-footer">
                  <div className="r3-findings-metric">
                    <span>Net Proceeds Yield:</span>
                    <strong className="is-gold">+{activeAsset.findings.netCash} G</strong>
                  </div>
                  <div className="r3-findings-rec">
                    <span>Guidance:</span>
                    <em>{activeAsset.findings.recommendation}</em>
                  </div>
                </div>
              </div>
            )}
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
                  <div><span>Net Cash Proceeds:</span> <strong className="is-gold">+{activeAsset.saleValue} G</strong></div>
                  <div><span>Book Valuation Lost:</span> <span>-{activeAsset.bookValue} G</span></div>
                  <div><span>Realized Discount:</span> <span className="is-danger">{activeAsset.discount}</span></div>
                </dl>
                <p className="is-warning-text">
                  ⚠ This decision is irreversible. The asset will be permanently auctioned and removed from Gringotts&apos; balance sheet.
                </p>
                <div className="r3-dialog-btns">
                  <button className="lv-primary" onClick={handleConfirmSale}>CONFIRM &amp; STAGE AUCTION</button>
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
  // VIEW 1: ASSET CATALOGUE — PREMIUM SHOPPING WEBSITE STYLE
  // ══════════════════════════════════════════════════════════════════════════════
  return (
    <section className="r3-asset-catalogue-screen" aria-label="Gringotts Asset Catalogue">
      {/* Catalogue Header */}
      <header className="r3-catalogue-header">
        <div className="r3-catalogue-title-col">
          <button className="r3-return-dash-btn" onClick={onReturnToDashboard}>
            <ArrowLeft /> RETURN TO TREASURY DASHBOARD
          </button>
          <div className="r3-catalogue-headline-group">
            <span className="eyebrow">Station 02 · Distressed Treasury Auctions</span>
            <h2>CHAMBER OF LAST RESORTS — ASSET CATALOGUE</h2>
          </div>
        </div>

        {/* Header Right: Prominent Credits & Sales Quotas */}
        <div className="r3-catalogue-metrics-strip">
          <div className="r3-cat-metric-box">
            <Eye />
            <div>
              <small>INVESTIGATION CREDITS</small>
              <strong>{investigationCredits} / 5 REMAINING</strong>
            </div>
          </div>
          <div className="r3-cat-metric-div" />
          <div className="r3-cat-metric-box">
            <Coins />
            <div>
              <small>AUCTION SALES STAGED</small>
              <strong>{soldCount} / 3 MAXIMUM</strong>
            </div>
          </div>
        </div>
      </header>

      {isLocked && (
        <div className="r3-track-locked-banner" style={{ margin: "16px 0" }}>
          <CheckCircle2 />
          <span>Asset Liquidation decisions are locked in. Viewing canonical auction catalogue in read-only audit mode.</span>
        </div>
      )}

      {/* Catalogue Sub-Banner / Guidance */}
      <div className="r3-catalogue-guidance-bar">
        <p>
          Select an asset to examine its confidential dossier. Use your <strong>{investigationCredits} investigation credits</strong> to uncover ownership records, market intelligence, and valuation risks before committing to irreversible distressed auctions.
        </p>
      </div>

      {/* Product Listing Grid (Ecommerce Catalogue Style) */}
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
              {/* 1. Large Asset Image (Primary visual element) */}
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

              {/* 2. Product Details (Clean & Minimalist: Name, Category, Book Value, Action) */}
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

                {/* 3. Investigate Action Button */}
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

