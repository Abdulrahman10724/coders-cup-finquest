"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, ArrowLeft, Boxes, CheckCircle2, ChevronRight, Eye } from "lucide-react";
import { assetLiquidationApi } from "@/lib/api/client";
import { galleons } from "./borrower-session";
import { BrassButton, DeskBackground, DocMasthead, DocumentSheet, FieldRow, RedactedStrip, Stamp } from "./design-system";
import {
  assetImage,
  type AssetCard,
  type AssetDetail,
  type AssetMarketplace,
  type InvestigationReport,
  type LiquidationEvaluation,
  type SalePreview,
  type SaleReceipt,
} from "./asset-session";

const CLUES = [
  { key: "ownership" as const, ref: "01", heading: "OWNERSHIP & LEGAL RECORD", sealed: "Classified under Gringotts Bank Security Protocol IV. Investigation required to inspect deeds and registry records." },
  { key: "market" as const, ref: "02", heading: "MARKET INTELLIGENCE", sealed: "Diagon Alley and European merchant demand metrics sealed pending investigator audit." },
  { key: "financial" as const, ref: "03", heading: "FINANCIAL HISTORY", sealed: "Recurring cash flow yields and maintenance overhead records restricted." },
];

function clueText(report: InvestigationReport, key: (typeof CLUES)[number]["key"]): string {
  if (key === "ownership") {
    if (report.confidential_hint) {
      return `Confidential hint: ${report.confidential_hint}${report.strategic_twist ? ` Strategic note: ${report.strategic_twist}` : ""}`;
    }
    const obligations = report.operational_dependency.existing_obligations;
    return `${report.operational_dependency.operational_importance} ${report.operational_dependency.consequences_of_selling}${obligations ? ` Obligations: ${obligations}` : ""}`;
  }
  if (key === "market") return report.future_outlook.market_conditions;
  return `${report.future_outlook.expected_financial_direction} Annual income ${galleons(report.financial_performance.annual_income)}. Annual maintenance ${galleons(report.financial_performance.annual_maintenance)}. Net contribution ${galleons(report.financial_performance.annual_net_contribution)}.`;
}

export function AssetCatalogWorkspace({
  onReturnToDashboard,
  isLocked = false,
}: {
  onReturnToDashboard: () => void;
  isLocked?: boolean;
}) {
  const [market, setMarket] = useState<AssetMarketplace | null>(null);
  const [evaluation, setEvaluation] = useState<LiquidationEvaluation | null>(null);
  const [selected, setSelected] = useState<AssetDetail | null>(null);
  const [report, setReport] = useState<InvestigationReport | null>(null);
  const [preview, setPreview] = useState<SalePreview | null>(null);
  const [receipt, setReceipt] = useState<SaleReceipt | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const saleKeys = useRef<Record<string, string>>({});

  async function loadMarket() {
    setLoading(true);
    setError("");
    try {
      const [listed, scored] = await Promise.all([
        assetLiquidationApi.marketplace(),
        assetLiquidationApi.evaluation().catch(() => null),
      ]);
      setMarket(listed);
      setEvaluation(scored);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The asset catalogue could not be opened.";
      setError(
        message.includes("not been released") || message.includes("not assigned") || message.includes("not been initialized")
          ? `${message} Asset Liquidation needs a released Round 3 scenario and an initialized team session — the Emergency Sandbox alone is not enough.`
          : message,
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadMarket(); }, []);

  async function openAsset(card: AssetCard) {
    setPending(true);
    setError("");
    setPreview(null);
    setReceipt(null);
    try {
      const detail = await assetLiquidationApi.detail(card.asset_id);
      setSelected(detail);
      setReport(detail.investigation_report ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This asset record could not be opened.");
    } finally {
      setPending(false);
    }
  }

  async function investigate() {
    if (!selected || isLocked) return;
    setPending(true);
    setError("");
    try {
      const result = await assetLiquidationApi.investigate(selected.asset_id);
      setReport(result.report);
      setSelected({ ...selected, investigation_status: "investigated" });
      setMarket((current) => current ? { ...current, investigation_credits_remaining: result.investigation_credits_remaining } : current);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The investigation could not be completed.");
    } finally {
      setPending(false);
    }
  }

  async function quoteSale() {
    if (!selected || isLocked) return;
    setPending(true);
    setError("");
    try {
      const quoted = await assetLiquidationApi.preview(selected.asset_id);
      if (quoted.state_changed) {
        setError("The sale preview reported a state change. Confirm was not offered.");
        return;
      }
      setPreview(quoted);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The sale could not be quoted.");
    } finally {
      setPending(false);
    }
  }

  async function confirmSale() {
    if (!selected || !preview || isLocked) return;
    const idempotencyKey = saleKeys.current[selected.asset_id] ?? crypto.randomUUID();
    saleKeys.current[selected.asset_id] = idempotencyKey;
    setPending(true);
    setError("");
    try {
      const sold = await assetLiquidationApi.sell(selected.asset_id, idempotencyKey);
      setReceipt(sold);
      setPreview(null);
      setSelected({ ...selected, sale_status: "sold" });
      await loadMarket();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The sale was not confirmed.");
    } finally {
      setPending(false);
    }
  }

  async function completeDesk() {
    setPending(true);
    setError("");
    try {
      setEvaluation(await assetLiquidationApi.complete());
      await loadMarket();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Asset liquidation could not be completed.");
    } finally {
      setPending(false);
    }
  }

  const credits = market?.investigation_credits_remaining ?? 0;
  const soldCount = market?.assets_sold ?? 0;
  const maxSales = market?.max_sales ?? 3;
  const completed = Boolean(evaluation?.completed);
  const frozen = isLocked || completed;

  if (selected) {
    const investigated = selected.investigation_status === "investigated" || report !== null;
    const sold = selected.sale_status === "sold";
    return (
      <DeskBackground className="r3-air-screen" aria-label="Gringotts Asset Investigation Record">
        <DocumentSheet className="r3-air-doc">
          <Stamp tone="umber" className="r3-air-stamp r3-air-stamp-confidential">CONFIDENTIAL</Stamp>
          {sold ? <Stamp tone="verdigris" className="r3-air-stamp r3-air-stamp-order">SOLD</Stamp> : null}
          <DocMasthead
            className="r3-air-masthead"
            organization="Gringotts Banking Corporation"
            title="Asset Investigation Record"
            reference={`Ref. GBC-AIR-${selected.asset_id.toUpperCase()}`}
            status={`Status: ${investigated ? "COMPLETE" : "SEALED"} · File copy — vault audit`}
          >
            <figure className="r3-air-photo">
              <Image src={assetImage(selected.asset_id)} alt={selected.name} fill priority sizes="148px" className="r3-air-photo-img" />
            </figure>
          </DocMasthead>
          <div className="r3-air-asset-block">
            <h2 className="r3-air-asset-name">{selected.name}</h2>
            <dl className="r3-air-fields r3-field-grid">
              <FieldRow label="Asset">{selected.name}</FieldRow>
              <FieldRow label="Category">{selected.category}</FieldRow>
              <FieldRow label="Book Value" mono>{galleons(selected.book_value)}</FieldRow>
              <FieldRow label="Net Proceeds" mono>{galleons(selected.net_selling_price)}</FieldRow>
              <FieldRow label="Immediate Loss" mono>{galleons(selected.immediate_loss)}</FieldRow>
              <FieldRow label="Indicators">{selected.indicators.join(", ") || "None published"}</FieldRow>
            </dl>
            <p className="r3-air-description">{selected.description}</p>
          </div>
          <section className="r3-air-section" aria-labelledby="r3-air-clues-heading">
            <div className="r3-air-section-head">
              <h3 id="r3-air-clues-heading">CONFIDENTIAL INVESTIGATION RECORD</h3>
              {!investigated ? (
                <BrassButton className="r3-air-btn-gold" onClick={() => void investigate()} disabled={pending || frozen || credits <= 0}>
                  {credits <= 0 ? "NO CREDITS REMAINING" : "UNSEAL RECORD (−1 CREDIT)"}
                </BrassButton>
              ) : null}
            </div>
            {CLUES.map((entry) => (
              <div key={entry.key} className={`r3-air-clue ${investigated && report ? "is-open" : "is-sealed"}`}>
                <div className="r3-air-clue-head">
                  <span className="r3-air-clue-ref">CLUE {entry.ref}</span>
                  <h4>{entry.heading}</h4>
                </div>
                {investigated && report ? <p className="r3-air-clue-body">{clueText(report, entry.key)}</p> : <RedactedStrip className="r3-air-clue-body is-redacted">{entry.sealed}</RedactedStrip>}
              </div>
            ))}
          </section>
          {investigated && report ? (
            <section className="r3-air-section" aria-labelledby="r3-air-findings-heading">
              <h3 id="r3-air-findings-heading">INVESTIGATION FINDINGS</h3>
              <dl className="r3-air-findings">
                <FieldRow label="Annual income">{galleons(report.financial_performance.annual_income)}</FieldRow>
                <FieldRow label="Annual maintenance">{galleons(report.financial_performance.annual_maintenance)}</FieldRow>
                <FieldRow label="Net contribution">{galleons(report.financial_performance.annual_net_contribution)}</FieldRow>
                <FieldRow label="Market uncertainty">{report.future_outlook.market_uncertainty ? "Marked uncertain" : "Not marked uncertain"}</FieldRow>
              </dl>
            </section>
          ) : null}
          <p className="r3-air-credits">INVESTIGATION CREDITS REMAINING: <strong>{credits}</strong></p>
          {error ? <p className="r3-neg-note" role="alert">{error}</p> : null}
          {receipt ? <p className="r3-air-staged-note">Sale recorded. Shared liquidity is now {galleons(receipt.liquidity_after)}. Credited {galleons(receipt.net_proceeds)}.</p> : null}
          <footer className="r3-air-actions">
            <BrassButton variant="secondary" className="r3-air-btn-mute" onClick={() => { setSelected(null); setReport(null); setPreview(null); }}>BACK TO ASSET CATALOGUE</BrassButton>
            {sold ? <span className="r3-air-staged-note">This asset is already sold.</span> : (
              <BrassButton className="r3-air-btn-gold" onClick={() => void quoteSale()} disabled={pending || frozen || soldCount >= maxSales}>
                {soldCount >= maxSales ? "SALE QUOTA REACHED" : "PROCEED TO LIQUIDATION DECISION"}
              </BrassButton>
            )}
          </footer>
        </DocumentSheet>
        {preview ? (
          <div className="commit-dialog r3-air-sale-dialog" role="dialog" aria-modal="true" aria-labelledby="r3-sale-title">
            <div>
              <div className="r3-parchment-notice r3-air-sale-sheet">
                <Stamp tone="brass" className="r3-seal-stamp">AUCTION ORDER</Stamp>
                <h3 id="r3-sale-title">CONFIRM ASSET LIQUIDATION</h3>
                <p>The vault quoted this sale. The figure is not calculated in the browser, and this preview has not moved any gold.</p>
                <dl className="r3-confirm-table">
                  <div><span>Net Cash Proceeds:</span> <strong>{galleons(preview.net_proceeds)}</strong></div>
                  <div><span>Book Value:</span> <span>{galleons(preview.book_value)}</span></div>
                  <div><span>Immediate Loss:</span> <span className="is-danger">{galleons(preview.immediate_loss)}</span></div>
                  <div><span>Preview:</span> <strong>{preview.state_changed ? "Changed" : "Read only"}</strong></div>
                </dl>
                <p className="is-warning-text"><AlertTriangle aria-hidden="true" /> Confirming posts the sale and credits this net amount once.</p>
                <div className="r3-dialog-btns">
                  <BrassButton className="r3-air-btn-gold" onClick={() => void confirmSale()} disabled={pending}>CONFIRM SALE</BrassButton>
                  <BrassButton variant="secondary" className="r3-air-btn-mute" onClick={() => setPreview(null)}>CANCEL</BrassButton>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </DeskBackground>
    );
  }

  return (
    <section className="r3-asset-catalogue-screen" aria-label="Gringotts Bank Asset Catalogue">
      <header className="r3-catalogue-header">
        <div className="r3-catalogue-header-left">
          <button className="r3-return-dash-btn" onClick={onReturnToDashboard}><ArrowLeft /> RETURN TO TREASURY DASHBOARD</button>
          <div className="r3-catalogue-titles">
            <span className="eyebrow">Track 02 · Distressed Sales</span>
            <h2>CHAMBER OF LAST RESORTS · ASSET CATALOGUE</h2>
            <p className="r3-catalogue-sub">Ten bank assets published by the liquidation desk. Prices and cash credits come from that desk.</p>
          </div>
        </div>
        <div className="r3-catalogue-metrics-strip">
          <div className="r3-cat-metric-box is-credit-metric">
            <Eye />
            <div>
              <small>INVESTIGATION CREDITS</small>
              <strong className="r3-credit-val">{credits} / {market?.investigation_limit ?? 5} REMAINING</strong>
            </div>
          </div>
          <div className="r3-cat-metric-box is-quota-metric">
            <Boxes />
            <div>
              <small>LIQUIDATION QUOTA</small>
              <strong className={`r3-quota-val ${soldCount >= maxSales ? "is-limit" : ""}`}>{soldCount} / {maxSales} MAXIMUM SALES</strong>
            </div>
          </div>
        </div>
      </header>
      {error ? <p className="r3-neg-note" role="alert">{error}</p> : null}
      {loading ? <p className="r3-neg-note">Opening the vault catalogue…</p> : null}
      {completed ? (
        <div className="r3-track-locked-banner" style={{ marginBottom: "22px" }}>
          <CheckCircle2 />
          <span>Asset liquidation is complete. Further sales and investigations are closed.</span>
        </div>
      ) : null}
      <div className="r3-catalogue-products-grid">
        {(market?.assets ?? []).map((asset) => {
          const sold = asset.sale_status === "sold";
          const investigated = asset.investigation_status === "investigated";
          return (
            <article key={asset.asset_id} className={`r3-catalogue-card ${sold ? "is-sold-card" : ""}`}>
              <div className="r3-card-media-wrapper">
                <Image src={assetImage(asset.asset_id)} alt={asset.name} fill sizes="(max-width: 768px) 100vw, 25vw" className="r3-card-product-img" />
                <div className="r3-card-media-gradient" />
                <div className="r3-card-status-badges">
                  <span className={investigated ? "r3-badge-investigated" : "r3-badge-uninvestigated"}>{investigated ? "INVESTIGATED" : "NOT INVESTIGATED"}</span>
                  {sold ? <span className="r3-badge-sold-stamp">SOLD</span> : null}
                </div>
              </div>
              <div className="r3-card-product-info">
                <span className="r3-product-category">{asset.category}</span>
                <h3 className="r3-product-name">{asset.name}</h3>
                <div className="r3-product-pricing-row">
                  <div className="r3-price-col"><small>Book Value</small><strong className="r3-book-value">{galleons(asset.book_value)}</strong></div>
                  <div className="r3-price-col r3-price-right"><small>Net Proceeds</small><span className="r3-sale-estimate">{galleons(asset.net_selling_price)}</span></div>
                </div>
                <button className="r3-card-investigate-btn" onClick={() => void openAsset(asset)}>
                  <Eye />
                  <span>{investigated ? "VIEW DOSSIER" : "INVESTIGATE"}</span>
                  <ChevronRight />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <section className="r3-air-section" aria-label="Sales history">
        <h3>SALES HISTORY</h3>
        <p>{soldCount === 0 ? "No assets have been sold." : `${soldCount} sold. ${market?.sale_allowance_remaining ?? 0} sales remain.`}</p>
        <ul>
          {(market?.assets ?? []).filter((asset) => asset.sale_status === "sold").map((asset) => (
            <li key={asset.asset_id}>{asset.name} · net {galleons(asset.net_selling_price)}</li>
          ))}
        </ul>
        {evaluation ? (
          <p>Cash raised {galleons(evaluation.total_net_cash_raised)}. Book loss {galleons(evaluation.total_immediate_book_value_loss)}. Horizon net contribution {galleons(evaluation.horizon_net_contribution_sacrificed)}.</p>
        ) : null}
        <BrassButton className="r3-air-btn-gold" onClick={() => void completeDesk()} disabled={pending || completed || soldCount < (market?.minimum_sales_for_completion ?? 1)}>
          {completed ? "EVALUATION SEALED" : "COMPLETE ASSET LIQUIDATION"}
        </BrassButton>
      </section>
    </section>
  );
}
