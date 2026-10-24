"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, FileUp, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import { apiRequest, competitionApi } from "@/lib/api/client";
import type { Challenge, SubmissionDraft } from "@/types/api";

function label(key: string) { return key.replaceAll("_", " ").replace(/^./, value => value.toUpperCase()); }

export function SubmissionWorkbench({ challenge }: { challenge: Challenge }) {
  const [answer,setAnswer] = useState<Record<string, unknown>>({}); const [draft,setDraft] = useState<SubmissionDraft>();
  const [notice,setNotice] = useState(""); const [error,setError] = useState(""); const [pending,setPending] = useState("");
  const idempotency = useRef(crypto.randomUUID());
  useEffect(() => {
    competitionApi.submissions()
      .then(data => {
        const existing=data.drafts.find(item=>item.challenge_id===challenge.id);
        if(existing){setDraft(existing);setAnswer(existing.structured_answer);}
      })
      .catch(reason => setError(reason instanceof Error ? reason.message : "The team draft could not be loaded."));
  }, [challenge.id]);
  const schema = challenge.configuration.answer_schema ?? { summary: "string" as const };
  function update(key: string, type: string, raw: string) {
    const value = type === "integer" ? (raw === "" ? "" : Number(raw)) : type === "string[]" ? raw.split("\n").map(item=>item.trim()).filter(Boolean) : raw;
    setAnswer(current => ({...current,[key]:value})); setNotice("");
  }
  async function save(event?: FormEvent): Promise<boolean> {
    event?.preventDefault(); setPending("save"); setError("");
    try { const saved=await apiRequest<SubmissionDraft>(`/submissions/${challenge.id}/draft`,{method:"PUT",body:JSON.stringify({structured_answer:answer,expected_revision:draft?.revision})}); setDraft(saved); setNotice("Draft saved to the team vault."); return true; }
    catch(reason){setError(reason instanceof Error?reason.message:"Draft could not be saved.");return false;} finally{setPending("");}
  }
  async function upload(file: File) {
    setPending("upload"); setError(""); const body=new FormData(); body.set("file",file);
    try { await apiRequest(`/submissions/${challenge.id}/files`,{method:"POST",body}); const data=await competitionApi.submissions(); const updated=data.drafts.find(item=>item.challenge_id===challenge.id); setDraft(updated); setNotice(`${file.name} secured in private storage.`); }
    catch(reason){setError(reason instanceof Error?reason.message:"Evidence upload failed.");} finally{setPending("");}
  }
  async function finalize() {
    if (!confirm("Finalize this version? It will be added permanently to the official submission history.")) return;
    setError("");
    if (!await save()) return;
    setPending("finalize");
    try { await apiRequest(`/submissions/${challenge.id}/finalize`,{method:"POST",body:JSON.stringify({idempotency_key:idempotency.current})}); setNotice("Official solution finalized and recorded."); setDraft(undefined); idempotency.current=crypto.randomUUID(); }
    catch(reason){setError(reason instanceof Error?reason.message:"Finalization failed. Your draft remains recoverable.");} finally{setPending("");}
  }
  return <form className="submission-workbench" onSubmit={save}>
    <header><div><p className="section-kicker">Structured findings</p><h2>Team response</h2></div>{draft ? <span className="saved-state"><Check aria-hidden="true" /> Revision {draft.revision}</span> : null}</header>
    {Object.entries(schema).map(([key,type]) => <div className="field-group" key={key}><label htmlFor={key}>{label(key)}</label>{type === "string" ? <textarea id={key} rows={5} value={String(answer[key]??"")} onChange={event=>update(key,type,event.target.value)} /> : type === "string[]" ? <textarea id={key} rows={4} value={Array.isArray(answer[key])?(answer[key] as string[]).join("\n"):""} onChange={event=>update(key,type,event.target.value)} aria-describedby={`${key}-help`} /> : <input id={key} type="number" min="0" value={String(answer[key]??"")} onChange={event=>update(key,type,event.target.value)} />} {type === "string[]" ? <small id={`${key}-help`}>Enter one evidence reference per line.</small> : null}</div>)}
    <div className="evidence-upload"><div><FileUp aria-hidden="true" /><span><strong>Supporting evidence</strong><small>Python, Jupyter, CSV or PDF · maximum 10 MB</small></span></div><label className="button button-outline">{pending==="upload"?<LoaderCircle className="spin" />:"Choose file"}<input type="file" accept=".py,.ipynb,.csv,.pdf" disabled={Boolean(pending)} onChange={event=>{const file=event.target.files?.[0];if(file)void upload(file);event.target.value="";}} /></label></div>
    {draft?.files.length ? <ul className="evidence-list">{draft.files.map(file=><li key={file.id}><ShieldCheck aria-hidden="true" />{file.original_filename}<span>{Math.ceil(file.size_bytes/1024)} KB</span></li>)}</ul>:null}
    {error?<p className="form-error" role="alert">{error}</p>:null}{notice?<p className="form-success" role="status">{notice}</p>:null}
    <footer><button className="button button-outline" type="submit" disabled={Boolean(pending)}><Save aria-hidden="true" />{pending==="save"?"Saving…":"Save draft"}</button><button className="button button-gold" type="button" disabled={Boolean(pending)} onClick={finalize}><ShieldCheck aria-hidden="true" />{pending==="finalize"?"Finalizing…":"Finalize official solution"}</button></footer>
  </form>;
}
