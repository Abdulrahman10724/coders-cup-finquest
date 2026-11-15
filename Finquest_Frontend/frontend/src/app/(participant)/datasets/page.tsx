"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Search } from "lucide-react";
import { InlineError, PageHeading } from "@/components/competition/shared";
import { apiRequest, competitionApi } from "@/lib/api/client";
import type { Dataset, DatasetPreview } from "@/types/api";

export default function DatasetsPage() {
  const [datasets, setDatasets] = useState<Dataset[]>();
  const [selected, setSelected] = useState("");
  const [preview, setPreview] = useState<DatasetPreview>();
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    competitionApi.datasets().then((items) => {
      setDatasets(items);
      const requested = new URLSearchParams(location.search).get("dataset");
      setLoading(items.length > 0);
      setSelected(items.some((item) => item.id === requested) ? requested! : items[0]?.id ?? "");
    }).catch((reason) => setError(reason instanceof Error ? reason.message : "Datasets unavailable."));
  }, []);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    competitionApi.preview(selected, offset, 25).then((data) => {
      if (active) { setPreview(data); setError(""); }
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Preview unavailable.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [selected, offset]);

  const rows = useMemo(() => {
    if (!preview) return [];
    const term = query.toLowerCase().trim();
    return term ? preview.rows.filter((row) => Object.values(row).some((value) => value?.toLowerCase().includes(term))) : preview.rows;
  }, [preview, query]);

  async function download() {
    const data = await apiRequest<{ url: string }>(`/datasets/${selected}/download-url`, { method: "POST" });
    location.assign(data.url);
  }

  function chooseDataset(id: string) {
    setLoading(true);
    setSelected(id);
    setOffset(0);
  }

  function changePage(nextOffset: number) {
    setLoading(true);
    setOffset(nextOffset);
  }

  return <>
    <PageHeading title="Dataset explorer" description="Preview a controlled window of released evidence or request a short-lived secure download link." action={<button className="button button-gold" disabled={!selected} onClick={download}><Download aria-hidden="true" />Download original</button>} />
    {error ? <InlineError message={error} /> : null}
    <div className="dataset-workspace">
      <aside className="dataset-register"><header>Released evidence</header>
        {datasets?.map((dataset) => <button key={dataset.id} className={selected === dataset.id ? "is-active" : ""} onClick={() => chooseDataset(dataset.id)}><FileSpreadsheet aria-hidden="true" /><span><strong>{dataset.name}</strong><small>{dataset.round_title} · {dataset.row_count ?? "—"} records</small></span></button>)}
        {datasets?.length === 0 ? <p>No evidence released.</p> : null}
      </aside>
      <section className="dataset-preview">
        <header><div><span>{preview?.dataset.original_filename ?? "Select a dataset"}</span><strong>{preview?.dataset.description}</strong></div><label className="table-search"><Search aria-hidden="true" /><span className="sr-only">Search current preview</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter loaded rows" /></label></header>
        <div className="table-frame" aria-busy={loading}>{loading ? <div className="table-loading">Reading evidence window…</div> : preview ? <table><thead><tr>{preview.columns.map((column) => <th key={column}>{column.replaceAll("_", " ")}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={offset + index}>{preview.columns.map((column) => <td key={column}>{row[column] || <span className="missing-value">missing</span>}</td>)}</tr>)}</tbody></table> : <div className="empty-copy">Choose released evidence to inspect its first records.</div>}</div>
        {preview ? <footer><span>Rows {preview.offset + 1}–{preview.offset + preview.returned}{preview.total_rows ? ` of ${preview.total_rows}` : ""}</span><div><button className="icon-button" aria-label="Previous rows" disabled={offset === 0} onClick={() => changePage(Math.max(0, offset - 25))}><ChevronLeft /></button><button className="icon-button" aria-label="Next rows" disabled={preview.returned < preview.limit || (preview.total_rows !== null && offset + preview.returned >= preview.total_rows)} onClick={() => changePage(offset + 25)}><ChevronRight /></button></div></footer> : null}
      </section>
    </div>
  </>;
}
