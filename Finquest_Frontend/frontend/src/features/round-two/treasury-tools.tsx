"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Archive, Check, Download, Eye, FlaskConical, Gavel, GitCompareArrows, LockKeyhole, Map, RotateCcw, Save, ScrollText, ShieldCheck, Sparkles } from "lucide-react";
import { treasuryApi } from "@/lib/api/client";
import type { RoundTwoBorrower, RoundTwoDraft, StrategyRecord, TreasuryEvidence, TreasuryToolData, TreasuryToolSummary } from "@/types/api";
import { EvidenceChips, ToolState } from "./treasury-primitives";
import { svgUrl } from "./cart-line/art";
import type { StrategyComparison } from "./strategy-comparison";

// Heavy views load only when their cart is first opened.
const CashflowTimeline = dynamic(() => import("./treasury-visualizations").then((module) => module.CashflowTimeline), { ssr: false, loading: () => <div className="tool-skeleton"/> });
const RelationshipMap = dynamic(() => import("./treasury-visualizations").then((module) => module.RelationshipMap), { ssr: false, loading: () => <div className="tool-skeleton"/> });
const StrategyComparisonTable = dynamic(() => import("./strategy-comparison").then((module) => module.StrategyComparisonTable), { ssr: false, loading: () => <div className="tool-skeleton"/> });

const list = <T,>(value: unknown): T[] => Array.isArray(value) ? value as T[] : [];
const text = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value) : "—";
const message = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;

type CommonProps = { borrowerKey: string; evidence: TreasuryEvidence[]; tool: TreasuryToolSummary };

function ToolHeading({ icon, tool, children }: { icon: React.ReactNode; tool: TreasuryToolSummary; children?: React.ReactNode }) {
  return <header className="tool-heading"><div className="tool-heading-icon">{icon}</div><div><span className="eyebrow">Authorized investigative instrument</span><h2>{tool.title}</h2><p>{tool.description}</p></div>{children}</header>;
}

function useToolData(load: (signal: AbortSignal) => Promise<TreasuryToolData>, dependencies: unknown[]) {
  const [data, setData] = useState<TreasuryToolData>(); const [error, setError] = useState(""); const [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setBusy(true); setError("");
      load(controller.signal).then(setData).catch((reason) => {
        if (!(reason instanceof DOMException && reason.name === "AbortError")) setError(message(reason, "The official record could not be opened."));
      }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    });
    return () => controller.abort();
  }, dependencies); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, setData, error, busy };
}

/** Intentional empty state for stations whose records have not been released. */
export function EmptyStation({ what = "records" }: { what?: string }) {
  return <div className="empty-station"><p>No {what} released at this station.</p><small>The organizers have not published anything here for this borrower.</small></div>;
}

const STAMPS = {
  match: { label: "Matches", art: "ui/stamp-confirmed" },
  differs: { label: "Differs", art: "ui/stamp-concern" },
  unverified: { label: "Not verified", art: "ui/stamp-na" },
} as const;
function ComparisonStamp({ kind }: { kind: keyof typeof STAMPS }) {
  return <span className={`r2-stamp is-${kind}`} style={{ backgroundImage: `url("${svgUrl(STAMPS[kind].art)}")` }}>{STAMPS[kind].label}</span>;
}
const sameValue = (row: Comparison) => row.declared_unit === row.verified_unit && row.declared_period === row.verified_period
  && Number(row.declared_value) === Number(row.verified_value) && row.declared_value !== null;

type Comparison = { id: string; metric: string; declared_value: string | null; verified_value: string | null; declared_unit: string; verified_unit: string; declared_period: string; verified_period: string; status?: string; evidence_ids?: string[] };
export function VeritaserumDesk({ borrowerKey, evidence, tool }: CommonProps) {
  const { data, error, busy } = useToolData((signal) => treasuryApi.comparisons(borrowerKey, signal), [borrowerKey]);
  const records = list<Comparison>(data?.data.records);
  return <><ToolHeading icon={<FlaskConical/>} tool={tool}/><ToolState busy={busy} error={error}>{records.length ? <table className="veritaserum-table">
    <caption className="sr-only">Declared values compared with the verified ledger</caption>
    <thead><tr><th scope="col">Metric</th><th scope="col">Declared</th><th scope="col">Verified ledger</th><th scope="col">Comparison</th></tr></thead>
    <tbody>{records.map((row) => {
      const kind = row.verified_value === null ? "unverified" : sameValue(row) ? "match" : "differs";
      return <tr key={row.id}>
        <th scope="row">{row.metric}</th>
        <td><strong>{text(row.declared_value)} {row.declared_unit}</strong><small>{row.declared_period}</small></td>
        <td><strong>{row.verified_value === null ? "—" : `${row.verified_value} ${row.verified_unit}`}</strong><small>{row.verified_period}</small></td>
        <td><ComparisonStamp kind={kind}/></td>
      </tr>;
    })}</tbody>
  </table> : <EmptyStation/>}<EvidenceChips ids={data?.evidence_references ?? []} evidence={evidence}/><p className="tool-disclaimer">Differences are factual ledger comparisons. They are not automatic findings of intent or risk.</p></ToolState></>;
}

type Period = { period: string; opening_balance: string; closing_balance: string; inflows: Record<string, string>; outflows: Record<string, string>; debt_repayment: string };
export function Pensieve({ borrowerKey, evidence, tool, unit }: CommonProps & { unit: string }) {
  const { data, error, busy } = useToolData((signal) => treasuryApi.history(borrowerKey, signal), [borrowerKey]);
  const periods = list<Period>(data?.data.periods);
  return <><ToolHeading icon={<Sparkles/>} tool={tool}/><ToolState busy={busy} error={error}>{periods.length ? <CashflowTimeline periods={periods} unit={unit}/> : <EmptyStation what="financial history"/>}<EvidenceChips ids={data?.evidence_references ?? []} evidence={evidence}/>{data?.warnings.map((warning) => <p className="inline-warning" key={warning}>{warning}</p>)}</ToolState></>;
}

type DocumentRow = { id: string; title: string; document_type: string; period: string; source: string; version: number; evidence_id?: string };
export function RecordsDesk({ borrowerKey, evidence, tool }: CommonProps) {
  const { data, error, busy } = useToolData((signal) => treasuryApi.documents(borrowerKey, signal), [borrowerKey]);
  const [opening, setOpening] = useState(""); const [downloadError, setDownloadError] = useState("");
  async function openDocument(id: string) { setOpening(id); setDownloadError(""); try { const signed = await treasuryApi.documentDownload(id); window.open(signed.url, "_blank", "noopener,noreferrer"); await treasuryApi.receipt(tool.key, "reviewed", id); } catch (reason) { setDownloadError(message(reason, "A fresh document link could not be issued.")); } finally { setOpening(""); } }
  const documents = list<DocumentRow>(data?.data.documents);
  return <><ToolHeading icon={<Archive/>} tool={tool}/><ToolState busy={busy} error={error}><div className="document-shelves">{documents.map((document) => <article key={document.id}><div><span>{document.document_type.replaceAll("_", " ")}</span><h3>{document.title}</h3><p>{document.source} · {document.period} · v{document.version}</p></div><button className="button button-outline" onClick={() => openDocument(document.id)} disabled={opening === document.id}>{opening === document.id ? "Issuing link…" : <><Download aria-hidden="true"/> Open authorized copy</>}</button></article>)}</div>{!documents.length ? <EmptyStation what="documents"/> : null}{downloadError ? <p className="inline-error" role="alert">{downloadError}</p> : null}<EvidenceChips ids={data?.evidence_references ?? []} evidence={evidence}/><p className="tool-disclaimer">Download links are short-lived and created only when requested.</p></ToolState></>;
}

type GraphNode = { id: string; label: string; type: string };
type GraphEdge = { id: string; source: string; target: string; type: string; directed?: boolean; verification_status?: string };
export function MaraudersMap({ borrowerKey, evidence, tool }: CommonProps) {
  const { data, error, busy } = useToolData((signal) => treasuryApi.relationships(borrowerKey, undefined, signal), [borrowerKey]);
  const [selected, setSelected] = useState<string>(); const nodes = list<GraphNode>(data?.data.nodes); const edges = list<GraphEdge>(data?.data.edges);
  return <><ToolHeading icon={<Map/>} tool={tool}/><ToolState busy={busy} error={error}>{nodes.length ? <RelationshipMap nodes={nodes} edges={edges} selected={selected} onSelect={setSelected}/> : <EmptyStation what="relationships"/>}<EvidenceChips ids={data?.evidence_references ?? []} evidence={evidence}/><p className="tool-disclaimer">Only organizer-released entities and relationships appear. Layout position has no financial meaning.</p></ToolState></>;
}

type AnalysisInput = { id: string; label: string; unit: string; verified_value: string; participant_editable: boolean };
type AnalysisMetric = { id: string; label: string; unit: string; value: string; source_evidence_ids?: string[] };
export function GoblinsBalance({ borrowerKey, evidence, tool }: CommonProps) {
  const [result, setResult] = useState<TreasuryToolData>(); const [inputs, setInputs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => { queueMicrotask(() => { setResult(undefined); setInputs({}); setError(""); }); }, [borrowerKey]);
  async function calculate() { setBusy(true); setError(""); try { const next = await treasuryApi.analyze(borrowerKey, inputs); setResult(next); const definitions = list<AnalysisInput>(next.data.inputs); if (!Object.keys(inputs).length) setInputs(Object.fromEntries(definitions.filter((item) => item.participant_editable).map((item) => [item.id, item.verified_value]))); } catch (reason) { setError(message(reason, "The calculation could not be completed.")); } finally { setBusy(false); } }
  const definitions = list<AnalysisInput>(result?.data.inputs); const metrics = list<AnalysisMetric>(result?.data.metrics);
  return <><ToolHeading icon={<GitCompareArrows/>} tool={tool}/><div className="calculator-panel"><p>Load the verified inputs, adjust only organizer-approved assumptions, and calculate deterministic metrics.</p>{definitions.map((input) => <label key={input.id}>{input.label}<span><input value={input.participant_editable ? inputs[input.id] ?? input.verified_value : input.verified_value} readOnly={!input.participant_editable} inputMode="decimal" onChange={(event) => setInputs((current) => ({ ...current, [input.id]: event.target.value }))}/><small>{input.unit}{input.participant_editable ? " · assumption" : " · verified"}</small></span></label>)}<button className="button button-gold" disabled={busy} onClick={calculate}>{busy ? "Calculating…" : definitions.length ? "Recalculate" : "Load verified calculation"}</button>{error ? <p className="inline-error" role="alert">{error}</p> : null}<div className="metric-grid">{metrics.map((metric) => <article key={metric.id}><span>{metric.label}</span><strong>{metric.value} {metric.unit}</strong></article>)}</div><EvidenceChips ids={result?.evidence_references ?? []} evidence={evidence}/><p className="tool-disclaimer">Metrics are calculated by the backend from versioned formulas. They do not predict repayment or score a borrower.</p></div></>;
}

export function TimeTurner({ tool, strategies, draft, borrowers, unit, onStrategies, onDraft }: { tool: TreasuryToolSummary; strategies: StrategyRecord[]; draft: RoundTwoDraft; borrowers: RoundTwoBorrower[]; unit: string; onStrategies: (rows: StrategyRecord[]) => void; onDraft: (draft: RoundTwoDraft) => void }) {
  const [name, setName] = useState(""); const [selected, setSelected] = useState<string[]>([]); const [comparison, setComparison] = useState<StrategyComparison>(); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function save() { setBusy(true); setError(""); try { const row = await treasuryApi.createStrategy({ name: name.trim(), allocations: draft.allocations, assumptions: {} }); onStrategies([row, ...strategies]); setName(""); } catch (reason) { setError(message(reason, "The strategy could not be saved.")); } finally { setBusy(false); } }
  async function compare() { setBusy(true); setError(""); try { setComparison(await treasuryApi.compareStrategies(selected) as unknown as StrategyComparison); } catch (reason) { setError(message(reason, "The strategies could not be compared.")); } finally { setBusy(false); } }
  async function restore(row: StrategyRecord) { if (!window.confirm(`Restore “${row.name}” into the current draft?`)) return; setBusy(true); setError(""); try { onDraft(await treasuryApi.restoreStrategy(row.id, { expected_strategy_revision: row.revision, expected_draft_revision: draft.revision })); } catch (reason) { setError(message(reason, "The strategy could not be restored.")); } finally { setBusy(false); } }
  return <><ToolHeading icon={<RotateCcw/>} tool={tool}/><div className="strategy-create"><label>Strategy name<input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="e.g. Preserve reserve"/></label><button className="button button-gold" disabled={busy || !name.trim()} onClick={save}><Save aria-hidden="true"/> Save current allocation</button></div>{error ? <p className="inline-error" role="alert">{error}</p> : null}{!strategies.length ? <p className="empty-copy">No strategies saved yet. Save the current allocation to compare it later.</p> : null}<div className="strategy-list">{strategies.map((row) => <article key={row.id}><label><input type="checkbox" checked={selected.includes(row.id)} onChange={() => setSelected((current) => current.includes(row.id) ? current.filter((id) => id !== row.id) : [...current, row.id].slice(-5))}/><span><strong>{row.name}</strong><small>{row.calculations.total_allocated} allocated · {row.calculations.remaining_treasury} remaining · revision {row.revision}</small></span></label><button className="button button-outline" onClick={() => restore(row)} disabled={busy}><RotateCcw aria-hidden="true"/> Restore</button></article>)}</div>{selected.length >= 2 ? <button className="button button-outline" onClick={compare} disabled={busy}>Compare {selected.length} strategies</button> : null}{comparison ? <StrategyComparisonTable comparison={comparison} borrowers={borrowers} unit={unit}/> : null}<p className="tool-disclaimer">This compares current-known allocations only. Future outcomes are never simulated.</p></>;
}

type HearingQuestion = { id: string; borrower_key: string; question: string; speaker?: string };
type Transcript = { question_key: string; borrower_key: string; response_snapshot: Record<string, unknown>; evidence_references: string[]; asked_at: string };
export function Wizengamot({ borrowerKey, evidence, tool }: CommonProps) {
  const { data, setData, error, busy } = useToolData((signal) => treasuryApi.hearings(signal), []);
  const [asking, setAsking] = useState(""); const [askError, setAskError] = useState("");
  const questions = list<HearingQuestion>(data?.data.questions).filter((item) => item.borrower_key === borrowerKey); const transcript = list<Transcript>(data?.data.transcript).filter((item) => item.borrower_key === borrowerKey);
  async function ask(id: string) { setAsking(id); setAskError(""); try { await treasuryApi.ask(id, crypto.randomUUID()); setData(await treasuryApi.hearings()); } catch (reason) { setAskError(message(reason, "The hearing response could not be recorded.")); } finally { setAsking(""); } }
  return <><ToolHeading icon={<Gavel/>} tool={tool}/><ToolState busy={busy} error={error}>{!questions.length && !transcript.length ? <EmptyStation what="hearing questions"/> : <div className="hearing-layout"><section><h3>Released questions</h3>{questions.map((question) => <article key={question.id}><p>{question.question}</p><button className="button button-outline" disabled={asking === question.id || transcript.some((row) => row.question_key === question.id)} onClick={() => ask(question.id)}>{transcript.some((row) => row.question_key === question.id) ? <><Check aria-hidden="true"/> Asked</> : asking === question.id ? "Recording…" : "Ask official question"}</button></article>)}</section><section><h3>Official transcript</h3>{transcript.map((row) => <blockquote key={row.question_key}><p>{text(row.response_snapshot.answer)}</p><footer>{text(row.response_snapshot.speaker)} · {new Date(row.asked_at).toLocaleString()}</footer><EvidenceChips ids={row.evidence_references} evidence={evidence}/></blockquote>)}</section></div>}<p className="tool-disclaimer">Testimony is claimed, not verified. A recorded answer is what was said, not a confirmed fact.</p>{askError ? <p className="inline-error" role="alert">{askError}</p> : null}</ToolState></>;
}

type AuditItem = { id: string; title: string; description: string; subject_key: string; evidence_required: boolean };
type AuditProgress = { checklist_item_key: string; response: string; finding: string; evidence_references: string[]; revision: number };
export function MinistryAudit({ borrowerKey, evidence, tool }: CommonProps) {
  const { data, setData, error, busy } = useToolData((signal) => treasuryApi.audits(signal), []); const [saving, setSaving] = useState(""); const [saveError, setSaveError] = useState("");
  const items = list<AuditItem>(data?.data.items).filter((item) => item.subject_key === borrowerKey); const progress = list<AuditProgress>(data?.data.progress);
  async function save(item: AuditItem, response: string, finding: string, evidenceIds: string[]) { const current = progress.find((row) => row.checklist_item_key === item.id); setSaving(item.id); setSaveError(""); try { await treasuryApi.saveAudit(item.id, { response, finding, evidence_references: evidenceIds, expected_revision: current?.revision ?? null }); setData(await treasuryApi.audits()); } catch (reason) { setSaveError(message(reason, "Audit progress could not be saved.")); } finally { setSaving(""); } }
  return <><ToolHeading icon={<ShieldCheck/>} tool={tool}/><ToolState busy={busy} error={error}>{!items.length ? <EmptyStation what="audit items"/> : null}<div className="audit-list">{items.map((item) => <AuditRow key={item.id} item={item} current={progress.find((row) => row.checklist_item_key === item.id)} evidence={evidence.filter((entry) => !entry.subject_key || entry.subject_key === borrowerKey)} saving={saving === item.id} onSave={save}/>)}</div>{saveError ? <p className="inline-error" role="alert">{saveError}</p> : null}<p className="tool-disclaimer">Team findings remain interpretations. The checklist does not convert them into verified facts.</p></ToolState></>;
}
function AuditRow({ item, current, evidence, saving, onSave }: { item: AuditItem; current?: AuditProgress; evidence: TreasuryEvidence[]; saving: boolean; onSave: (item: AuditItem, response: string, finding: string, ids: string[]) => void }) {
  const [response, setResponse] = useState(current?.response ?? "unreviewed"); const [finding, setFinding] = useState(current?.finding ?? ""); const [ids, setIds] = useState<string[]>(current?.evidence_references ?? []);
  return <article><header><div><h3>{item.title}</h3><p>{item.description}</p></div><span>{current ? `Revision ${current.revision}` : "Not reviewed"}</span></header><label>Finding status<select value={response} onChange={(event) => setResponse(event.target.value)}><option value="unreviewed">Unreviewed</option><option value="confirmed">Confirmed by team</option><option value="concern">Concern</option><option value="not_applicable">Not applicable</option></select></label><label>Team finding<textarea value={finding} onChange={(event) => setFinding(event.target.value)} maxLength={5000}/></label><fieldset><legend>Evidence {item.evidence_required ? "(required)" : "(optional)"}</legend>{evidence.map((entry) => <label className="evidence-option" key={entry.id}><input type="checkbox" checked={ids.includes(entry.id)} onChange={() => setIds((currentIds) => currentIds.includes(entry.id) ? currentIds.filter((id) => id !== entry.id) : [...currentIds, entry.id])}/><span>{entry.title}</span></label>)}</fieldset><button className="button button-outline" onClick={() => onSave(item, response, finding, ids)} disabled={saving || (item.evidence_required && response !== "unreviewed" && !ids.length)}>{saving ? "Saving…" : "Save audit progress"}</button></article>;
}

type Clue = { id: string; title: string; text: string; borrower_key: string; read_at: string | null };
export function SnapeClues({ borrowerKey, tool }: CommonProps) {
  const { data, setData, error, busy } = useToolData((signal) => treasuryApi.clues(signal), []); const [reading, setReading] = useState(""); const [readError, setReadError] = useState(""); const clues = list<Clue>(data?.data.clues).filter((clue) => clue.borrower_key === borrowerKey);
  async function read(id: string) { setReading(id); setReadError(""); try { await treasuryApi.readClue(id, crypto.randomUUID()); setData(await treasuryApi.clues()); } catch (reason) { setReadError(message(reason, "The seal could not be recorded as opened.")); } finally { setReading(""); } }
  return <><ToolHeading icon={<ScrollText/>} tool={tool}/><ToolState busy={busy} error={error}>{!clues.length ? <EmptyStation what="sealed clues"/> : null}<div className="clue-grid">{clues.map((clue) => <article key={clue.id} className={clue.read_at ? "is-opened" : "is-sealed"}><div className="clue-seal">{clue.read_at ? <Eye/> : <LockKeyhole/>}</div><span>{clue.read_at ? "Seal opened" : "Official seal intact"}</span><h3>{clue.title}</h3>{clue.read_at ? <p>{clue.text}</p> : <button className="button button-gold" disabled={reading === clue.id} onClick={() => read(clue.id)}>{reading === clue.id ? "Opening…" : "Break seal and read"}</button>}<small>{clue.read_at ? `Read ${new Date(clue.read_at).toLocaleString()}` : "Available to your team"}</small></article>)}</div>{readError ? <p className="inline-error" role="alert">{readError}</p> : null}</ToolState></>;
}

export const TOOL_ICONS: Record<string, React.ReactNode> = {
  veritaserum: <FlaskConical/>, pensieve: <Sparkles/>, griphook: <Archive/>, "marauders-map": <Map/>, "goblins-balance": <GitCompareArrows/>, "time-turner": <RotateCcw/>, wizengamot: <Gavel/>, "ministry-audit": <ShieldCheck/>, "snape-clues": <ScrollText/>,
};

export function ToolUnavailable({ tool }: { tool: TreasuryToolSummary }) {
  return <div className="treasury-state"><LockKeyhole aria-hidden="true"/><h2>{tool.title}</h2><p>This instrument is {tool.status}. Its contents have not been exposed.</p></div>;
}
