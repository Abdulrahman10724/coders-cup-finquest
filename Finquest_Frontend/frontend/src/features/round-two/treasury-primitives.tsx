"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, FileText, LoaderCircle, X } from "lucide-react";
import { treasuryApi } from "@/lib/api/client";
import type { InvestigationNote, TreasuryEvidence } from "@/types/api";
import { svgUrl } from "./cart-line/art";

export function ToolState({ children, busy, error }: { children: ReactNode; busy?: boolean; error?: string }) {
  if (busy) return <div className="treasury-state" aria-busy="true"><LoaderCircle className="spin" aria-hidden="true"/><p>Consulting the official ledger…</p></div>;
  if (error) return <div className="treasury-state is-error" role="alert"><AlertTriangle aria-hidden="true"/><p>{error}</p></div>;
  return <>{children}</>;
}

const EVIDENCE_TAGS = {
  verified: { label: "Verified", art: "ui/tag-verified" },
  official: { label: "Official record", art: "ui/tag-official" },
  unverified: { label: "Unverified claim", art: "ui/tag-unverified" },
  participant: { label: "Team-authored", art: "ui/tag-participant" },
} as const;

export function evidenceKind(status?: string, provenance?: string, sourceKind?: string): keyof typeof EVIDENCE_TAGS {
  if (sourceKind === "participant" || /participant|team/i.test(provenance ?? "")) return "participant";
  if (status === "verified") return "verified";
  if (status === "official") return "official";
  return "unverified";
}

/** Evidence status always carries its text label; the tag art is decoration only. */
export function EvidenceTag({ status, provenance, sourceKind }: { status?: string; provenance?: string; sourceKind?: string }) {
  const kind = evidenceKind(status, provenance, sourceKind);
  const tag = EVIDENCE_TAGS[kind];
  return <span className={`r2-tag is-${kind}`} style={{ backgroundImage: `url("${svgUrl(tag.art)}")` }}>{tag.label}</span>;
}

export function EvidenceChips({ ids, evidence }: { ids: string[]; evidence: TreasuryEvidence[] }) {
  if (!ids.length) return null;
  return <ul className="evidence-chips" aria-label="Evidence references">{ids.map((id) => {
    const item = evidence.find((entry) => entry.id === id);
    return <li key={id}><FileText aria-hidden="true"/><span>{item?.title ?? "Authorized evidence"}</span>{item ? <EvidenceTag status={item.verification_status} provenance={item.provenance} sourceKind={item.source_kind}/> : null}</li>;
  })}</ul>;
}

export function Notebook({ open, onClose, toolKey, borrowerKey, evidence, notes, onSaved }: {
  open: boolean; onClose: () => void; toolKey: string; borrowerKey: string | null;
  evidence: TreasuryEvidence[]; notes: InvestigationNote[]; onSaved: (note: InvestigationNote) => void;
}) {
  const [observation, setObservation] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!open) return null;
  const relevant = evidence.filter((item) => !item.subject_key || !borrowerKey || item.subject_key === borrowerKey);
  async function save() {
    if (!observation.trim()) return;
    setSaving(true); setError("");
    try {
      const note = await treasuryApi.createNote({ tool_key: toolKey, subject_key: borrowerKey, observation: observation.trim(), evidence_references: selected });
      onSaved(note); setObservation(""); setSelected([]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The note could not be saved."); }
    finally { setSaving(false); }
  }
  return <div className="notebook-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="investigation-notebook" role="dialog" aria-modal="true" aria-labelledby="notebook-title">
      <header><div><span className="eyebrow">Team investigation notebook</span><h2 id="notebook-title">Conductor&apos;s logbook</h2></div><button className="icon-button" onClick={onClose} aria-label="Close notebook"><X aria-hidden="true"/></button></header>
      <p className="logbook-disclaimer">Entries are your team&apos;s interpretations, not verified facts.</p>
      <label>Observation<textarea value={observation} onChange={(event) => setObservation(event.target.value)} maxLength={10000} placeholder="Record only what the released evidence supports."/></label>
      <fieldset><legend>Attach authorized evidence</legend>{relevant.length ? relevant.map((item) => <label className="evidence-option" key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={() => setSelected((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])}/><span>{item.title}<small>{item.provenance}</small></span><EvidenceTag status={item.verification_status} provenance={item.provenance} sourceKind={item.source_kind}/></label>) : <p className="empty-copy">No released evidence is available for this context.</p>}</fieldset>
      {error ? <p className="inline-error" role="alert">{error}</p> : null}
      <button className="button button-gold" disabled={saving || !observation.trim()} onClick={save}>{saving ? "Saving…" : "Save team note"}</button>
      <section className="notebook-history"><h3>Recent notes</h3>{notes.filter((note) => note.tool_key === toolKey && (!borrowerKey || note.subject_key === borrowerKey)).map((note) => <article key={note.id}><CheckCircle2 aria-hidden="true"/><div><p>{note.observation}</p><small>Revision {note.revision} · {new Date(note.updated_at).toLocaleString()}</small></div></article>)}</section>
    </aside>
  </div>;
}
