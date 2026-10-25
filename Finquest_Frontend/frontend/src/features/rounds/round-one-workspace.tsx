"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight, CircleStop, Database, FileCode, FileText, Film, Folder,
  LoaderCircle, Maximize2, Paperclip, Play, RotateCcw, Save, ShieldCheck,
} from "lucide-react";
import { ExecutionConsole } from "@/features/execution/execution-console";
import { PythonCodeEditor } from "@/features/execution/python-code-editor";
import { MAX_SOURCE_BYTES, useExecutionSession } from "@/features/execution/use-execution-session";
import { apiRequest, competitionApi } from "@/lib/api/client";
import type { Challenge, Dataset, RoundSummary, SubmissionDraft } from "@/types/api";

function runtimePath(dataset?: Dataset) {
  if (!dataset) return "/datasets/dataset_1.csv";
  const suffix = dataset.original_filename.match(/\.(csv|json|xlsx)$/i)?.[0].toLowerCase();
  return `/datasets/dataset_1${suffix ?? ".csv"}`;
}

function starterCode(dataset?: Dataset) {
  const path = runtimePath(dataset);
  return [
    "import pandas as pd",
    "",
    "# The selected official dataset is mounted read-only inside the sandbox.",
    `dataset = pd.read_csv(${JSON.stringify(path)})`,
    "",
    "# Add your investigation below.",
    "print(dataset.head())",
  ].join("\n");
}

type RightTab = "question" | "notes" | "dataset";

export function RoundOneWorkspace({ round, challenge }: { round: RoundSummary; challenge: Challenge }) {
  const workspace = useRef<HTMLDivElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(() => starterCode());
  const [savedCode, setSavedCode] = useState(() => starterCode());
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState<SubmissionDraft>();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState("");
  const [rightTab, setRightTab] = useState<RightTab>("question");
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const execution = useExecutionSession(challenge.id);

  const selectedDataset = useMemo(
    () => datasets.find((item) => item.id === selectedDatasetId),
    [datasets, selectedDatasetId],
  );
  const acceptedPath = execution.record?.datasets.find((item) => item.id === selectedDatasetId)?.path;
  const unsaved = code !== savedCode;
  const sourceBytes = useMemo(() => new TextEncoder().encode(code).byteLength, [code]);

  useEffect(() => {
    let current = true;
    Promise.all([competitionApi.submissions(), competitionApi.datasets()])
      .then(([submissionData, datasetData]) => {
        if (!current) return;
        const existing = submissionData.drafts.find((item) => item.challenge_id === challenge.id);
        const authorized = datasetData.filter((item) => item.challenge_id === challenge.id || item.id === challenge.dataset_id);
        setDraft(existing);
        setDatasets(authorized);
        const initialDataset = authorized.find((item) => item.id === challenge.dataset_id) ?? authorized[0];
        setSelectedDatasetId(initialDataset?.id ?? "");
        const initialCode = existing?.code || starterCode(initialDataset);
        setCode(initialCode);
        setSavedCode(initialCode);
        const savedNotes = existing?.structured_answer.investigator_notes;
        if (typeof savedNotes === "string") setNotes(savedNotes);
      })
      .catch((reason) => {
        if (current) setError(reason instanceof Error ? reason.message : "Workspace data could not be loaded.");
      });
    return () => { current = false; };
  }, [challenge.dataset_id, challenge.id]);

  useEffect(() => {
    function protectUnsaved(event: BeforeUnloadEvent) {
      if (!unsaved) return;
      event.preventDefault();
    }
    window.addEventListener("beforeunload", protectUnsaved);
    return () => window.removeEventListener("beforeunload", protectUnsaved);
  }, [unsaved]);

  async function saveDraft(): Promise<boolean> {
    setPending("save");
    setError("");
    setNotice("");
    try {
      const saved = await apiRequest<SubmissionDraft>(`/submissions/${challenge.id}/draft`, {
        method: "PUT",
        body: JSON.stringify({
          structured_answer: { ...(draft?.structured_answer ?? {}), investigator_notes: notes },
          code,
          expected_revision: draft?.revision,
        }),
      });
      setDraft(saved);
      setSavedCode(saved.code ?? code);
      setNotice("Draft code and investigation notes saved to the team vault.");
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Draft could not be saved.");
      return false;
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
      await apiRequest(`/submissions/${challenge.id}/files`, { method: "POST", body });
      const data = await competitionApi.submissions();
      setDraft(data.drafts.find((item) => item.challenge_id === challenge.id));
      setNotice(`${file.name} attached to the private team draft.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Evidence upload failed.");
    } finally {
      setPending("");
    }
  }

  function resetCode() {
    if (unsaved && !confirm("Replace the current unsaved code with the official starter script?")) return;
    setCode(starterCode(selectedDataset));
    setNotice("Starter script restored locally. Save the draft to persist it.");
  }

  async function maximize() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await workspace.current?.requestFullscreen();
  }

  return <section ref={workspace} className="round-one-ide">
    <header className="round-one-toolbar">
      <div className="round-one-context">
        <span>{round.title}</span><ChevronRight aria-hidden="true" /><strong>Python investigation</strong>
        <i className={unsaved ? "is-unsaved" : "is-saved"}>{unsaved ? "Local changes" : draft ? `Draft revision ${draft.revision}` : "Starter code"}</i>
      </div>
      <div className="round-one-actions">
        <Link href={`/rounds/${round.id}/cinematic`}><Film aria-hidden="true" /> Replay story</Link>
        {execution.isActive ? <button className="runner-stop" onClick={() => void execution.cancel()} disabled={execution.record?.cancel_requested}>
          {execution.record?.cancel_requested ? <LoaderCircle className="spin" aria-hidden="true" /> : <CircleStop aria-hidden="true" />}
          {execution.record?.cancel_requested ? "Stopping…" : "Stop"}
        </button> : <button
          className="runner-start"
          onClick={() => void execution.run(code, selectedDatasetId ? [selectedDatasetId] : [])}
          disabled={!code.trim() || sourceBytes > MAX_SOURCE_BYTES}
        ><Play aria-hidden="true" /> Run Code</button>}
        <button className="icon-button" aria-label="Toggle fullscreen workspace" onClick={() => void maximize()}><Maximize2 aria-hidden="true" /></button>
      </div>
    </header>

    <div className="round-one-grid">
      <aside className="round-file-tree">
        <header><Folder aria-hidden="true" /> Files</header>
        <div>
          <p><Folder aria-hidden="true" /> datasets/</p>
          {selectedDataset ? <Link href={`/datasets?dataset=${selectedDataset.id}`}><FileText aria-hidden="true" /><span>{selectedDataset.original_filename}<small>{acceptedPath ?? runtimePath(selectedDataset)}</small></span></Link> : <span className="tree-empty">No dataset selected</span>}
          <p><Folder aria-hidden="true" /> scripts/</p>
          <button className="tree-active"><FileCode aria-hidden="true" /> analysis.py</button>
          {draft?.files.length ? <div className="tree-evidence"><p>evidence/</p>{draft.files.map((file) => <span key={file.id}><ShieldCheck aria-hidden="true" />{file.original_filename}</span>)}</div> : null}
        </div>
      </aside>

      <div className="round-editor-pane">
        <header>
          <span><FileCode aria-hidden="true" /> analysis.py {unsaved ? <b aria-label="Unsaved changes">●</b> : null}</span>
          <div><span>{sourceBytes.toLocaleString()} / {MAX_SOURCE_BYTES.toLocaleString()} bytes</span><button onClick={resetCode}><RotateCcw aria-hidden="true" /> Reset</button></div>
        </header>
        <PythonCodeEditor value={code} onChange={(value) => { setCode(value); execution.clearError(); setNotice(""); }} />
      </div>

      <aside className="round-investigation-pane">
        <div className="round-side-tabs">
          {(["question", "notes", "dataset"] as RightTab[]).map((tab) => <button key={tab} onClick={() => setRightTab(tab)} className={rightTab === tab ? "is-active" : ""}>{tab}</button>)}
        </div>
        <div className="round-side-content">
          {rightTab === "question" ? <div className="round-question">
            <section><p>Investigation objective</p><h2>{challenge.title}</h2><span>{challenge.briefing}</span></section>
            <div><p>Required deliverables</p><ul>{challenge.deliverables.map((item) => <li key={item}><span>◆</span>{item}</li>)}</ul></div>
          </div> : null}
          {rightTab === "notes" ? <div className="round-notes"><label htmlFor="investigator-notes">Investigator findings</label><textarea id="investigator-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Record evidence references and findings…" /></div> : null}
          {rightTab === "dataset" ? <div className="round-dataset-selector">
            <div><Database aria-hidden="true" /><span><strong>Official evidence</strong><small>Only challenge-authorized files can enter the sandbox.</small></span></div>
            {datasets.length ? <label><span>Selected dataset</span><select value={selectedDatasetId} onChange={(event) => setSelectedDatasetId(event.target.value)} disabled={execution.isActive}>
              <option value="">Run without a dataset</option>
              {datasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.original_filename}</option>)}
            </select></label> : <p>No execution dataset has been released for this challenge.</p>}
            {selectedDataset ? <article><strong>{selectedDataset.name}</strong><p>{selectedDataset.description}</p><code>{acceptedPath ?? runtimePath(selectedDataset)}</code><small>{acceptedPath ? "Path confirmed by the execution API." : "The API confirms the final read-only path when the job is accepted."}</small></article> : null}
          </div> : null}

          <div className="round-draft-actions">
            {error ? <p role="alert" className="round-error">{error}</p> : null}
            {execution.error ? <p role="alert" className="round-error">{execution.error}</p> : null}
            {notice ? <p role="status" className="round-notice">{notice}</p> : null}
            <div><button onClick={() => uploadInput.current?.click()} disabled={Boolean(pending)}><Paperclip aria-hidden="true" /> Attach evidence</button><input ref={uploadInput} className="sr-only" type="file" accept=".py,.ipynb,.csv,.pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ""; }} />
              <button className="button button-gold" onClick={() => void saveDraft()} disabled={Boolean(pending)}>{pending === "save" ? <LoaderCircle className="spin" aria-hidden="true" /> : <Save aria-hidden="true" />}{pending === "save" ? "Saving…" : "Save Draft"}</button></div>
            <Link className="button button-outline" href={`/challenges/${challenge.id}`}><ShieldCheck aria-hidden="true" /> Open Final Submission</Link>
            <p className="submission-separation">Run Code tests the current local buffer. Save Draft and Final Submission remain separate official actions.</p>
          </div>
        </div>
      </aside>
    </div>

    <ExecutionConsole
      record={execution.record}
      result={execution.result}
      history={execution.history}
      historyTotal={execution.historyTotal}
      loadingHistory={execution.loadingHistory}
      onOpenResult={(item) => void execution.openResult(item)}
    />
  </section>;
}
