"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  FileCode,
  FileText,
  Film,
  Folder,
  LoaderCircle,
  Maximize2,
  Paperclip,
  Play,
  Save,
  ShieldCheck,
} from "lucide-react";
import { apiRequest, competitionApi } from "@/lib/api/client";
import type { Challenge, RoundSummary, SubmissionDraft } from "@/types/api";

const STARTER_CODE = [
  "import pandas as pd",
  "",
  "# Load the authorized Gringotts dataset after downloading it from the evidence vault.",
  "dataset = pd.read_csv('data/authorized_dataset.csv')",
  "",
  "# Add your investigation below.",
  "print(dataset.head())",
].join("\n");

type Panel = "terminal" | "results" | "tests";
type RightTab = "question" | "notes";

export function RoundOneWorkspace({ round, challenge }: { round: RoundSummary; challenge: Challenge }) {
  const workspace = useRef<HTMLDivElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const idempotency = useRef(crypto.randomUUID());
  const [code, setCode] = useState(STARTER_CODE);
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState<SubmissionDraft>();
  const [rightTab, setRightTab] = useState<RightTab>("question");
  const [panel, setPanel] = useState<Panel>("terminal");
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    competitionApi.submissions()
      .then((data) => {
        if (!current) return;
        const existing = data.drafts.find((item) => item.challenge_id === challenge.id);
        setDraft(existing);
        if (existing?.code) setCode(existing.code);
        const savedNotes = existing?.structured_answer.investigator_notes;
        if (typeof savedNotes === "string") setNotes(savedNotes);
      })
      .catch((reason) => {
        if (current) setError(reason instanceof Error ? reason.message : "Draft could not be loaded.");
      });
    return () => { current = false; };
  }, [challenge.id]);

  async function saveDraft(): Promise<boolean> {
    setPending("save");
    setError("");
    setNotice("");
    try {
      const saved = await apiRequest<SubmissionDraft>("/submissions/" + challenge.id + "/draft", {
        method: "PUT",
        body: JSON.stringify({
          structured_answer: { ...(draft?.structured_answer ?? {}), investigator_notes: notes },
          code,
          expected_revision: draft?.revision,
        }),
      });
      setDraft(saved);
      setNotice("Draft code and investigation notes saved to the team vault.");
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Draft could not be saved.");
      return false;
    } finally {
      setPending("");
    }
  }

  async function finalize() {
    if (!confirm("Finalize this response? It will be recorded permanently in the official submission ledger.")) return;
    if (!await saveDraft()) return;
    setPending("finalize");
    setError("");
    try {
      await apiRequest("/submissions/" + challenge.id + "/finalize", {
        method: "POST",
        body: JSON.stringify({ idempotency_key: idempotency.current }),
      });
      setDraft(undefined);
      idempotency.current = crypto.randomUUID();
      setNotice("Official solution finalized and recorded.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Finalization failed. Your draft remains recoverable.");
    } finally {
      setPending("");
    }
  }

  async function upload(file: File) {
    setPending("upload");
    setError("");
    setNotice("");
    const body = new FormData();
    body.set("file", file);
    try {
      await apiRequest("/submissions/" + challenge.id + "/files", { method: "POST", body });
      const data = await competitionApi.submissions();
      setDraft(data.drafts.find((item) => item.challenge_id === challenge.id));
      setNotice(file.name + " attached to the private team draft.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Evidence upload failed.");
    } finally {
      setPending("");
    }
  }

  async function maximize() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await workspace.current?.requestFullscreen();
  }

  return <section ref={workspace} className="round-one-ide flex h-full min-h-0 flex-col overflow-hidden border border-[var(--border)] bg-[var(--workspace)] shadow-[var(--shadow-lg)]">
    <header className="flex h-14 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--navigation)] px-5">
      <div className="flex items-center gap-2 font-mono text-xs text-[var(--muted)]">
        <span className="font-cinzel font-semibold text-[var(--gold-light)]">{round.title}</span>
        <ChevronRight size={13} className="text-[var(--gold)]" aria-hidden="true" />
        <span className="text-[var(--foreground)]">Code Editor</span>
      </div>
      <div className="flex items-center gap-3">
        <Link href={`/rounds/${round.id}/cinematic`} className="hidden items-center gap-2 rounded border border-[var(--border)] bg-[var(--surface-interactive)] px-3 py-2 font-cinzel text-xs text-[var(--gold-light)] hover:bg-[var(--surface-hover)] lg:flex"><Film size={13} aria-hidden="true" /> Replay visual story</Link>
        <button className="flex cursor-not-allowed items-center gap-2 rounded-full border border-[var(--alpha-gold-19)] bg-[var(--surface-elevated)] px-4 py-1.5 font-mono text-xs text-[var(--muted)] opacity-70" disabled title="Python sandbox is planned for the execution phase">
          <Play size={12} aria-hidden="true" /> Runner unavailable
        </button>
        <Link href="/round-2" className="hidden items-center gap-2 rounded bg-[var(--gold)] px-3 py-2 font-cinzel text-xs font-semibold text-[var(--background)] sm:flex">
          Next: Round II <ArrowRight size={13} aria-hidden="true" />
        </Link>
        <button className="icon-button" aria-label="Toggle fullscreen workspace" onClick={() => void maximize()}><Maximize2 aria-hidden="true" /></button>
      </div>
    </header>

    <div className="grid min-h-0 flex-1 grid-cols-[190px_minmax(0,1fr)_300px] border-b border-[var(--border)] max-[1180px]:grid-cols-[170px_minmax(0,1fr)]">
      <aside className="border-r border-[var(--border)] bg-[var(--navigation)]/70">
        <div className="flex items-center gap-2 border-b border-[var(--divider)] p-3 font-cinzel text-[10px] uppercase tracking-wider text-[var(--muted)]"><Folder size={14} className="text-[var(--gold)]" aria-hidden="true" /> Files</div>
        <div className="space-y-5 p-3 font-mono text-[11px]">
          <div>
            <p className="flex items-center gap-2 py-1 text-[var(--muted)]"><Folder size={13} className="text-[var(--gold)]" aria-hidden="true" /> data/</p>
            <div className="ml-2 border-l border-[var(--divider)] pl-3">
              {challenge.dataset_id ? <Link href={"/datasets?dataset=" + challenge.dataset_id} className="flex items-center gap-2 py-2 text-[var(--muted-quiet)] hover:text-[var(--gold-light)]"><FileText size={12} aria-hidden="true" /> authorized_dataset.csv</Link> : <span className="block py-2 text-[var(--muted-quiet)]">No dataset released</span>}
            </div>
          </div>
          <div>
            <p className="flex items-center gap-2 py-1 text-[var(--muted)]"><Folder size={13} className="text-[var(--gold)]" aria-hidden="true" /> scripts/</p>
            <div className="ml-2 border-l border-[var(--divider)] pl-2">
              <button className="flex w-full items-center gap-2 rounded bg-[var(--surface-selected)] px-2 py-2 text-left text-[var(--gold-light)]"><FileCode size={12} className="text-[var(--gold)]" aria-hidden="true" /> analysis.py</button>
            </div>
          </div>
          {draft?.files.length ? <div><p className="mb-2 text-[var(--muted)]">evidence/</p>{draft.files.map((file) => <p key={file.id} className="flex items-center gap-2 py-1 text-[var(--color-success-text)]"><ShieldCheck size={12} aria-hidden="true" /><span className="truncate">{file.original_filename}</span></p>)}</div> : null}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <div className="flex h-9 items-center border-b border-[var(--border)] bg-[var(--navigation)] px-4">
          <div className="flex h-full items-center gap-2 border-t-2 border-[var(--gold)] bg-[var(--workspace)] px-3 font-mono text-xs text-[var(--gold-light)]"><FileCode size={13} aria-hidden="true" /> analysis.py</div>
        </div>
        <textarea value={code} onChange={(event) => setCode(event.target.value)} spellCheck={false} aria-label="Python analysis draft" className="min-h-0 w-full flex-1 resize-none border-0 bg-[var(--workspace)] p-5 font-mono text-xs leading-6 text-[var(--gold-light)] outline-none selection:bg-[var(--alpha-gold-27)]" />
      </div>

      <aside className="flex flex-col border-l border-[var(--border)] bg-[var(--navigation)]/90 max-[1180px]:col-span-2 max-[1180px]:border-l-0 max-[1180px]:border-t">
        <div className="flex h-9 items-center gap-2 border-b border-[var(--border)] px-3">
          {(["question", "notes"] as RightTab[]).map((tab) => <button key={tab} onClick={() => setRightTab(tab)} className={rightTab === tab ? "rounded border border-[var(--border)] bg-[var(--surface-selected)] px-3 py-1 font-cinzel text-xs capitalize text-[var(--gold-light)]" : "px-3 py-1 font-cinzel text-xs capitalize text-[var(--muted)]"}>{tab}</button>)}
        </div>
        <div className="flex flex-1 flex-col justify-between gap-5 p-4">
          {rightTab === "question" ? <div className="space-y-4">
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
              <p className="font-cinzel text-xs font-semibold text-[var(--gold-light)]">Investigation objective</p>
              <p className="mt-2 font-spectral text-xs leading-5 text-[var(--parchment)]">{challenge.briefing}</p>
            </div>
            <div><p className="mb-2 font-cinzel text-[10px] uppercase tracking-wider text-[var(--muted)]">Required deliverables</p><ul className="space-y-2">{challenge.deliverables.map((item) => <li key={item} className="flex gap-2 font-spectral text-xs leading-5 text-[var(--muted)]"><span className="text-[var(--gold)]">◆</span>{item}</li>)}</ul></div>
          </div> : <div><label htmlFor="investigator-notes" className="mb-2 block font-cinzel text-[10px] uppercase tracking-wider text-[var(--muted)]">Investigator findings</label><textarea id="investigator-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Record evidence references and findings…" className="h-64 w-full resize-none rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3 font-spectral text-xs leading-5 text-[var(--parchment)] outline-none focus:border-[var(--gold)]" /></div>}
          <div className="space-y-3 border-t border-[var(--divider)] pt-4">
            {error ? <p role="alert" className="text-xs text-[var(--color-danger-text)]">{error}</p> : null}
            {notice ? <p role="status" className="text-xs text-[var(--color-success-text)]">{notice}</p> : null}
            <div className="flex items-center justify-between gap-3">
              <button className="flex items-center gap-2 font-cinzel text-[10px] text-[var(--muted)] hover:text-[var(--gold-light)]" onClick={() => uploadInput.current?.click()} disabled={Boolean(pending)}><Paperclip size={13} aria-hidden="true" /> Attach file</button>
              <input ref={uploadInput} className="sr-only" type="file" accept=".py,.ipynb,.csv,.pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} />
              <button className="button button-gold" onClick={() => void saveDraft()} disabled={Boolean(pending)}>{pending === "save" ? <LoaderCircle className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}{pending === "save" ? "Saving…" : "Save draft"}</button>
            </div>
            <button className="button button-outline w-full" onClick={() => void finalize()} disabled={Boolean(pending)}>{pending === "finalize" ? <LoaderCircle className="spin" aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}{pending === "finalize" ? "Finalizing…" : "Finalize official solution"}</button>
          </div>
        </div>
      </aside>
    </div>

    <div className="h-52 shrink-0 bg-[var(--navigation)]">
      <div className="flex h-9 items-center gap-2 border-b border-[var(--border)] px-4">
        {(["terminal", "results", "tests"] as Panel[]).map((item) => <button key={item} onClick={() => setPanel(item)} className={panel === item ? "h-full border-b-2 border-[var(--gold)] px-3 font-mono text-xs capitalize text-[var(--gold-light)]" : "px-3 font-mono text-xs capitalize text-[var(--muted-quiet)]"}>{item}</button>)}
      </div>
      <div className="p-5 font-mono text-xs leading-6">
        {panel === "terminal" ? <><p className="font-semibold text-[var(--gold-light)]">$ finquest-run analysis.py</p><p className="text-[var(--color-warning-text)]">Execution unavailable: the isolated Python sandbox is not connected in this phase.</p><p className="text-[var(--muted)]">Save the draft or attach a .py/.ipynb file. Code is never executed inside the API server.</p></> : null}
        {panel === "results" ? <><p className="text-[var(--muted)]">No authoritative execution result exists.</p><p className="text-[var(--muted-quiet)]">Results will appear here after the sandbox and execution-result API are implemented.</p></> : null}
        {panel === "tests" ? <><p className="text-[var(--muted)]">Automated forensic tests are not available.</p><p className="text-[var(--muted-quiet)]">No fabricated pass/fail status is displayed.</p></> : null}
      </div>
    </div>
  </section>;
}
