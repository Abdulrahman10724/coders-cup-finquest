"use client";

import { useEffect, useState } from "react";
import { Download, FileClock, LoaderCircle } from "lucide-react";
import { executionApi } from "@/lib/api/client";
import type { ExecutionRecord, ExecutionResult } from "@/types/api";

type ConsoleTab = "output" | "errors" | "details" | "files" | "history";

const labels: Record<ExecutionRecord["status"], string> = {
  queued: "Queued",
  preparing: "Preparing sandbox",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  timed_out: "Timed out",
  cancelled: "Cancelled",
  infrastructure_error: "Environment unavailable",
};

function date(value: string | null | undefined) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(value)) : "—";
}

function bytes(value: number) {
  return value < 1024 ? `${value} B` : `${(value / 1024).toFixed(1)} KB`;
}

function emptyError(result: ExecutionResult | undefined) {
  if (!result) return "No execution error is selected.";
  if (result.status === "timed_out") return "Execution exceeded the configured wall-clock limit.";
  if (result.status === "cancelled") return "Execution was cancelled and no success result was recorded.";
  if (result.status === "infrastructure_error") return "The isolated execution environment was unavailable. Try again after worker readiness is restored.";
  if (result.error_category === "output_limit") return "Execution was stopped after reaching the output limit.";
  if (result.error_category === "out_of_memory") return "Execution exceeded the sandbox memory limit.";
  return "This execution did not produce stderr.";
}

export function ExecutionConsole({ record, result, history, historyTotal, loadingHistory, onOpenResult }: {
  record?: ExecutionRecord;
  result?: ExecutionResult;
  history: ExecutionRecord[];
  historyTotal: number;
  loadingHistory: boolean;
  onOpenResult: (record: ExecutionRecord) => void;
}) {
  const [tab, setTab] = useState<ConsoleTab>("output");
  const [downloadError, setDownloadError] = useState("");
  const active = record && ["queued", "preparing", "running"].includes(record.status);

  useEffect(() => {
    if (result && result.status !== "succeeded" && (result.stderr || result.error_category)) {
      setTab("errors");
    }
  }, [result]);

  async function download(artifactId: string) {
    if (!record) return;
    setDownloadError("");
    try {
      const link = await executionApi.artifactDownload(record.execution_id, artifactId);
      location.assign(link.url);
    } catch (reason) {
      setDownloadError(reason instanceof Error ? reason.message : "The generated file could not be downloaded.");
    }
  }

  const tabs: { id: ConsoleTab; label: string }[] = [
    { id: "output", label: "Output" },
    { id: "errors", label: "Errors" },
    { id: "details", label: "Execution details" },
    { id: "files", label: "Generated files" },
    { id: "history", label: `History${historyTotal ? ` (${historyTotal})` : ""}` },
  ];

  return <section className="execution-console" aria-live="polite">
    <header>
      <div role="tablist" aria-label="Execution result views">
        {tabs.map((item) => <button
          key={item.id}
          role="tab"
          aria-selected={tab === item.id}
          onClick={() => setTab(item.id)}
          className={tab === item.id ? "is-active" : ""}
        >{item.label}</button>)}
      </div>
      <div className={`execution-state execution-state-${record?.status ?? "idle"}`}>
        {active ? <LoaderCircle className="spin" aria-hidden="true" /> : null}
        <span>{record ? labels[record.status] : "Ready"}</span>
      </div>
    </header>
    <div className="execution-console-body">
      {tab === "output" ? <div className="console-stream">
        <p className="console-command">$ finquest-run analysis.py</p>
        {result?.stdout ? <pre data-testid="execution-stdout">{result.stdout}</pre> : <p className="console-empty">{active ? `${labels[record.status]}…` : result?.status === "succeeded" ? "Execution completed successfully but wrote no stdout. Use print(...) to display a value or table." : "Run Python to display authoritative stdout."}</p>}
        {result?.output_truncated ? <p className="console-warning">Output reached the configured limit and was truncated.</p> : null}
      </div> : null}

      {tab === "errors" ? <div className="console-stream console-errors">
        {result?.stderr ? <pre data-testid="execution-stderr">{result.stderr}</pre> : <p className="console-empty">{emptyError(result)}</p>}
        {result?.error_category ? <p className="console-category">Category: {result.error_category.replaceAll("_", " ")}</p> : null}
      </div> : null}

      {tab === "details" ? <dl className="execution-details">
        <div><dt>Execution ID</dt><dd>{record?.execution_id ?? "—"}</dd></div>
        <div><dt>Status</dt><dd>{record ? labels[record.status] : "Ready"}</dd></div>
        <div><dt>Runtime</dt><dd>{result?.runtime_identifier ?? record?.runtime_identifier ?? "—"}</dd></div>
        <div><dt>Started</dt><dd>{date(record?.started_at)}</dd></div>
        <div><dt>Finished</dt><dd>{date(record?.finished_at)}</dd></div>
        <div><dt>Duration</dt><dd>{result ? `${result.duration_ms} ms` : "—"}</dd></div>
        <div><dt>Exit code</dt><dd>{result?.exit_code ?? "—"}</dd></div>
        <div><dt>Dataset paths</dt><dd>{record?.datasets.map((item) => item.path).join(", ") || "None"}</dd></div>
        {result?.resource_usage && Object.keys(result.resource_usage).length ? <div className="execution-resource"><dt>Reported limits</dt><dd><pre>{JSON.stringify(result.resource_usage, null, 2)}</pre></dd></div> : null}
      </dl> : null}

      {tab === "files" ? <div className="execution-files">
        {downloadError ? <p role="alert" className="console-warning">{downloadError}</p> : null}
        {result?.artifacts.length ? result.artifacts.map((artifact) => <article key={artifact.id}>
          <div><strong>{artifact.filename}</strong><span>{artifact.media_type} · {bytes(artifact.size_bytes)}</span></div>
          <button onClick={() => void download(artifact.id)}><Download aria-hidden="true" /> Download</button>
        </article>) : <p className="console-empty">This execution produced no downloadable files.</p>}
      </div> : null}

      {tab === "history" ? <div className="execution-history">
        {loadingHistory ? <p className="console-empty">Reading execution ledger…</p> : history.length ? history.map((item) => <button
          key={item.execution_id}
          onClick={() => { onOpenResult(item); setTab(item.status === "succeeded" ? "output" : "errors"); }}
          className={record?.execution_id === item.execution_id ? "is-selected" : ""}
        >
          <FileClock aria-hidden="true" />
          <span><strong>{labels[item.status]}</strong><small>{date(item.created_at)}</small></span>
          <code>{item.execution_id.slice(0, 8)}</code>
        </button>) : <p className="console-empty">No Python executions have been recorded for this challenge.</p>}
      </div> : null}
    </div>
  </section>;
}
