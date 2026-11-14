"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Clipboard, KeyRound, Plus, Printer, RefreshCw, Search, ShieldAlert, UserRoundCheck } from "lucide-react";
import { adminApi, type AdminTeam, type CredentialIssue, type RoundControl } from "@/lib/api/admin";

const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const rows = (value: unknown) => Array.isArray(value) ? value.map(record) : [];
const text = (value: unknown, fallback = "—") => value === null || value === undefined || value === "" ? fallback : String(value);
const date = (value: unknown) => value ? new Date(String(value)).toLocaleString() : "—";

function Header({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return <header className="admin-page-header"><div><p>{eyebrow}</p><h1>{title}</h1><span>{copy}</span></div><time>{new Date().toLocaleDateString()}</time></header>;
}
function ErrorNotice({ value }: { value: string }) { return value ? <p className="admin-error" role="alert"><ShieldAlert />{value}</p> : null; }

export function AdminOverview() {
  const [data, setData] = useState<Record<string, unknown> | null>(null); const [error, setError] = useState("");
  useEffect(() => { adminApi.dashboard().then(setData).catch(e => setError(e.message)); }, []);
  const completion = record(data?.round_completion);
  const metrics: [string, unknown][] = [["Registered teams",data?.total_teams],["Active teams",data?.active_teams],["Inactive teams",data?.inactive_teams],["Participants",data?.total_participants],["Round 1 complete",completion["1"]],["Round 2 complete",completion["2"]],["Round 3 complete",completion["3"]]];
  return <><Header eyebrow="Operational command" title="Competition overview" copy="Authoritative team, submission and round state."/><ErrorNotice value={error}/>
    <section className="admin-kpis">{metrics.map(([label,value])=><article key={label}><span>{label}</span><strong>{data ? text(value,"0") : "—"}</strong></article>)}</section>
    <section className="admin-panel"><h2>Round state</h2><div className="round-control-grid">{rows(data?.rounds).map(round=><article key={text(round.id)}><p>Round {text(round.sequence)}</p><h2>{text(round.title)}</h2><span className={`state state-${text(round.state)}`}>{text(round.state)}</span></article>)}</div></section>
  </>;
}

function CredentialSlip({ issue, close }: { issue: CredentialIssue; close: () => void }) {
  async function copy() { await navigator.clipboard.writeText(`FinQuest\nTeam: ${issue.team_name}\nLogin ID: ${issue.login_id}\nTemporary password: ${issue.temporary_password}\nLogin: ${issue.login_url}`); }
  return <div className="credential-slip" role="status"><p>Issued once · store securely</p><h2>Credentials issued</h2><dl><dt>Team</dt><dd>{issue.team_name}</dd><dt>Login ID</dt><dd>{issue.login_id}</dd><dt>Temporary password</dt><dd className="secret-value">{issue.temporary_password}</dd><dt>Login URL</dt><dd>{issue.login_url}</dd></dl><div><button className="button button-gold" onClick={copy}><Clipboard/>Copy credentials</button><button className="button button-outline" onClick={() => window.print()}><Printer/>Print slip</button><button className="button button-ghost" onClick={close}>Hide permanently</button></div></div>;
}

export function TeamsConsole() {
  const [teams,setTeams]=useState<AdminTeam[]>([]); const [search,setSearch]=useState(""); const [query,setQuery]=useState("");
  const [error,setError]=useState(""); const [notice,setNotice]=useState(""); const [issue,setIssue]=useState<CredentialIssue|null>(null);
  const [detail,setDetail]=useState<Record<string,unknown>|null>(null); const [busy,setBusy]=useState("");
  const load=useCallback(()=>adminApi.teams(query).then(setTeams).catch(e=>setError(e.message)),[query]);
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const fetchTeams = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (inFlight) return;
      inFlight = true;
      adminApi.teams(query)
        .then((value) => {
          if (active) setTeams(value);
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          inFlight = false;
        });
    };
    fetchTeams();
    const interval = setInterval(fetchTeams, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [query]);
  async function create(event:FormEvent<HTMLFormElement>){event.preventDefault();setError("");const f=new FormData(event.currentTarget);try{const created=await adminApi.createTeam({name:String(f.get("name")),login_id:String(f.get("login_id")),members:[{display_name:String(f.get("captain")),designation:"captain",contact_email:String(f.get("contact_email")||"")||undefined}]});setIssue(created);event.currentTarget.reset();await load();}catch(e){setError(e instanceof Error?e.message:"Could not create team.");}}
  async function reset(team:AdminTeam){if(!confirm(`Rotate ${team.name}'s login password? Existing issued credentials will stop working.`))return;try{setIssue(await adminApi.resetCredentials(team.id));}catch(e){setError(e instanceof Error?e.message:"Reset failed.");}}
  async function inspect(team:AdminTeam){setBusy(team.id);try{setDetail(await adminApi.team(team.id));}catch(e){setError(e instanceof Error?e.message:"Team details could not be loaded.");}finally{setBusy("");}}
  async function toggle(team:AdminTeam){const next=team.status==="active"?"suspended":"active";if(!confirm(`${next==="suspended"?"Suspend":"Reactivate"} ${team.name}? This changes participant access but preserves all evidence.`))return;setBusy(team.id);try{await adminApi.setTeamStatus(team.id,next,`Administrator ${next} team access`);setNotice(`${team.name} is now ${next}.`);await load();}catch(e){setError(e instanceof Error?e.message:"Team status could not be changed.");}finally{setBusy("");}}
  return <><Header eyebrow="Team operations" title="Registered teams" copy="One shared Supabase identity per team; suspension preserves immutable competition evidence."/><ErrorNotice value={error}/>{notice?<p className="admin-success" role="status">{notice}</p>:null}{issue?<CredentialSlip issue={issue} close={()=>setIssue(null)}/>:null}
    <form className="admin-create-form" onSubmit={create}><h2><Plus/>Register a team</h2><label>Team name<input name="name" required maxLength={100}/></label><label>Login ID<input name="login_id" required pattern="[a-z0-9][a-z0-9-]{2,49}" placeholder="team-phoenix"/></label><label>Captain name<input name="captain" required/></label><label>Contact email (optional)<input name="contact_email" type="email"/></label><button className="button button-gold">Create & issue credentials</button></form>
    <section className="admin-panel"><form className="admin-toolbar" onSubmit={e=>{e.preventDefault();setQuery(search.trim());}}><label><Search/>Search teams<input value={search} onChange={e=>setSearch(e.target.value)}/></label><button><Search/>Search</button><button type="button" onClick={()=>void load()}><RefreshCw/>Refresh</button></form><div className="admin-table-wrap"><table><thead><tr><th>Team</th><th>Status</th><th>Login</th><th>Captain</th><th>Members</th><th>R1</th><th>R2</th><th>R3</th><th>Actions</th></tr></thead><tbody>{teams.map(team=><tr key={team.id}><td><strong>{team.name}</strong><small>Registered {date(team.created_at)}</small></td><td>{team.status}</td><td>{team.login_id??"Legacy account"}<small>{team.login_status}</small></td><td>{team.captain??"—"}<small>{team.captain_email}</small></td><td>{team.member_count}</td><td>{team.round_1_status}</td><td>{team.round_2_status}</td><td>{team.round_3_status}</td><td><div className="table-actions"><button onClick={()=>void inspect(team)} disabled={busy===team.id}><UserRoundCheck/>Details</button><button onClick={()=>void reset(team)} disabled={!team.login_id||busy===team.id}><KeyRound/>Reset</button><button onClick={()=>void toggle(team)} disabled={busy===team.id}>{team.status==="active"?"Suspend":"Reactivate"}</button></div></td></tr>)}</tbody></table>{!teams.length&&!error?<p className="admin-empty">No teams match this search.</p>:null}</div></section>
    {detail?<section className="admin-panel"><div className="admin-toolbar"><h2>{text(detail.name)} details</h2><button onClick={()=>setDetail(null)}>Close</button></div><dl className="admin-summary-grid"><div><dt>Status</dt><dd>{text(detail.status)}</dd></div><div><dt>Login ID</dt><dd>{text(detail.login_id,"Legacy account")}</dd></div><div><dt>Issued</dt><dd>{date(detail.issued_at)}</dd></div><div><dt>Rotated</dt><dd>{date(detail.rotated_at)}</dd></div></dl><h3>Roster</h3><div className="admin-table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Contact</th></tr></thead><tbody>{rows(detail.members).map(member=><tr key={text(member.id)}><td>{text(member.display_name)}</td><td>{text(member.designation)}</td><td>{text(member.contact_email)}</td></tr>)}</tbody></table></div><p className="admin-note">Permanent deletion is intentionally unavailable because submissions, contracts, receipts and audit evidence must be preserved.</p></section>:null}
  </>;
}

export function RoundControlConsole({ timerOnly=false }: { timerOnly?: boolean }) {
  const [rounds,setRounds]=useState<RoundControl[]>([]); const [error,setError]=useState(""); const [notice,setNotice]=useState("");
  const [reason,setReason]=useState("Authorized competition operation"); const [schedule,setSchedule]=useState<Record<string, unknown>|null>(null);
  const [durations,setDurations]=useState<Record<string,number>>({}); const [pending,setPending]=useState("");
  const load=useCallback(async()=>{try{const [controls,currentSchedule]=await Promise.all([adminApi.controls(),adminApi.schedule()]);setRounds(controls);setSchedule(currentSchedule);const configured=rows(currentSchedule.rounds);setDurations(Object.fromEntries(controls.map(round=>{const saved=configured.find(item=>item.round_id===round.round_id);return [round.round_id,Number(saved?.allocated_minutes??round.allocated_minutes??0)];})));}catch(e){setError(e instanceof Error?e.message:"Could not load round controls.");}},[]);
  useEffect(()=>{let active=true;Promise.all([adminApi.controls(),adminApi.schedule()]).then(([controls,currentSchedule])=>{if(!active)return;setRounds(controls);setSchedule(currentSchedule);const configured=rows(currentSchedule.rounds);setDurations(Object.fromEntries(controls.map(round=>{const saved=configured.find(item=>item.round_id===round.round_id);return [round.round_id,Number(saved?.allocated_minutes??round.allocated_minutes??0)];})));}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[]); const total=rounds.reduce((sum,round)=>sum+(durations[round.round_id]||0),0);
  async function act(round:RoundControl,action:string){let extension:number|undefined;if(["close","lock","unlock"].includes(action)&&!confirm(`${action.toUpperCase()} Round ${round.sequence}? Immutable submissions and audit history will be preserved.`))return;if(action==="extend"){const entered=prompt(`How many minutes should Round ${round.sequence} be extended?`,"5");if(entered===null)return;extension=Number(entered);if(!Number.isInteger(extension)||extension<=0){setError("Enter a positive whole number of extension minutes.");return;}}setError("");setNotice("");setPending(`${round.round_id}:${action}`);try{const updated=await adminApi.control(round.round_id,{action,expected_revision:round.revision,reason,extension_minutes:extension});setRounds(current=>current.map(item=>item.round_id===updated.round_id?updated:item));setNotice(action==="extend"?`Round ${round.sequence} extended by ${extension} minutes.`:`Round ${round.sequence} is now ${updated.state.toUpperCase()}.`);}catch(e){setError(e instanceof Error?e.message:"Command failed.");}finally{setPending("");}}
  async function saveSchedule(){if(total!==120){setError(`Allocate exactly 120 minutes. Currently allocated: ${total}.`);return;}setPending("schedule:save");try{const revision=schedule?.status==="draft"?Number(schedule.revision):null;const saved=await adminApi.saveSchedule(rounds.map(round=>({round_id:round.round_id,allocated_minutes:durations[round.round_id]})),revision);setSchedule(saved);setNotice("Schedule draft saved. Publish it to activate these durations.");}catch(e){setError(e instanceof Error?e.message:"Schedule failed.");}finally{setPending("");}}
  async function publish(){if(!schedule?.id||typeof schedule.revision!=="number")return;setPending("schedule:publish");try{const published=await adminApi.publishSchedule(String(schedule.id),schedule.revision);setSchedule(published);setNotice("Competition schedule published.");await load();}catch(e){setError(e instanceof Error?e.message:"Schedule publication failed.");}finally{setPending("");}}
  return <><Header eyebrow="Server-authoritative timing" title={timerOnly?"Competition timer":"Round Control Center"} copy="Revision-safe commands persist after refresh and every mutation is audited."/><ErrorNotice value={error}/>{notice?<p className="admin-success" role="status">{notice}</p>:null}<section className="admin-panel"><div className="admin-toolbar"><label>Operation reason<input value={reason} minLength={3} onChange={e=>setReason(e.target.value)}/></label></div>
    {timerOnly?<div className="schedule-editor"><div className="schedule-duration-grid">{rounds.map(round=><label key={round.round_id}>Round {round.sequence}: {round.title}<span><input type="number" min={1} max={118} value={durations[round.round_id]||""} onChange={event=>setDurations(current=>({...current,[round.round_id]:Number(event.target.value)}))}/> minutes</span></label>)}</div><div className={`schedule-total ${total===120?"is-valid":"is-invalid"}`}><strong>{total} / 120 minutes allocated</strong><span>{total===120?"Ready to save":`${120-total} minutes remaining`}</span></div><div className="schedule-actions"><button className="button button-gold" onClick={saveSchedule} disabled={Boolean(pending)}>Save schedule draft</button>{schedule?.status==="draft"?<button className="button button-outline" onClick={publish} disabled={Boolean(pending)}>Publish schedule</button>:null}<span>Current status: {text(schedule?.status,"unconfigured")}</span></div></div>:null}
    <div className="round-control-grid">{rounds.map(round=>{const busy=pending.startsWith(`${round.round_id}:`);const options=round.state==="closed"?["unlock"]:round.state==="locked"||round.state==="scheduled"?["open"]:round.state==="open"?["pause","close","lock","extend"]:round.state==="paused"?["resume","close","lock","extend"]:[];return <article key={round.round_id}><p>Round {round.sequence}</p><h2>{round.title}</h2><span className={`state state-${round.state}`}>{round.state}</span><dl><dt>Allocation</dt><dd>{round.allocated_minutes??"Not published"} min</dd><dt>Extension</dt><dd>{round.extension_seconds/60} min</dd><dt>Deadline</dt><dd>{date(round.effective_deadline)}</dd></dl><div>{!timerOnly?options.filter(a=>a!=="extend").map(action=><button key={action} disabled={busy||reason.trim().length<3} onClick={()=>void act(round,action)}>{pending===`${round.round_id}:${action}`?`${action}…`:action}</button>):null}<button disabled={busy||!options.includes("extend")} title={!options.includes("extend")?"A round can be extended only while open or paused.":undefined} onClick={()=>void act(round,"extend")}>Extend</button></div>{round.state==="closed"?<small>Unlock preserves evidence and resets only the next timer window. Open it in a separate confirmed action.</small>:null}</article>;})}</div></section></>;
}

function RoundOneReview({ value }: { value: unknown }) {
  const submissions = rows(value);
  if (!submissions.length) {
    return (
      <div style={{ padding: "2rem", textAlign: "center", background: "rgba(15, 23, 42, 0.6)", borderRadius: "8px", border: "1px dashed rgba(245, 158, 11, 0.3)" }}>
        <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.95rem", fontWeight: 600 }}>
          ⚡ Team has not submitted or saved a Round 1 draft yet.
        </p>
        <p style={{ margin: "6px 0 0", color: "#94a3b8", fontSize: "0.8rem" }}>
          As soon as the team enters Round 1 or saves a finding, live provisional scores and submission evidence will appear here in real time.
        </p>
      </div>
    );
  }

  return (
    <div className="review-stack">
      {submissions.map((item) => {
        const details = record(item.evaluation_details);
        const questionsList = ["q1", "q2", "q3", "q4", "q5", "q6", "q7"];
        const structured = record(item.structured_answer);
        const autoScore = item.automated_score !== null && item.automated_score !== undefined
          ? Number(item.automated_score).toFixed(2)
          : null;

        return (
          <article key={text(item.id)} className="r1-admin-review-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.15rem", color: "#f8cf6a" }}>
                  {text(item.question_title, "Round 1 Audit Submission")}
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                  Version {text(item.version)} · Status:{" "}
                  <span style={{ color: text(item.status) === "submitted" ? "#34d399" : "#f59e0b", fontWeight: 700 }}>
                    {text(item.status) === "submitted" ? "SUBMITTED & SEALED" : "IN PROGRESS (STARTED)"}
                  </span>{" "}
                  · {text(item.status) === "submitted" ? `Finalized: ${date(item.finalized_at || item.submitted_at)}` : "Live Draft Active"}
                </p>
              </div>

              {autoScore !== null ? (
                <div style={{
                  background: "linear-gradient(135deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.95))",
                  border: "2px solid #f59e0b",
                  borderRadius: "8px",
                  padding: "0.6rem 1.25rem",
                  textAlign: "center"
                }}>
                  <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "#fcd34d" }}>
                    Automated Score
                  </div>
                  <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#fef08a" }}>
                    {autoScore} <span style={{ fontSize: "0.9rem", color: "#94a3b8" }}>/ 100</span>
                  </div>
                  <div style={{ fontSize: "0.68rem", color: "#6ee7b7" }}>
                    Evaluation: {text(item.evaluation_status, "completed")}
                  </div>
                </div>
              ) : (
                <div style={{ padding: "0.5rem 1rem", background: "rgba(245, 158, 11, 0.15)", border: "1px solid rgba(245, 158, 11, 0.4)", borderRadius: "6px", fontSize: "0.8rem", color: "#fcd34d", textAlign: "center" }}>
                  <div style={{ fontWeight: 700 }}>⚡ Round 1 Started</div>
                  <div style={{ fontSize: "0.72rem", color: "#cbd5e1" }}>Evaluation pending submission</div>
                </div>
              )}
            </div>

            {/* Forensic Questions Breakdown (Q1–Q7) */}
            {Object.keys(details).length > 0 ? (
              <div style={{ marginTop: "1.25rem" }}>
                <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#cbd5e1", marginBottom: "0.5rem" }}>
                  Automated Grading Breakdown
                </h4>
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "0.6rem"
                }}>
                  {questionsList.map((qKey) => {
                    const qData = record(details[qKey]);
                    if (!qData || !Object.keys(qData).length) return null;
                    const correct = Boolean(qData.correct);
                    const pts = Number(qData.points ?? 0);
                    return (
                      <div
                        key={qKey}
                        style={{
                          background: correct ? "rgba(16, 185, 129, 0.1)" : "rgba(239, 68, 68, 0.08)",
                          border: `1px solid ${correct ? "rgba(16, 185, 129, 0.3)" : "rgba(239, 68, 68, 0.25)"}`,
                          borderRadius: "6px",
                          padding: "0.55rem 0.85rem",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center"
                        }}
                      >
                        <div style={{ overflow: "hidden" }}>
                          <strong style={{ fontSize: "0.82rem", color: correct ? "#6ee7b7" : "#fca5a5" }}>
                            {qKey.toUpperCase()}: {text(qData.title, qKey)}
                          </strong>
                          <div style={{ fontSize: "0.75rem", color: "#94a3b8", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "220px" }}>
                            Answer: &ldquo;{text(qData.user_answer, "(empty)")}&rdquo;
                          </div>
                        </div>
                        <span style={{
                          fontWeight: 700,
                          fontSize: "0.85rem",
                          color: correct ? "#34d399" : "#f87171",
                          marginLeft: "0.5rem",
                          whiteSpace: "nowrap"
                        }}>
                          {pts.toFixed(1)} / 5.0
                        </span>
                      </div>
                    );
                  })}

                  {/* Code Quality Component */}
                  {details.code_forensics ? (
                    <div style={{
                      background: "rgba(59, 130, 246, 0.1)",
                      border: "1px solid rgba(59, 130, 246, 0.3)",
                      borderRadius: "6px",
                      padding: "0.55rem 0.85rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}>
                      <div>
                        <strong style={{ fontSize: "0.82rem", color: "#93c5fd" }}>
                          Python Pipeline Script Quality
                        </strong>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                          Pipeline Ops &amp; Structure
                        </div>
                      </div>
                      <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "#60a5fa" }}>
                        {Number(record(details.code_forensics).points ?? 0).toFixed(1)} / {Number(record(details.code_forensics).max_points ?? 35).toFixed(1)}
                      </span>
                    </div>
                  ) : null}

                  {/* Cleaned CSV Evidence Component */}
                  {details.cleaned_evidence ? (
                    <div style={{
                      background: "rgba(168, 85, 247, 0.1)",
                      border: "1px solid rgba(168, 85, 247, 0.3)",
                      borderRadius: "6px",
                      padding: "0.55rem 0.85rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}>
                      <div>
                        <strong style={{ fontSize: "0.82rem", color: "#d8b4fe" }}>
                          Cleaned CSV Ledger Evidence
                        </strong>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                          {text(record(details.cleaned_evidence).filename, "cleaned_ledger.csv")}
                        </div>
                      </div>
                      <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "#c084fc" }}>
                        {Number(record(details.cleaned_evidence).points ?? 0).toFixed(1)} / {Number(record(details.cleaned_evidence).max_points ?? 30).toFixed(1)}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Official Submitted Python Pipeline Code */}
            {item.code ? (
              <div style={{ marginTop: "1.25rem" }}>
                <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#cbd5e1" }}>
                  Submitted Python Pipeline Code (audit_pipeline.py)
                </h4>
                <pre style={{
                  maxHeight: "340px",
                  overflowY: "auto",
                  padding: "0.85rem",
                  background: "#0a0e14",
                  border: "1px solid #1e293b",
                  borderRadius: "6px",
                  fontSize: "0.78rem",
                  fontFamily: "ui-monospace, monospace",
                  color: "#e2e8f0"
                }}>
                  {text(item.code)}
                </pre>
              </div>
            ) : null}

            {/* Structured Answers (Recorded Findings) */}
            {Object.keys(structured).length ? (
              <div style={{ marginTop: "1rem" }}>
                <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#cbd5e1" }}>
                  Recorded Structured Findings
                </h4>
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "0.4rem",
                  marginTop: "0.4rem"
                }}>
                  {Object.entries(structured).map(([k, v]) => (
                    <div key={k} style={{ background: "rgba(30, 41, 59, 0.4)", padding: "0.45rem 0.65rem", borderRadius: "4px" }}>
                      <span style={{ fontSize: "0.72rem", color: "#94a3b8", display: "block" }}>{k}:</span>
                      <strong style={{ fontSize: "0.82rem", color: "#f1f5f9" }}>{String(v)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Evidence Files */}
            <div style={{ marginTop: "1rem", fontSize: "0.82rem", color: "#94a3b8" }}>
              <strong>Evidence Files Attached: </strong>
              {rows(item.files).length
                ? rows(item.files).map((f) => (
                    <span key={text(f.id)} style={{
                      display: "inline-block",
                      background: "rgba(30, 41, 59, 0.7)",
                      border: "1px solid #334155",
                      padding: "2px 8px",
                      borderRadius: "4px",
                      marginRight: "6px",
                      color: "#38bdf8",
                      fontSize: "0.75rem"
                    }}>
                      📁 {text(f.original_filename)} ({Math.round(Number(f.size_bytes ?? 0) / 1024)} KB)
                    </span>
                  ))
                : "None"}
            </div>
          </article>
        );
      })}
    </div>
  );
}
function RoundTwoReview({ value }: { value: unknown }) { const contract=record(value); return Object.keys(contract).length?<article><h3>Finalized loan contract</h3><p>Finalized {date(contract.finalized_at)} · Treasury {text(contract.treasury_amount)} · Allocated {text(contract.total_allocated)} · Remaining {text(contract.remaining_treasury)}</p><div className="admin-table-wrap"><table><thead><tr><th>Borrower</th><th>Decision</th><th>Amount</th></tr></thead><tbody>{rows(contract.lines).map(line=><tr key={text(line.id)}><td>{text(line.borrower_name)}</td><td>{text(line.decision)}</td><td>{text(line.approved_amount)}</td></tr>)}</tbody></table></div></article>:<p className="admin-empty">No finalized Round 2 contract exists for this team.</p>; }
function RoundThreeReview({ value }: { value: unknown }) { const session=record(value); return Object.keys(session).length?<article><h3>Living Vault session</h3><p>Status {text(session.turn_status)} · Chapter {text(session.current_chapter_key)} · Turn {text(session.current_turn)} · Finalized {date(session.finalized_at)}</p><dl className="admin-summary-grid"><div><dt>Cash</dt><dd>{text(session.unrestricted_cash)}</dd></div><div><dt>Round 2 reserve</dt><dd>{text(session.unallocated_round2_reserve)}</dd></div><div><dt>Loan exposure</dt><dd>{text(session.loan_exposure)}</dd></div><div><dt>Recovered</dt><dd>{text(session.principal_recovered)}</dd></div><div><dt>Losses</dt><dd>{text(session.realized_losses)}</dd></div><div><dt>Financing cost</dt><dd>{text(session.financing_costs)}</dd></div></dl><h4>Chapter results</h4>{rows(session.chapters).map(chapter=><div key={text(chapter.id)} className="review-entry"><strong>{text(chapter.chapter_key)}</strong><span>Turn {text(chapter.turn_closed)} · {date(chapter.completed_at)}</span><pre>{JSON.stringify(chapter.objective_results,null,2)}</pre></div>)}<h4>Committed action receipts ({rows(session.history).length})</h4>{rows(session.history).map(receipt=><div key={text(receipt.id)} className="review-entry"><strong>Revision {text(receipt.expected_revision)} → {text(receipt.resulting_revision)}</strong><span>{date(receipt.committed_at)}</span><pre>{JSON.stringify(receipt.action_plan,null,2)}</pre></div>)}</article>:<p className="admin-empty">No Round 3 session exists for this team.</p>; }

export function SubmissionConsole() {
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [selected, setSelected] = useState("");
  const [round, setRound] = useState(1);
  const [review, setReview] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // Live Auto-Refresh teams every 6 seconds
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const fetchTeams = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (inFlight) return;
      inFlight = true;
      adminApi.teams()
        .then((data) => {
          if (active) {
            setTeams(data);
            setLastUpdated(new Date().toLocaleTimeString());
            // Auto-select best team if none selected
            setSelected((curr) => {
              if (curr && data.some((t) => t.id === curr)) return curr;
              const activeTeam = data.find((t) => t.round_1_status === "submitted" || t.round_1_status === "in_progress");
              return activeTeam?.id || data[0]?.id || "";
            });
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          inFlight = false;
        });
    };

    fetchTeams();
    const interval = setInterval(fetchTeams, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // When a team is selected, inspect and auto-refresh their review every 15 seconds
  useEffect(() => {
    if (!selected) return;
    let active = true;
    let inFlight = false;
    const fetchReview = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (inFlight) return;
      inFlight = true;
      adminApi.review(selected)
        .then((data) => {
          if (active) setReview(data);
        })
        .catch((e) => {
          if (active) setError(e instanceof Error ? e.message : "Review failed.");
        })
        .finally(() => {
          inFlight = false;
        });
    };

    fetchReview();
    const interval = setInterval(fetchReview, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selected]);

  async function inspect(id: string) {
    setSelected(id);
    setBusy(true);
    setError("");
    try {
      setReview(await adminApi.review(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header
        eyebrow="Immutable evidence review"
        title="Team submissions"
        copy="Select a team and round to inspect authoritative persisted records. Auto-refreshes in real time."
      />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", fontSize: "0.75rem", color: "#94a3b8" }}>
        <span>⚡ <strong>Real-time Live Sync:</strong> Polling every 6s</span>
        {lastUpdated ? <span>Last updated: {lastUpdated}</span> : null}
      </div>
      <ErrorNotice value={error} />
      <section className="submission-review">
        <aside>
          {teams.map((team) => (
            <button
              key={team.id}
              className={selected === team.id ? "active" : ""}
              onClick={() => void inspect(team.id)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{team.name}</strong>
                {team.round_1_score !== null && team.round_1_score !== undefined ? (
                  <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "#fcd34d", background: "rgba(245, 158, 11, 0.2)", padding: "1px 6px", borderRadius: "4px" }}>
                    {Number(team.round_1_score).toFixed(0)}/100
                  </span>
                ) : null}
              </div>
              <small>
                R1: <span style={{ color: team.round_1_status === "submitted" ? "#34d399" : team.round_1_status === "in_progress" ? "#f59e0b" : "#94a3b8", fontWeight: 700 }}>{team.round_1_status.toUpperCase()}</span>
                {team.round_1_score !== null && team.round_1_score !== undefined ? ` (${Number(team.round_1_score).toFixed(2)} pts)` : ""} · R2: {team.round_2_status} · R3: {team.round_3_status}
              </small>
            </button>
          ))}
        </aside>
        <article>
          {busy ? (
            <p>Loading authoritative review…</p>
          ) : review ? (
            <>
              <h2>{text(record(review.team).name, "Team review")}</h2>
              <div className="review-tabs">
                {[1, 2, 3].map((value) => (
                  <button
                    key={value}
                    className={round === value ? "active" : ""}
                    onClick={() => setRound(value)}
                  >
                    Round {value}
                  </button>
                ))}
              </div>
              {round === 1 ? (
                <RoundOneReview value={review.round_1} />
              ) : round === 2 ? (
                <RoundTwoReview value={review.round_2} />
              ) : (
                <RoundThreeReview value={review.round_3} />
              )}
            </>
          ) : (
            <p>Select a team. Review is read-only and reflects live evaluated submissions in real time.</p>
          )}
        </article>
      </section>
    </>
  );
}

export function JudgingConsole() {
  const [teams,setTeams]=useState<AdminTeam[]>([]);const [rounds,setRounds]=useState<RoundControl[]>([]);const [team,setTeam]=useState("");const [round,setRound]=useState("");const [context,setContext]=useState<Record<string,unknown>|null>(null);const [error,setError]=useState("");const [notice,setNotice]=useState("");
  useEffect(()=>{Promise.all([adminApi.teams(),adminApi.controls()]).then(([t,r])=>{setTeams(t);setRounds(r);}).catch(e=>setError(e.message));},[]);
  async function load(){if(!team||!round)return;setError("");try{setContext(await adminApi.judging(team,round));}catch(e){setError(e instanceof Error?e.message:"Judging data could not be loaded.");}}
  const rubric=record(context?.rubric);const assignments=rows(context?.assignments);const assignment=assignments[0]??{};const categories=rows(rubric.categories);const evaluation=assignment;
  async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!assignment.id)return;const form=new FormData(event.currentTarget);const scores=Object.fromEntries(categories.map(category=>[text(category.key??category.id),String(form.get(`score:${text(category.key??category.id)}`)??"")]));try{const updated=await adminApi.saveEvaluation(text(assignment.id),{scores,comments:String(form.get("comments")??""),expected_revision:evaluation.revision?Number(evaluation.revision):null,submit:Boolean(form.get("submit"))});setNotice("Judging decision saved.");setContext(current=>current?{...current,assignments:[{...assignment,...updated}]}:current);}catch(e){setError(e instanceof Error?e.message:"Evaluation could not be saved.");}}
  return <><Header eyebrow="Authorized scoring" title="Judging" copy="Judging records scores without changing original submissions, contracts or action receipts."/><ErrorNotice value={error}/>{notice?<p className="admin-success">{notice}</p>:null}<section className="admin-panel"><div className="admin-toolbar"><label>Team<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">Select team</option>{teams.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Round<select value={round} onChange={e=>setRound(e.target.value)}><option value="">Select round</option>{rounds.map(item=><option key={item.round_id} value={item.round_id}>Round {item.sequence}</option>)}</select></label><button onClick={()=>void load()} disabled={!team||!round}>Load review</button></div>{context&&!rubric.id?<p className="admin-empty">No published rubric exists for this round. Scores cannot be invented; publish an approved rubric through the governed database workflow.</p>:null}{rubric.id&&!assignment.id?<p className="admin-empty">No judge assignment exists for this team and rubric.</p>:null}{assignment.id?<form className="judging-form" onSubmit={save}><h2>{text(rubric.title)}</h2>{categories.map(category=>{const key=text(category.key??category.id);return <label key={key}>{text(category.label??category.title,key)} <span>Maximum {text(category.max_score)}</span><input name={`score:${key}`} type="number" min="0" max={text(category.max_score)} step="0.01" defaultValue={text(record(evaluation.scores)[key],"0")} required/></label>;})}<label>Comments<textarea name="comments" rows={6} defaultValue={text(evaluation.comments,"")}/></label><label><input type="checkbox" name="submit"/> Submit evaluation (otherwise save draft)</label><button className="button button-gold">Save judging decision</button></form>:null}</section></>;
}

export function ResultsConsole() {
  const [data, setData] = useState<{ rows: Record<string, unknown>[]; latest_publication: Record<string, unknown> | null } | null>(null);
  const [error, setError] = useState("");
  const [lastRefreshed, setLastRefreshed] = useState<string>("");

  // Live Auto-Refresh Results every 20 seconds with visibility & inFlight guards
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const fetchResults = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (inFlight) return;
      inFlight = true;
      adminApi.results()
        .then((val) => {
          if (active) {
            setData(val);
            setLastRefreshed(new Date().toLocaleTimeString());
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          inFlight = false;
        });
    };

    fetchResults();
    const interval = setInterval(fetchResults, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, { team: string; values: Record<number, Record<string, unknown>> }>();
    for (const item of data?.rows ?? []) {
      const id = text(item.team_id);
      const current = map.get(id) ?? { team: text(item.team_name), values: {} };
      current.values[Number(item.sequence)] = item;
      map.set(id, current);
    }
    return [...map.values()];
  }, [data]);

  return (
    <>
      <Header
        eyebrow="Persisted score ledger"
        title="Results"
        copy="Stored automated and manual scores updated dynamically as submissions are evaluated."
      />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", fontSize: "0.75rem", color: "#94a3b8" }}>
        <span>⚡ <strong>Real-time Live Sync:</strong> Updating every 6s</span>
        {lastRefreshed ? <span>Last updated: {lastRefreshed}</span> : null}
      </div>
      <ErrorNotice value={error} />
      <section className="admin-panel">
        <p>Publication: {text(data?.latest_publication?.status, "No result snapshot published")}</p>
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Team</th>
                <th>Round 1 (Automated + Manual)</th>
                <th>Round 2</th>
                <th>Round 3</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((item) => (
                <tr key={item.team}>
                  <td><strong>{item.team}</strong></td>
                  {[1, 2, 3].map((sequence) => {
                    const row = item.values[sequence];
                    const autoScore = row?.automated_score;
                    const manualScore = row?.manual_score;
                    const totalScore = row?.total_score;

                    return (
                      <td key={sequence}>
                        {totalScore === null || totalScore === undefined ? (
                          <span style={{ color: "#94a3b8" }}>Not scored</span>
                        ) : (
                          <div>
                            <strong style={{ fontSize: "1rem", color: "#fcd34d" }}>
                              {Number(totalScore).toFixed(2)}
                            </strong>
                            {autoScore !== null && autoScore !== undefined ? (
                              <div style={{ fontSize: "0.72rem", color: "#94a3b8", marginTop: "2px" }}>
                                Auto: {Number(autoScore).toFixed(1)} {manualScore !== null && manualScore !== undefined && Number(manualScore) > 0 ? `| Judge: +${Number(manualScore).toFixed(1)}` : ""}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function SettingsConsole(){const[data,setData]=useState<Record<string,unknown>|null>(null);const[error,setError]=useState("");useEffect(()=>{adminApi.settings().then(setData).catch(e=>setError(e.message));},[]);return <><Header eyebrow="Safe configuration summary" title="Settings" copy="Read-only operational settings supported by the current backend; secrets and database editing are intentionally excluded."/><ErrorNotice value={error}/><section className="admin-panel"><dl className="admin-summary-grid"><div><dt>Competition</dt><dd>{text(data?.competition_name)}</dd></div><div><dt>Authentication</dt><dd>{text(data?.authentication_model).replaceAll("_"," ")}</dd></div><div><dt>Schedule</dt><dd>{text(data?.schedule_status)}</dd></div><div><dt>Allocated time</dt><dd>{text(data?.schedule_total_minutes)} minutes</dd></div><div><dt>Your role</dt><dd>{text(data?.administrator_role).replaceAll("_"," ")}</dd></div></dl><p className="admin-note">Round availability and timing remain in their dedicated control pages. No service keys, passwords or generic database controls are exposed.</p></section></>}
