"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronDown, Coins, FileCheck2, LockKeyhole, Menu, NotebookPen, Save, Shield, Vault, X } from "lucide-react";
import { ApiError, financeApi, treasuryApi } from "@/lib/api/client";
import type { RoundTwoBorrower, RoundTwoDraft, TreasuryToolSummary } from "@/types/api";
import { Notebook } from "./treasury-primitives";
import { GoblinsBalance, MaraudersMap, MinistryAudit, Pensieve, RecordsDesk, SnapeClues, TimeTurner, TOOL_ICONS, ToolUnavailable, VeritaserumDesk, Wizengamot } from "./treasury-tools";
import { useTreasuryWorkspace } from "./use-treasury-workspace";

const amountPattern = /^\d+(?:\.\d{1,4})?$/;
const friendlyError = (reason: unknown, fallback: string) => reason instanceof ApiError && reason.status === 409 ? `${reason.message} Reload the latest record before retrying.` : reason instanceof Error ? reason.message : fallback;

function AllocationDesk({ borrower, scenario, draft, value, disabled, onChange }: { borrower: RoundTwoBorrower; scenario: NonNullable<ReturnType<typeof useTreasuryWorkspace>["scenario"]>; draft: RoundTwoDraft; value: string; disabled: boolean; onChange: (value: string) => void }) {
  const localInvalid = Boolean(value && !amountPattern.test(value));
  const shortfall = draft.calculations.borrower_shortfalls[borrower.key];
  return <article className="allocation-card">
    <header><div><span>{borrower.context.category ? String(borrower.context.category) : "Borrower dossier"}</span><h3>{borrower.name}</h3></div><strong>{borrower.requested_amount} {scenario.currency_unit}<small>requested</small></strong></header>
    <p>{borrower.context.summary ? String(borrower.context.summary) : "Review released records before assigning treasury funds."}</p>
    <label>Proposed allocation<span><input aria-label={`Allocation for ${borrower.name}`} inputMode="decimal" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} aria-invalid={localInvalid}/><b>{scenario.currency_unit}</b></span></label>
    <div className="allocation-meta"><span>Minimum {borrower.minimum_loan}</span><span>Maximum {borrower.maximum_loan ?? "scenario limit"}</span><span>Saved shortfall {shortfall ?? "—"}</span></div>
    {localInvalid ? <p className="field-error">Enter a positive numeric amount with no more than four decimal places.</p> : null}
  </article>;
}

function TreasuryPanel({ scenario, draft, dirty, contract, saveBusy, finalizeBusy, onSave, onFinalize }: { scenario: NonNullable<ReturnType<typeof useTreasuryWorkspace>["scenario"]>; draft: RoundTwoDraft; dirty: boolean; contract: ReturnType<typeof useTreasuryWorkspace>["contract"]; saveBusy: boolean; finalizeBusy: boolean; onSave: () => void; onFinalize: () => void }) {
  return <aside className="treasury-summary" aria-label="Treasury allocation status">
    <header><Vault aria-hidden="true"/><div><span className="eyebrow">Official treasury</span><h2>{scenario.treasury_amount} {scenario.currency_unit}</h2></div></header>
    <dl><div><dt>Saved allocation</dt><dd>{draft.calculations.total_allocated} {scenario.currency_unit}</dd></div><div><dt>Saved reserve</dt><dd>{draft.calculations.remaining_treasury} {scenario.currency_unit}</dd></div><div><dt>Required reserve</dt><dd>{scenario.reserve_requirement} {scenario.currency_unit}</dd></div><div><dt>Draft revision</dt><dd>{draft.revision}</dd></div></dl>
    {dirty ? <p className="pending-ledger"><AlertTriangle aria-hidden="true"/> Unsaved edits are not included in these authoritative totals.</p> : <p className="saved-ledger"><CheckCircle2 aria-hidden="true"/> Totals verified by the backend ledger.</p>}
    <button className="button button-gold" disabled={saveBusy || Boolean(contract)} onClick={onSave}><Save aria-hidden="true"/>{saveBusy ? "Saving draft…" : "Save & validate draft"}</button>
    <button className="button button-outline" disabled={finalizeBusy || dirty || Boolean(contract)} onClick={onFinalize}><FileCheck2 aria-hidden="true"/>{finalizeBusy ? "Sealing contract…" : contract ? "Contract finalized" : "Finalize loan contract"}</button>
    {contract ? <div className="contract-seal"><Shield aria-hidden="true"/><p><strong>Immutable contract sealed</strong><span>{new Date(contract.finalized_at).toLocaleString()}</span><small>Evaluation remains {contract.evaluation_status}; it does not block Round 3 handoff.</small></p></div> : null}
  </aside>;
}

export function TreasuryWorkspace() {
  const state = useTreasuryWorkspace();
  const [activeTool, setActiveTool] = useState(""); const [borrowerKey, setBorrowerKey] = useState("");
  const [allocations, setAllocations] = useState<Record<string, string>>({}); const [justification, setJustification] = useState("");
  const [dirty, setDirty] = useState(false); const [saveBusy, setSaveBusy] = useState(false); const [finalizeBusy, setFinalizeBusy] = useState(false);
  const [actionError, setActionError] = useState(""); const [notice, setNotice] = useState(""); const [notebookOpen, setNotebookOpen] = useState(false); const [railOpen, setRailOpen] = useState(false);
  const finalizeKey = useRef("");

  const effectiveBorrowerKey = borrowerKey || state.scenario?.borrowers[0]?.key || "";
  const effectiveToolKey = activeTool || state.registry?.tools.find((tool) => tool.status === "available")?.key || state.registry?.tools[0]?.key || "";
  const selectedTool = state.registry?.tools.find((tool) => tool.key === effectiveToolKey);
  const borrower = state.scenario?.borrowers.find((item) => item.key === effectiveBorrowerKey);
  const currentAllocations = dirty ? allocations : Object.fromEntries(state.scenario?.borrowers.map((item) => [item.key, state.draft?.allocations[item.key] ?? "0"]) ?? []);
  const currentJustification = dirty ? justification : state.draft?.justification ?? "";
  const inputValid = Object.values(currentAllocations).every((value) => amountPattern.test(value));

  function selectTool(tool: TreasuryToolSummary) { setActiveTool(tool.key); setRailOpen(false); if (tool.status === "available") void treasuryApi.receipt(tool.key, "opened", effectiveBorrowerKey).catch(() => undefined); }
  function updateAllocation(key: string, value: string) { setAllocations({ ...currentAllocations, [key]: value }); setJustification(currentJustification); setDirty(true); setNotice(""); }

  async function saveDraft() {
    if (!state.draft || !inputValid) { setActionError("Correct the allocation fields before sending them to the official ledger."); return; }
    setSaveBusy(true); setActionError(""); setNotice("");
    try { const saved = await financeApi.saveDraft({ allocations: currentAllocations, justification: currentJustification, evidence_references: state.draft.evidence_references, expected_revision: state.draft.revision }); state.setDraft(saved); setDirty(false); setNotice("Draft saved and validated by the official ledger."); }
    catch (reason) { setActionError(friendlyError(reason, "The draft could not be saved.")); }
    finally { setSaveBusy(false); }
  }

  async function finalize() {
    if (!state.draft || dirty) return;
    if (!window.confirm("Finalize this loan contract? A finalized contract is immutable.")) return;
    if (!finalizeKey.current) finalizeKey.current = crypto.randomUUID();
    setFinalizeBusy(true); setActionError("");
    try { const contract = await financeApi.finalize({ idempotency_key: finalizeKey.current, expected_revision: state.draft.revision }); state.setContract(contract); setNotice("The loan contract is finalized and immutable."); }
    catch (reason) { setActionError(friendlyError(reason, "The loan contract could not be finalized.")); }
    finally { setFinalizeBusy(false); }
  }

  const toolContent = useMemo(() => {
    if (!selectedTool || !effectiveBorrowerKey || !state.scenario || !state.draft) return null;
    if (selectedTool.status !== "available") return <ToolUnavailable tool={selectedTool}/>;
    const common = { borrowerKey: effectiveBorrowerKey, evidence: state.evidence, tool: selectedTool };
    switch (selectedTool.key) {
      case "veritaserum": return <VeritaserumDesk {...common}/>;
      case "pensieve": return <Pensieve {...common} unit={state.scenario.currency_unit}/>;
      case "griphook": return <RecordsDesk {...common}/>;
      case "marauders-map": return <MaraudersMap {...common}/>;
      case "goblins-balance": return <GoblinsBalance {...common}/>;
      case "time-turner": return <TimeTurner tool={selectedTool} strategies={state.strategies} draft={state.draft} onStrategies={state.setStrategies} onDraft={state.setDraft}/>;
      case "wizengamot": return <Wizengamot {...common}/>;
      case "ministry-audit": return <MinistryAudit {...common}/>;
      case "snape-clues": return <SnapeClues {...common}/>;
      default: return <ToolUnavailable tool={selectedTool}/>;
    }
  }, [effectiveBorrowerKey, selectedTool, state.draft, state.evidence, state.scenario, state.setDraft, state.setStrategies, state.strategies]);

  if (state.loading) return <div className="treasury-loading" aria-busy="true"><div className="vault-loader"/><h1>Opening the Dark Lord&apos;s Treasury</h1><p>Verifying scenario, tools, and team ledger…</p></div>;
  if (state.error || !state.scenario || !state.draft || !state.registry) return <div className="treasury-loading is-error"><AlertTriangle/><h1>Treasury access interrupted</h1><p>{state.error || "The official Round 2 records are incomplete."}</p><button className="button button-outline" onClick={state.reload}>Try again</button><Link className="button button-ghost" href="/dashboard">Return to dashboard</Link></div>;

  return <div className="treasury-workspace">
    <a className="skip-link" href="#treasury-main">Skip to treasury workspace</a>
    <header className="treasury-commandbar"><button className="icon-button rail-toggle" onClick={() => setRailOpen(true)} aria-label="Open investigation tools"><Menu/></button><div><span className="eyebrow">Round II · Authorized team workspace</span><h1>The Dark Lord&apos;s Treasury</h1></div><div className="commandbar-actions"><label>Borrower context<select value={effectiveBorrowerKey} onChange={(event) => setBorrowerKey(event.target.value)}>{state.scenario.borrowers.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}</select><ChevronDown aria-hidden="true"/></label><button className="button button-outline" onClick={() => setNotebookOpen(true)}><NotebookPen aria-hidden="true"/> Notebook</button></div></header>
    <div className="treasury-grid">
      <aside className={`tool-rail ${railOpen ? "is-open" : ""}`} aria-label="Treasury investigation tools"><header><strong>Investigation tools</strong><button className="icon-button rail-close" onClick={() => setRailOpen(false)} aria-label="Close investigation tools"><X/></button></header>{state.registry.tools.map((tool, index) => <button key={tool.id} onClick={() => selectTool(tool)} className={effectiveToolKey === tool.key ? "is-active" : ""} aria-current={effectiveToolKey === tool.key ? "page" : undefined}><span>{TOOL_ICONS[tool.key] ?? <Coins/>}</span><b>{String(index + 1).padStart(2, "0")}</b><div><strong>{tool.title}</strong><small>{tool.status === "available" ? tool.interaction_type?.replaceAll("_", " ") : tool.status}</small></div>{tool.status !== "available" ? <LockKeyhole aria-hidden="true"/> : null}</button>)}</aside>
      <main id="treasury-main" className="treasury-main"><section className="borrower-strip"><div><span className="eyebrow">Active borrower dossier</span><h2>{borrower?.name}</h2></div><dl><div><dt>Requested</dt><dd>{borrower?.requested_amount} {state.scenario.currency_unit}</dd></div><div><dt>Scenario</dt><dd>v{state.scenario.content_version}</dd></div><div><dt>Ruleset</dt><dd>{state.scenario.ruleset_version}</dd></div></dl></section><section className="tool-stage">{toolContent}</section><section className="allocation-section"><header><div><span className="eyebrow">Loan contract draft</span><h2>Allocate the official treasury</h2></div><p>Values remain provisional until saved and validated by the backend.</p></header><div className="allocation-grid">{state.scenario.borrowers.map((item) => <AllocationDesk key={item.key} borrower={item} scenario={state.scenario!} draft={state.draft!} value={currentAllocations[item.key] ?? "0"} disabled={Boolean(state.contract)} onChange={(value) => updateAllocation(item.key, value)}/>)}</div><label className="justification-field">Contract justification<textarea disabled={Boolean(state.contract)} value={currentJustification} maxLength={20000} onChange={(event) => { setAllocations(currentAllocations); setJustification(event.target.value); setDirty(true); }} placeholder="Explain the evidence-supported allocation decision."/></label></section></main>
      <TreasuryPanel scenario={state.scenario} draft={state.draft} dirty={dirty} contract={state.contract} saveBusy={saveBusy} finalizeBusy={finalizeBusy} onSave={saveDraft} onFinalize={finalize}/>
    </div>
    <div className="workspace-toast-region" aria-live="polite">{actionError ? <p className="workspace-toast is-error">{actionError}</p> : notice ? <p className="workspace-toast is-success">{notice}</p> : null}</div>
    <Notebook open={notebookOpen} onClose={() => setNotebookOpen(false)} toolKey={effectiveToolKey} borrowerKey={effectiveBorrowerKey || null} evidence={state.evidence} notes={state.notes} onSaved={(note) => state.setNotes([note, ...state.notes])}/>
  </div>;
}
