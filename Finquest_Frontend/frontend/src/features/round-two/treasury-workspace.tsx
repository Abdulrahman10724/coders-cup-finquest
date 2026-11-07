"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { preload } from "react-dom";
import { AlertTriangle, Film, NotebookPen } from "lucide-react";
import { ApiError, financeApi, treasuryApi } from "@/lib/api/client";
import type { RoundTwoDraft, TreasuryToolSummary } from "@/types/api";
import { R2_ASSETS } from "./assets.generated";
import { Art } from "./cart-line/art";
import { createDraftStore } from "./cart-line/draft-store";
import { FinalizeDialog } from "./cart-line/finalize-dialog";
import { GoldTicket } from "./cart-line/gold-ticket";
import { Ledger } from "./cart-line/ledger";
import { formatAmount } from "./cart-line/money";
import { Scene } from "./cart-line/scene";
import { STATION_PANEL_ID, TrackMap, stationTabId } from "./cart-line/track-map";
import { Train } from "./cart-line/train";
import { ToolPanel } from "./cart-line/tool-panel";
import { useStationProgress } from "./cart-line/use-station-progress";
import { AMOUNT_PATTERN, describeProblem, type LedgerProblem } from "./cart-line/validation";
import { Notebook } from "./treasury-primitives";
import { GoblinsBalance, MaraudersMap, MinistryAudit, Pensieve, RecordsDesk, SnapeClues, TimeTurner, ToolUnavailable, VeritaserumDesk, Wizengamot } from "./treasury-tools";
import { useTreasuryWorkspace } from "./use-treasury-workspace";

export type TreasuryState = ReturnType<typeof useTreasuryWorkspace>;
const TRAVEL_MS = 720;

function preloadHeroArt() {
  const far = R2_ASSETS["scene/cavern-far"], platform = R2_ASSETS["scene/platform"];
  preload(far.avif, { as: "image", type: "image/avif", fetchPriority: "high" });
  preload(platform.avif, { as: "image", type: "image/avif", fetchPriority: "high", imageSrcSet: `${platform.avif} 1x, ${platform["avif@2x"]} 2x` });
}

export function TreasuryWorkspace() {
  const state = useTreasuryWorkspace();
  return <CartLine state={state}/>;
}

export function CartLine({ state }: { state: TreasuryState }) {
  preloadHeroArt();
  const { scenario, draft, contract, registry } = state;
  const [store] = useState(createDraftStore);
  const [borrowerKey, setBorrowerKey] = useState("");
  const [openKey, setOpenKey] = useState("");
  const [travelling, setTravelling] = useState(false);
  const travelTimer = useRef<number | undefined>(undefined);
  const [problems, setProblems] = useState<(LedgerProblem & { value?: string })[]>([]);
  const [conflict, setConflict] = useState("");
  const [toast, setToast] = useState<{ tone: "error" | "success"; text: string }>();
  const [saveBusy, setSaveBusy] = useState(false);
  const [finalizeBusy, setFinalizeBusy] = useState(false);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const finalizeKey = useRef("");
  const lastDraft = useRef<RoundTwoDraft | undefined>(undefined);
  const { progress, refresh: refreshProgress } = useStationProgress(registry?.tools);

  const borrowerKeys = useMemo(() => scenario?.borrowers.map((b) => b.key) ?? [], [scenario]);
  const activeKey = borrowerKey || borrowerKeys[0] || "";
  const activeIndex = Math.max(0, borrowerKeys.indexOf(activeKey));
  const borrower = scenario?.borrowers.find((b) => b.key === activeKey);
  const sealed = Boolean(contract);

  // Adopt the official draft whenever it changes and there are no local edits to protect.
  useEffect(() => {
    if (!draft || draft === lastDraft.current) return;
    lastDraft.current = draft;
    if (!store.get().dirty) store.reset(draft, borrowerKeys);
  }, [draft, borrowerKeys, store]);

  const { setDraft } = state;
  const applyDraft = useCallback((next: RoundTwoDraft) => {
    lastDraft.current = next;
    setDraft(next);
    store.reset(next, borrowerKeys);
  }, [setDraft, store, borrowerKeys]);

  const selectBorrower = useCallback((key: string) => {
    setBorrowerKey(key);
    setTravelling(true);
    window.clearTimeout(travelTimer.current);
    travelTimer.current = window.setTimeout(() => setTravelling(false), TRAVEL_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(travelTimer.current), []);

  const openTool = useCallback((tool: TreasuryToolSummary) => {
    setOpenKey((current) => (current === tool.key ? "" : tool.key));
    if (tool.status === "available") void treasuryApi.receipt(tool.key, "opened", activeKey).catch(() => undefined);
  }, [activeKey]);
  const closeTool = useCallback(() => { setOpenKey(""); void refreshProgress(); }, [refreshProgress]);

  async function save() {
    if (!draft || !scenario) return;
    const edits = store.get();
    if (!Object.values(edits.allocations).every((value) => AMOUNT_PATTERN.test(value))) {
      setToast({ tone: "error", text: "Correct the highlighted amounts before saving." });
      return;
    }
    setSaveBusy(true); setToast(undefined); setConflict("");
    try {
      const saved = await financeApi.saveDraft({ allocations: edits.allocations, justification: edits.justification, evidence_references: edits.evidence, expected_revision: draft.revision });
      applyDraft(saved);
      setProblems([]);
      setToast({ tone: "success", text: `Saved and validated · revision ${saved.revision}` });
    } catch (reason) {
      const problem = describeProblem(reason instanceof ApiError ? reason.status : undefined, reason instanceof Error ? reason.message : "The draft could not be saved.", scenario);
      if (problem.kind === "conflict") setConflict(problem.message);
      else if (problem.kind === "general") setToast({ tone: "error", text: problem.message });
      else {
        setProblems([{ ...problem, value: problem.kind === "borrower" ? edits.allocations[problem.borrowerKey] : undefined }]);
        if (problem.kind === "borrower" && problem.borrowerKey !== activeKey) selectBorrower(problem.borrowerKey);
      }
    } finally { setSaveBusy(false); }
  }

  async function finalize() {
    if (!draft || !scenario || store.get().dirty) return;
    if (!finalizeKey.current) finalizeKey.current = crypto.randomUUID();
    setFinalizeBusy(true); setToast(undefined);
    try {
      const sealedContract = await financeApi.finalize({ idempotency_key: finalizeKey.current, expected_revision: draft.revision });
      state.setContract(sealedContract);
      setFinalizeOpen(false); setOpenKey("");
      setToast({ tone: "success", text: "The loan contract is sealed." });
    } catch (reason) {
      const problem = describeProblem(reason instanceof ApiError ? reason.status : undefined, reason instanceof Error ? reason.message : "The contract could not be sealed.", scenario);
      setFinalizeOpen(false);
      if (problem.kind === "conflict") setConflict(problem.message); else setToast({ tone: "error", text: problem.message });
    } finally { setFinalizeBusy(false); }
  }

  async function reloadLedger() {
    try { applyDraft(await financeApi.draft()); setConflict(""); setProblems([]); setToast({ tone: "success", text: "Ledger reloaded from the latest saved draft." }); }
    catch (reason) { setToast({ tone: "error", text: reason instanceof Error ? reason.message : "The ledger could not be reloaded." }); }
  }

  const tools = useMemo(() => registry?.tools ?? [], [registry]);
  const openToolSummary = tools.find((tool) => tool.key === openKey && tool.status !== "unreleased");
  const toolContent = useMemo(() => {
    if (!openToolSummary || !activeKey || !scenario || !draft) return null;
    if (openToolSummary.status !== "available") return <ToolUnavailable tool={openToolSummary}/>;
    const common = { borrowerKey: activeKey, evidence: state.evidence, tool: openToolSummary };
    switch (openToolSummary.key) {
      case "veritaserum": return <VeritaserumDesk {...common}/>;
      case "pensieve": return <Pensieve {...common} unit={scenario.currency_unit}/>;
      case "griphook": return <RecordsDesk {...common}/>;
      case "marauders-map": return <MaraudersMap {...common}/>;
      case "goblins-balance": return <GoblinsBalance {...common}/>;
      case "time-turner": return <TimeTurner tool={openToolSummary} strategies={state.strategies} draft={draft} borrowers={scenario.borrowers} unit={scenario.currency_unit} onStrategies={state.setStrategies} onDraft={applyDraft}/>;
      case "wizengamot": return <Wizengamot {...common}/>;
      case "ministry-audit": return <MinistryAudit {...common}/>;
      case "snape-clues": return <SnapeClues {...common}/>;
      default: return <ToolUnavailable tool={openToolSummary}/>;
    }
  }, [openToolSummary, activeKey, scenario, draft, state.evidence, state.strategies, state.setStrategies, applyDraft]);

  const stationNames = useMemo(() => scenario?.borrowers.map((b) => b.name) ?? [], [scenario]);
  const savedAllocations = useMemo(() => contract
    ? Object.fromEntries(contract.lines.map((line) => [line.borrower_key, line.approved_amount]))
    : draft?.allocations ?? {}, [contract, draft]);
  const problemKeys = useMemo(() => problems.flatMap((p) => (p.kind === "borrower" ? [p.borrowerKey] : [])), [problems]);

  if (state.loading) return <div className="treasury-loading" aria-busy="true"><div className="vault-loader"/><h1>Opening the Dark Lord&apos;s Treasury</h1><p>Verifying scenario, tools, and team ledger…</p></div>;
  if (state.error || !scenario || !draft || !registry) return <div className="treasury-loading is-error"><AlertTriangle/><h1>Treasury access interrupted</h1><p>{state.error || "The official Round 2 records are incomplete."}</p><button className="button button-outline" onClick={state.reload}>Try again</button><Link className="button button-ghost" href="/dashboard">Return to dashboard</Link></div>;

  const unit = scenario.currency_unit;
  const borrowerProblem = problems.find((p) => p.kind === "borrower" && p.borrowerKey === activeKey);
  const totalProblem = problems.find((p) => p.kind === "total");
  const openNumber = openToolSummary ? String(tools.indexOf(openToolSummary) + 1).padStart(2, "0") : "";

  return <div className={`r2-cartline${sealed ? " is-sealed" : ""}`}>
    <header className="r2-top">
      <div className="r2-brand">
        <span className="eyebrow">Round II · Gringotts Cart Line</span>
        <h1>The Dark Lord&apos;s Treasury</h1>
        <Link className="button button-outline r2-cinematic-button" href="/round-2/journey"><Film aria-hidden="true"/> Vaultbound Express</Link>
        <button type="button" className="button button-outline r2-notebook-button" onClick={() => setNotebookOpen(true)}><NotebookPen aria-hidden="true"/> Logbook</button>
      </div>
      <TrackMap borrowers={scenario.borrowers} activeKey={activeKey} savedAllocations={savedAllocations} unit={unit} progress={progress} store={store} onSelect={selectBorrower}/>
    </header>

    <div className="r2-body">
      <main id={STATION_PANEL_ID} className={`r2-stage${travelling ? " is-travelling" : ""}`} role="tabpanel" aria-labelledby={stationTabId(activeKey)}
        style={{ "--carts": Math.max(1, tools.filter((t) => t.status !== "unreleased").length) } as CSSProperties}>
        <Scene stations={stationNames} index={activeIndex}/>

        {borrower ? <div className="r2-dossier" key={borrower.key}>
          <Art name="station/gatekeeper" className="r2-gatekeeper"/>
          <section className="r2-dossier-card" aria-labelledby="r2-dossier-title">
            <span className="eyebrow">Borrower dossier · station {String(activeIndex + 1).padStart(2, "0")}</span>
            <h2 id="r2-dossier-title">{borrower.name}</h2>
            {borrower.context.summary ? <p>{String(borrower.context.summary)}</p> : null}
            <dl>
              <div><dt>Requested</dt><dd>{formatAmount(borrower.requested_amount)} {unit}</dd></div>
              <div><dt>Minimum</dt><dd>{formatAmount(borrower.minimum_loan)} {unit}</dd></div>
              <div><dt>Maximum</dt><dd>{borrower.maximum_loan ? `${formatAmount(borrower.maximum_loan)} ${unit}` : scenario.maximum_loan ? `${formatAmount(scenario.maximum_loan)} ${unit}` : "No limit"}</dd></div>
              <div><dt>Scenario</dt><dd>v{scenario.content_version}</dd></div>
              <div><dt>Ruleset</dt><dd>{scenario.ruleset_version}</dd></div>
            </dl>
          </section>
        </div> : null}

        {borrower ? <GoldTicket store={store} borrower={borrower} scenario={scenario} savedShortfall={contract ? contract.lines.find((l) => l.borrower_key === borrower.key)?.shortfall : draft.calculations.borrower_shortfalls[borrower.key]}
          evidence={state.evidence} disabled={sealed} borrowerProblem={borrowerProblem?.message} problemValue={borrowerProblem?.value} totalProblem={totalProblem?.message}/> : null}

        {openToolSummary ? <ToolPanel key={openToolSummary.key} tool={openToolSummary} number={openNumber} borrowerName={borrower?.name ?? ""} onClose={closeTool}>{toolContent}</ToolPanel> : null}

        <Train tools={tools} openKey={openKey} sealed={sealed} travelling={travelling} onOpen={openTool}/>
      </main>

      <Ledger scenario={scenario} draft={draft} contract={contract} store={store} problemKeys={problemKeys}
        saveBusy={saveBusy} finalizeBusy={finalizeBusy} onSave={save} onFinalize={() => setFinalizeOpen(true)} conflict={conflict} onReload={reloadLedger}/>
    </div>

    <div className="workspace-toast-region" aria-live="polite">{toast ? <p className={`workspace-toast is-${toast.tone}`}>{toast.text}</p> : null}</div>
    <Notebook open={notebookOpen} onClose={() => setNotebookOpen(false)} toolKey={openKey || tools.find((t) => t.status === "available")?.key || ""} borrowerKey={activeKey || null} evidence={state.evidence} notes={state.notes} onSaved={(note) => state.setNotes([note, ...state.notes])}/>
    <FinalizeDialog open={finalizeOpen} scenario={scenario} draft={draft} busy={finalizeBusy} onCancel={() => setFinalizeOpen(false)} onConfirm={finalize}/>
  </div>;
}
