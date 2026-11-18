"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Clipboard, Clock3, Download, Eraser, Eye, EyeOff, KeyRound, Lock, Maximize2, Minimize2, Pause, Play, Plus, Printer, RefreshCw, Search, ShieldAlert, Square, Trash2, Unlock, UserRoundCheck, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  adminApi, type AdminTeam, type CompetitionTimerState, type CredentialIssue,
  type LeaderboardEntry, type RoundControl,
} from "@/lib/api/admin";

const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const rows = (value: unknown) => Array.isArray(value) ? value.map(record) : [];
const text = (value: unknown, fallback = "—") => value === null || value === undefined || value === "" ? fallback : String(value);
const date = (value: unknown) => value ? new Date(String(value)).toLocaleString() : "—";

function Header({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return <header className="admin-page-header"><div><p>{eyebrow}</p><h1>{title}</h1><span>{copy}</span></div><time>{new Date().toLocaleDateString()}</time></header>;
}
function ErrorNotice({ value }: { value: string }) { return value ? <p className="admin-error" role="alert"><ShieldAlert />{value}</p> : null; }

function formatClockDigits(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatScoreCell(score: number | null | undefined): string {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return "--";
  }
  const num = Number(score);
  return Number.isInteger(num) ? `${num}` : num.toFixed(2);
}

export function AdminOverview() {
  const [data, setData] = useState<Record<string, unknown> | null>(null); const [error, setError] = useState("");
  useEffect(() => { adminApi.dashboard().then(setData).catch(e => setError(e.message)); }, []);
  const completion = record(data?.round_completion);
  const compTimer = record(data?.competition_timer);
  const metrics: [string, unknown][] = [["Registered teams",data?.total_teams],["Active teams",data?.active_teams],["Inactive teams",data?.inactive_teams],["Participants",data?.total_participants],["Round 1 complete",completion["1"]],["Round 2 complete",completion["2"]],["Round 3 complete",completion["3"]]];
  return <><Header eyebrow="Operational command" title="Competition overview" copy="Unified 2-hour competition clock, instant round switching, and live Sovereign Scoreboard."/><ErrorNotice value={error}/>
    <section className="admin-kpis">{metrics.map(([label,value])=><article key={label}><span>{label}</span><strong>{data ? text(value,"0") : "—"}</strong></article>)}</section>
    <section className="admin-panel" style={{ marginBottom: "22px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <p style={{ color: "#d4af37", fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", margin: 0 }}>Unified 2-Hour Competition Window</p>
          <h2 style={{ margin: "4px 0 0" }}>
            Master Clock Status: {text(compTimer.state, "locked").toUpperCase()}
          </h2>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <strong style={{ fontSize: "1.45rem", fontFamily: "ui-monospace, monospace", color: "#fbe094" }}>
            {compTimer.remaining_seconds !== undefined ? formatClockDigits(Number(compTimer.remaining_seconds)) : "02:00:00"}
          </strong>
          <span className={`state state-${text(compTimer.state, "locked")}`}>{text(compTimer.state, "locked").toUpperCase()}</span>
        </div>
      </div>
    </section>
    <SovereignScoreboardSection embedded />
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
  const [showDetailPassword, setShowDetailPassword] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [revealedTeamIds, setRevealedTeamIds] = useState<Record<string, boolean>>({});
  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [copiedTeamId, setCopiedTeamId] = useState("");
  const [resetTarget, setResetTarget] = useState<AdminTeam | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetShowPassword, setResetShowPassword] = useState(true);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const resetPanelRef = useRef<HTMLElement | null>(null);
  const [newTeamName, setNewTeamName] = useState("");
  const [newLoginId, setNewLoginId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isManualLoginId, setIsManualLoginId] = useState(false);
  const [isManualPassword, setIsManualPassword] = useState(false);

  function handleTeamNameChange(val: string) {
    setNewTeamName(val);
    const slug = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
    if (!isManualLoginId) {
      setNewLoginId(slug);
    }
    if (!isManualPassword) {
      setNewPassword(slug ? `${slug}@2026` : "");
    }
  }

  function handleLoginIdChange(val: string) {
    const cleaned = val.toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
    setNewLoginId(cleaned);
    setIsManualLoginId(true);
    if (!isManualPassword) {
      setNewPassword(cleaned ? `${cleaned}@2026` : "");
    }
  }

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
  async function create(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setError("");
    const f=new FormData(event.currentTarget);
    const name = newTeamName.trim();
    const login_id = (newLoginId || name.toLowerCase().replace(/[^a-z0-9_-]+/g, "_")).replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
    const password = newPassword.trim() || `${login_id}@2026`;
    try {
      const created=await adminApi.createTeam({
        name,
        login_id,
        password,
        members:[{display_name:String(f.get("captain")),designation:"captain",contact_email:String(f.get("contact_email")||"")||undefined}]
      });
      setIssue(created);
      setNewTeamName("");
      setNewLoginId("");
      setNewPassword("");
      setIsManualLoginId(false);
      setIsManualPassword(false);
      event.currentTarget.reset();
      await load();
    } catch(e){
      setError(e instanceof Error?e.message:"Could not create team.");
    }
  }
  function reset(team: AdminTeam) {
    setError("");
    setResetTarget(team);
    setResetPasswordInput(team.login_id ? `${team.login_id}@2026` : "");
    setResetShowPassword(true);
    setTimeout(() => resetPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  async function submitResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget) return;
    const nextPassword = resetPasswordInput.trim();
    if (nextPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }
    setError("");
    setBusy(resetTarget.id);
    try {
      const rotated = await adminApi.resetCredentials(resetTarget.id, nextPassword);
      setIssue(rotated);
      setNotice(`Updated password for ${resetTarget.name}.`);
      setRevealedTeamIds(prev => ({ ...prev, [resetTarget.id]: true }));
      setDetail(prev => prev && prev.id === resetTarget.id ? { ...prev, team_password: rotated.temporary_password, rotated_at: new Date().toISOString() } : prev);
      setResetTarget(null);
      setResetPasswordInput("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reset failed.");
    } finally {
      setBusy("");
    }
  }
  async function inspect(team:AdminTeam){
    setBusy(team.id);
    setShowDetailPassword(false);
    setCopiedPassword(false);
    try{
      const loaded = await adminApi.team(team.id);
      setDetail(loaded);
      setTimeout(() => detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    }catch(e){
      setError(e instanceof Error?e.message:"Team details could not be loaded.");
    }finally{
      setBusy("");
    }
  }
  async function toggle(team:AdminTeam){const next=team.status==="active"?"suspended":"active";if(!confirm(`${next==="suspended"?"Suspend":"Reactivate"} ${team.name}? This changes participant access but preserves all evidence.`))return;setBusy(team.id);try{await adminApi.setTeamStatus(team.id,next,`Administrator ${next} team access`);setNotice(`${team.name} is now ${next}.`);await load();}catch(e){setError(e instanceof Error?e.message:"Team status could not be changed.");}finally{setBusy("");}}

  async function removeTeam(team: AdminTeam) {
    if (
      !confirm(
        `⚠️ PERMANENTLY DELETE team "${team.name}"?\n\nThis will completely delete the team account, credentials, and flush ALL their submissions, draft files, evaluation scores, and round contracts.\n\nThis action cannot be undone.`
      )
    )
      return;
    setBusy(team.id);
    setError("");
    try {
      const res = await adminApi.deleteTeam(team.id);
      setNotice(res.message || `Team "${team.name}" and all associated submissions have been deleted.`);
      if (detail && (detail.id === team.id || detail.name === team.name)) setDetail(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Team deletion failed.");
    } finally {
      setBusy("");
    }
  }

  async function flushTeam(team: AdminTeam) {
    if (
      !confirm(
        `Flush all submissions and scores for team "${team.name}"?\n\nThe team account itself will stay active, but all their submitted answers, code, and points will be reset back to Not Started.`
      )
    )
      return;
    setBusy(team.id);
    setError("");
    try {
      const res = await adminApi.flushTeamSubmissions(team.id);
      setNotice(res.message || `Submissions and data flushed for "${team.name}".`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Flush failed.");
    } finally {
      setBusy("");
    }
  }

  async function flushAll() {
    if (
      !confirm(
        `🚨 DANGER: PERMANENTLY DELETE ALL TEAMS?\n\nThis will delete every team, their login accounts, all submissions, drafts, contracts, and scores across all 3 rounds.\n\nAre you sure you want to proceed?`
      )
    )
      return;
    const confirmText = prompt("Type DELETE to confirm permanent purge of all teams:");
    if (confirmText !== "DELETE") {
      alert("Purge cancelled.");
      return;
    }
    setBusy("all");
    setError("");
    try {
      const res = await adminApi.flushAllTeams();
      setNotice(res.message || "All teams and submissions have been purged.");
      setDetail(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Flush all failed.");
    } finally {
      setBusy("");
    }
  }

  return <><Header eyebrow="Team operations" title="Registered teams" copy="Manage registered teams, reset credentials, flush submissions, or permanently delete teams."/><ErrorNotice value={error}/>{notice?<p className="admin-success" role="status">{notice}</p>:null}{issue?<CredentialSlip issue={issue} close={()=>setIssue(null)}/>:null}
    <form className="admin-create-form" onSubmit={create}>
      <h2><Plus/>Register a team</h2>
      <label>
        Team name
        <input
          name="name"
          required
          maxLength={100}
          value={newTeamName}
          onChange={(e) => handleTeamNameChange(e.target.value)}
          placeholder="e.g. Code Warriors"
        />
      </label>
      <label>
        Login ID (no spaces)
        <input
          name="login_id"
          required
          value={newLoginId}
          onChange={(e) => handleLoginIdChange(e.target.value)}
          placeholder="e.g. code_warriors"
        />
      </label>
      <label>
        Password (defaults to Login ID@2026)
        <input
          name="password"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            setIsManualPassword(true);
          }}
          placeholder="e.g. code_warriors@2026"
        />
      </label>
      <label>Captain name<input name="captain" required placeholder="Captain Name"/></label>
      <label>Contact email (optional)<input name="contact_email" type="email" placeholder="captain@example.com"/></label>
      <button className="button button-gold">Create & issue credentials</button>
    </form>
    {resetTarget ? (
      <section className="admin-panel" ref={resetPanelRef}>
        <div className="admin-toolbar">
          <h2>Set new password for {resetTarget.name}</h2>
          <button type="button" onClick={() => { setResetTarget(null); setResetPasswordInput(""); }}>Cancel</button>
        </div>
        <form onSubmit={submitResetPassword} style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "end" }}>
          <label style={{ flex: "1 1 320px" }}>
            New password (min 6 characters · Login ID: {resetTarget.login_id ?? "—"})
            <div className="detail-password-row" style={{ width: "100%" }}>
              <input
                name="new_password"
                type={resetShowPassword ? "text" : "password"}
                required
                minLength={6}
                maxLength={128}
                value={resetPasswordInput}
                onChange={(e) => setResetPasswordInput(e.target.value)}
                placeholder="Enter new password"
                style={{ flex: "1 1 220px" }}
              />
              <button
                type="button"
                onClick={() => setResetShowPassword(prev => !prev)}
                aria-label={resetShowPassword ? "Hide password" : "Show password"}
              >
                {resetShowPassword ? <EyeOff size={13}/> : <Eye size={13}/>}
                {resetShowPassword ? "Hide" : "Show"}
              </button>
              {resetTarget.login_id ? (
                <button
                  type="button"
                  onClick={() => setResetPasswordInput(`${resetTarget.login_id}@2026`)}
                >
                  Use {resetTarget.login_id}@2026
                </button>
              ) : null}
            </div>
          </label>
          <button className="button button-gold" disabled={busy === resetTarget.id}>
            <KeyRound size={14}/>{busy === resetTarget.id ? "Saving..." : "Save new password"}
          </button>
        </form>
      </section>
    ) : null}
    {detail?(
      <section className="admin-panel" ref={detailPanelRef}>
        <div className="admin-toolbar">
          <h2>{text(detail.name)} details</h2>
          <div style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={() => {
                const teamObj = teams.find(t => t.id === detail.id) || { id: String(detail.id), name: String(detail.name) } as AdminTeam;
                void flushTeam(teamObj);
              }}
              style={{ color: "#f59e0b", borderColor: "rgba(245, 158, 11, 0.4)" }}
            >
              <Eraser size={13}/>Flush Submissions
            </button>
            <button
              type="button"
              onClick={() => {
                const teamObj = teams.find(t => t.id === detail.id) || { id: String(detail.id), name: String(detail.name) } as AdminTeam;
                void removeTeam(teamObj);
              }}
              style={{ color: "#ef4444", borderColor: "rgba(239, 68, 68, 0.4)" }}
            >
              <Trash2 size={13}/>Delete Team
            </button>
            <button onClick={()=>{setDetail(null);setShowDetailPassword(false);}}>Close</button>
          </div>
        </div>
        <dl className="admin-summary-grid">
          <div><dt>Status</dt><dd>{text(detail.status)}</dd></div>
          <div><dt>Login ID</dt><dd>{text(detail.login_id,"Legacy account")}</dd></div>
          <div>
            <dt>Password</dt>
            <dd>
              {detail.team_password ? (
                <div className="detail-password-row">
                  <code className="secret-value">
                    {showDetailPassword ? text(detail.team_password) : "••••••••••••"}
                  </code>
                  <button
                    type="button"
                    onClick={() => setShowDetailPassword(prev => !prev)}
                    aria-label={showDetailPassword ? "Hide password" : "Show password"}
                  >
                    {showDetailPassword ? <EyeOff size={13}/> : <Eye size={13}/>}
                    {showDetailPassword ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(text(detail.team_password, ""));
                      setCopiedPassword(true);
                      setTimeout(() => setCopiedPassword(false), 1800);
                    }}
                  >
                    <Clipboard size={13}/>
                    {copiedPassword ? "Copied" : "Copy"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const teamObj = teams.find(t => t.id === detail.id) || {
                        id: String(detail.id),
                        name: String(detail.name),
                        login_id: detail.login_id ? String(detail.login_id) : null,
                      } as AdminTeam;
                      reset(teamObj);
                    }}
                  >
                    <KeyRound size={13}/>Change
                  </button>
                </div>
              ) : (
                <div className="detail-password-row">
                  <span style={{ color: "#9c9487" }}>Not recorded</span>
                  <button
                    type="button"
                    onClick={() => {
                      const teamObj = teams.find(t => t.id === detail.id) || {
                        id: String(detail.id),
                        name: String(detail.name),
                        login_id: detail.login_id ? String(detail.login_id) : null,
                      } as AdminTeam;
                      reset(teamObj);
                    }}
                  >
                    <KeyRound size={13}/>Set Password
                  </button>
                </div>
              )}
            </dd>
          </div>
          <div><dt>Issued</dt><dd>{date(detail.issued_at)}</dd></div>
          <div><dt>Rotated</dt><dd>{date(detail.rotated_at)}</dd></div>
        </dl>
        <h3>Roster</h3>
        <div className="admin-table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Contact</th></tr></thead>
            <tbody>{rows(detail.members).map(member=><tr key={text(member.id)}><td>{text(member.display_name)}</td><td>{text(member.designation)}</td><td>{text(member.contact_email)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    ):null}
    <section className="admin-panel">
      <form className="admin-toolbar" onSubmit={e=>{e.preventDefault();setQuery(search.trim());}}>
        <label><Search/>Search teams<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Filter by name or login ID..."/></label>
        <button><Search/>Search</button>
        <button type="button" onClick={()=>void load()}><RefreshCw/>Refresh</button>
        <button
          type="button"
          onClick={() => setShowAllPasswords(prev => !prev)}
          title={showAllPasswords ? "Mask all team passwords" : "Reveal all stored team passwords"}
        >
          {showAllPasswords ? <EyeOff size={14}/> : <Eye size={14}/>}
          {showAllPasswords ? "Hide All Passwords" : "Show All Passwords"}
        </button>
        {teams.length > 0 ? (
          <button
            type="button"
            onClick={()=>void flushAll()}
            disabled={busy === "all"}
            style={{
              marginLeft: "auto",
              background: "rgba(185, 28, 28, 0.2)",
              borderColor: "#ef4444",
              color: "#fca5a5",
              cursor: "pointer",
            }}
            title="Permanently delete all teams and flush all submissions"
          >
            <Trash2 size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }}/>
            Purge All Teams
          </button>
        ) : null}
      </form>
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Team</th>
              <th>Status</th>
              <th>Login ID</th>
              <th>Password</th>
              <th>Captain</th>
              <th>Members</th>
              <th>R1</th>
              <th>R2</th>
              <th>R3</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {teams.map(team=>{
              const isRevealed = showAllPasswords || Boolean(revealedTeamIds[team.id]);
              return (
              <tr key={team.id}>
                <td><strong>{team.name}</strong><small>Registered {date(team.created_at)}</small></td>
                <td>{team.status}</td>
                <td><strong>{team.login_id??"Legacy account"}</strong><small>{team.login_status}</small></td>
                <td>
                  {team.team_password ? (
                    <div className="table-password-inline" style={{ marginTop: 0 }}>
                      <code>{isRevealed ? team.team_password : "••••••••"}</code>
                      <button
                        type="button"
                        onClick={() => setRevealedTeamIds(prev => ({ ...prev, [team.id]: !isRevealed }))}
                        title={isRevealed ? "Hide password" : "Show password"}
                      >
                        {isRevealed ? <EyeOff size={11}/> : <Eye size={11}/>}
                        {isRevealed ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(team.team_password || "");
                          setCopiedTeamId(team.id);
                          setTimeout(() => setCopiedTeamId(""), 1600);
                        }}
                        title="Copy password"
                      >
                        <Clipboard size={11}/>
                        {copiedTeamId === team.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => reset(team)}
                      disabled={!team.login_id || busy === team.id}
                      style={{ minHeight: 26, padding: "3px 8px", fontSize: 11 }}
                      title="Set a new password so it can be viewed and copied"
                    >
                      <KeyRound size={11}/>Set password
                    </button>
                  )}
                </td>
                <td>{team.captain??"—"}<small>{team.captain_email}</small></td>
                <td>{team.member_count}</td>
                <td>{team.round_1_status}</td>
                <td>{team.round_2_status}</td>
                <td>{team.round_3_status}</td>
                <td>
                  <div className="table-actions">
                    <button onClick={()=>void inspect(team)} disabled={busy===team.id} title="View team details and members">
                      <UserRoundCheck size={12}/>Details
                    </button>
                    <button onClick={()=>reset(team)} disabled={!team.login_id||busy===team.id} title="Set a new password for this team">
                      <KeyRound size={12}/>Reset
                    </button>
                    <button onClick={()=>void toggle(team)} disabled={busy===team.id} title="Suspend or reactivate team access">
                      {team.status==="active"?"Suspend":"Reactivate"}
                    </button>
                    <button
                      onClick={()=>void flushTeam(team)}
                      disabled={busy===team.id}
                      title="Flush submissions and reset answers to Not Started"
                      style={{ color: "#f59e0b", borderColor: "rgba(245, 158, 11, 0.4)" }}
                    >
                      <Eraser size={12}/>Flush
                    </button>
                    <button
                      onClick={()=>void removeTeam(team)}
                      disabled={busy===team.id}
                      title="Permanently delete team and all its data"
                      style={{ color: "#ef4444", borderColor: "rgba(239, 68, 68, 0.4)" }}
                    >
                      <Trash2 size={12}/>Delete
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {!teams.length&&!error?<p className="admin-empty">No teams match this search.</p>:null}
      </div>
    </section>
  </>;
}

export function RoundControlConsole({ timerOnly=false }: { timerOnly?: boolean }) {
  void timerOnly;
  const [timer, setTimer] = useState<CompetitionTimerState | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState<number>(7200);
  const [customExtMinutes, setCustomExtMinutes] = useState<string>("10");
  const [reason, setReason] = useState("Authorized competition timer operation");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const current = await adminApi.competitionTimer();
      setTimer(current);
      setDisplaySeconds(current.remaining_seconds);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load competition timer.");
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 8_000);
    const onSync = (ev: Event) => {
      const custom = ev as CustomEvent<CompetitionTimerState>;
      if (custom.detail) {
        setTimer(custom.detail);
        setDisplaySeconds(custom.detail.remaining_seconds);
      }
    };
    window.addEventListener("finquest:timer-updated", onSync);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("finquest:timer-updated", onSync);
    };
  }, [load]);

  useEffect(() => {
    if (!timer || timer.state !== "open" || !timer.effective_deadline) return;
    const offset = new Date(timer.server_time).getTime() - Date.now();
    const deadlineMs = new Date(timer.effective_deadline).getTime();
    const tick = () => {
      setDisplaySeconds(Math.max(0, Math.floor((deadlineMs - (Date.now() + offset)) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  async function executeTimerAction(
    action: "start" | "pause" | "resume" | "lock" | "unlock" | "close" | "extend" | "reset",
    extensionMinutes?: number,
  ) {
    if (action === "close" && !confirm("Close the 2-hour competition timer? All submissions remain preserved.")) {
      return;
    }
    if (
      action === "reset" &&
      !confirm(
        "Reset the competition clock to NOT STARTED?\n\nEvery team goes back to the waiting page until you press Start. The full 2 hours become available again. Submissions and saved work are kept.",
      )
    ) {
      return;
    }
    setError("");
    setNotice("");
    setPending(action + (extensionMinutes ? `:${extensionMinutes}` : ""));
    try {
      const updated = await adminApi.controlCompetitionTimer({
        action,
        expected_revision: timer?.revision,
        reason: reason.trim().length >= 3 ? reason.trim() : "Authorized competition timer operation",
        extension_minutes: extensionMinutes,
      });
      setTimer(updated);
      setDisplaySeconds(updated.remaining_seconds);
      window.dispatchEvent(new CustomEvent("finquest:timer-updated", { detail: updated }));
      setNotice(
        action === "extend"
          ? `Global 2-hour competition timer extended by +${extensionMinutes} minutes.`
          : action === "reset"
          ? "Clock reset to not started. Teams now see the waiting page until you press Start."
          : action === "start"
          ? "2-hour competition timer started across the venue."
          : `Competition timer is now ${updated.state.toUpperCase()}.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Timer command failed.");
    } finally {
      setPending("");
    }
  }

  return (
    <>
      <Header
        eyebrow="Master server-authoritative timing"
        title="2-Hour Competition Timer"
        copy="One single 120-minute competition clock for the entire competition with start, end, lock, unlock, pause, resume, and time extensions."
      />
      <ErrorNotice value={error} />
      {notice ? <p className="admin-success" role="status">{notice}</p> : null}

      <section className="admin-panel unified-timer-hero">
        <div className="unified-timer-top">
          <div>
            <span className="unified-timer-eyebrow"><Clock3 size={14} /> MASTER 2-HOUR COMPETITION CLOCK</span>
            <div className="unified-timer-digits" data-testid="master-timer-digits">
              {formatClockDigits(displaySeconds)}
            </div>
            <p className="unified-timer-meta">
              Base Allocation: <strong>120 min</strong> · Extensions Added:{" "}
              <strong>+{Math.round((timer?.extension_seconds ?? 0) / 60)} min</strong> · Effective Deadline:{" "}
              <strong>{date(timer?.effective_deadline)}</strong>
            </p>
          </div>
          <div className="unified-timer-status-box">
            <span className={`state state-${timer?.state ?? "locked"}`}>{(timer?.state ?? "locked").toUpperCase()}</span>
          </div>
        </div>

        <div className="unified-timer-controls">
          {timer?.state !== "open" ? (
            <button
              type="button"
              className="button button-gold"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction(timer?.state === "paused" ? "resume" : "start")}
            >
              <Play size={15} />
              {timer?.state === "paused"
                ? "Resume 2-Hour Timer"
                : timer?.started_at && timer.state !== "closed"
                ? "Reopen 2-Hour Timer"
                : "Start 2-Hour Timer"}
            </button>
          ) : (
            <button
              type="button"
              className="button button-outline"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction("pause")}
            >
              <Pause size={15} />
              Pause 2-Hour Timer
            </button>
          )}

          {timer?.state === "locked" || timer?.state === "closed" ? (
            <button
              type="button"
              className="button button-outline"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction("unlock")}
            >
              <Unlock size={15} />
              Unlock Timer
            </button>
          ) : (
            <button
              type="button"
              className="button button-outline"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction("lock")}
            >
              <Lock size={15} />
              Lock Timer
            </button>
          )}

          {timer?.state !== "closed" ? (
            <button
              type="button"
              className="button button-ghost"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction("close")}
            >
              <Square size={14} />
              End 2-Hour Window
            </button>
          ) : null}

          {timer?.started_at ? (
            <button
              type="button"
              className="button button-ghost"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction("reset")}
              title="Back to not started: teams wait on the waiting page until you press Start"
            >
              <RotateCcw size={14} />
              Reset Clock
            </button>
          ) : null}
        </div>

        <div className="unified-extension-bar">
          <span>Extend Whole 2-Hour Timer:</span>
          {[5, 10, 15, 30].map((mins) => (
            <button
              key={mins}
              type="button"
              disabled={Boolean(pending)}
              onClick={() => void executeTimerAction("extend", mins)}
            >
              +{mins} min
            </button>
          ))}
          <div className="unified-custom-extend">
            <input
              type="number"
              min={1}
              max={180}
              value={customExtMinutes}
              onChange={(e) => setCustomExtMinutes(e.target.value)}
              aria-label="Custom extension minutes"
            />
            <button
              type="button"
              disabled={Boolean(pending) || !Number.isInteger(Number(customExtMinutes)) || Number(customExtMinutes) <= 0}
              onClick={() => void executeTimerAction("extend", Number(customExtMinutes))}
            >
              Extend Custom
            </button>
          </div>
          <label className="unified-reason-inline">
            Audit Note:
            <input value={reason} minLength={3} onChange={(e) => setReason(e.target.value)} />
          </label>
        </div>
      </section>
    </>
  );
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
                        {Number(record(details.code_forensics).points ?? 0).toFixed(1)} / {Number(record(details.code_forensics).max_points ?? 30).toFixed(1)}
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
                        {Number(record(details.cleaned_evidence).points ?? 0).toFixed(1)} / {Number(record(details.cleaned_evidence).max_points ?? 25).toFixed(1)}
                      </span>
                    </div>
                  ) : null}

                  {/* Time-Based Speed Bonus Component */}
                  {details.time_bonus ? (
                    <div style={{
                      background: "rgba(245, 158, 11, 0.1)",
                      border: "1px solid rgba(245, 158, 11, 0.3)",
                      borderRadius: "6px",
                      padding: "0.55rem 0.85rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}>
                      <div>
                        <strong style={{ fontSize: "0.82rem", color: "#fcd34d" }}>
                          Time-Based Marking
                        </strong>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                          {text(record(details.time_bonus).summary, "0.00 pts")}
                        </div>
                      </div>
                      <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "#fbbf24" }}>
                        {Number(record(details.time_bonus).speed_bonus ?? 0).toFixed(2)} / {Number(record(details.time_bonus).max_bonus ?? 10).toFixed(1)}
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
                    <button
                      key={text(f.id)}
                      type="button"
                      onClick={async () => {
                        try {
                          const data = await adminApi.submissionFileDownloadUrl(text(f.id));
                          const a = document.createElement("a");
                          a.href = data.url;
                          a.download = data.filename || text(f.original_filename, "cleaned_ledger.csv");
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        } catch (e) {
                          alert(e instanceof Error ? e.message : "Failed to download submission file.");
                        }
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        background: "rgba(13, 148, 136, 0.2)",
                        border: "1px solid #14b8a6",
                        padding: "3px 10px",
                        borderRadius: "4px",
                        marginRight: "6px",
                        color: "#2dd4bf",
                        fontSize: "0.78rem",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                      title="Click to download the actual submitted cleaned ledger file"
                    >
                      <span>📥 <strong>{text(f.original_filename)}</strong> ({Math.max(1, Math.round(Number(f.size_bytes ?? 0) / 1024))} KB)</span>
                    </button>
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

function SovereignShieldCrest() {
  return (
    <svg className="sovereign-shield-svg" viewBox="0 0 110 124" aria-hidden="true">
      <defs>
        <radialGradient id="sovShieldFill" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#352a16" />
          <stop offset="58%" stopColor="#1b1409" />
          <stop offset="100%" stopColor="#0e0a05" />
        </radialGradient>
        <linearGradient id="sovGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff0b5" />
          <stop offset="32%" stopColor="#d9b252" />
          <stop offset="72%" stopColor="#946818" />
          <stop offset="100%" stopColor="#ffe18c" />
        </linearGradient>
      </defs>
      <path
        d="M55 6 C73 6 91 12 100 19 C102 36 102 58 97 76 C91 96 75 111 55 120 C35 111 19 96 13 76 C8 58 8 36 10 19 C19 12 37 6 55 6 Z"
        fill="url(#sovShieldFill)"
        stroke="url(#sovGoldRim)"
        strokeWidth="4.5"
      />
      <path
        d="M55 13 C70 13 85 18 93 24 C94 38 94 57 90 73 C85 90 71 103 55 111 C39 103 25 90 20 73 C16 57 16 38 17 24 C25 18 40 13 55 13 Z"
        fill="none"
        stroke="#caa146"
        strokeWidth="1.2"
        strokeOpacity="0.65"
      />
      <path
        d="M31 35 C22 49 24 72 37 86 M79 35 C88 49 86 72 73 86 M27 54 L22 50 M27 65 L22 63 M32 76 L27 76 M83 54 L88 50 M83 65 L88 63 M78 76 L83 76"
        fill="none"
        stroke="url(#sovGoldRim)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <text
        x="55"
        y="76"
        textAnchor="middle"
        fill="url(#sovGoldRim)"
        style={{ fontFamily: '"Cinzel Decorative", "Cinzel", Georgia, serif', fontSize: "48px", fontWeight: 900 }}
      >
        G
      </text>
    </svg>
  );
}

function SovereignCornerFiligree({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  return (
    <svg className={`sovereign-corner sovereign-corner-${pos}`} viewBox="0 0 80 80" aria-hidden="true">
      <defs>
        <linearGradient id={`filigree-${pos}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f6df97" />
          <stop offset="50%" stopColor="#b88832" />
          <stop offset="100%" stopColor="#6f4d14" />
        </linearGradient>
      </defs>
      <path
        d="M6 74 L6 12 C6 8 8 6 12 6 L74 6 M13 62 C13 38 22 18 48 13 M16 42 C24 38 30 30 30 22 C30 16 24 14 20 18 C17 21 19 26 24 25 M42 16 C38 24 30 30 22 30 M11 26 C18 26 24 20 26 11"
        fill="none"
        stroke={`url(#filigree-${pos})`}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="3.5" fill="#f7e2a0" />
    </svg>
  );
}

function SovereignCrestDivider({ position }: { position: "top" | "bottom" }) {
  return (
    <svg className={`sovereign-crest-divider sovereign-crest-${position}`} viewBox="0 0 220 34" aria-hidden="true">
      <path
        d="M6 17 H74 C82 17 88 9 96 9 C102 9 106 14 110 5 C114 14 118 9 124 9 C132 9 138 17 146 17 H214"
        fill="none"
        stroke="#d8b056"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M78 21 C88 28 100 28 110 22 C120 28 132 28 142 21"
        fill="none"
        stroke="#b48532"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="110" cy="15" r="4.5" fill="#f8e3a2" stroke="#6c4b13" strokeWidth="1.4" />
    </svg>
  );
}

function SovereignScoreboardSection({ embedded = false }: { embedded?: boolean }) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [lastRefreshed, setLastRefreshed] = useState("");
  const [loading, setLoading] = useState(true);
  const [sortMode, setSortMode] = useState<"r1" | "r2" | "r3" | "number">("r1");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [updatedIds, setUpdatedIds] = useState<Record<string, boolean>>({});
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);
  const prevScoresRef = useRef<Record<string, string>>({});

  const fetchBoard = useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    adminApi
      .leaderboard()
      .then((res) => {
        const nextEntries = res.leaderboard ?? [];
        const changed: Record<string, boolean> = {};
        const nextMap: Record<string, string> = {};
        for (const row of nextEntries) {
          const sig = `${row.round_1_score ?? ""}|${row.round_2_score ?? ""}|${row.round_3_score ?? ""}`;
          nextMap[row.team_id] = sig;
          if (prevScoresRef.current[row.team_id] !== undefined && prevScoresRef.current[row.team_id] !== sig) {
            changed[row.team_id] = true;
          }
        }
        prevScoresRef.current = nextMap;
        if (Object.keys(changed).length > 0) {
          setUpdatedIds(changed);
          window.setTimeout(() => setUpdatedIds({}), 1800);
        }
        setEntries(nextEntries);
        setLastRefreshed(new Date(res.server_time || Date.now()).toLocaleTimeString());
        setError("");
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Scoreboard could not be loaded.");
      })
      .finally(() => {
        inFlightRef.current = false;
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchBoard();
    const interval = window.setInterval(fetchBoard, 2_000);
    const onVisibleOrFocus = () => fetchBoard();
    window.addEventListener("focus", onVisibleOrFocus);
    document.addEventListener("visibilitychange", onVisibleOrFocus);

    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
      const ch = supabase.channel("sovereign-live-leaderboard");
      for (const table of ["scores", "evaluation_results", "submissions", "loan_contracts", "round3_game_sessions"]) {
        ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
          fetchBoard();
        });
      }
      ch.subscribe();
      channel = ch;
    } catch {
      // Realtime optional fallback; 2s polling remains active
    }

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onVisibleOrFocus);
      document.removeEventListener("visibilitychange", onVisibleOrFocus);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fetchBoard]);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen || (typeof document !== "undefined" && document.fullscreenElement)) {
      exitFullscreen();
      return;
    }
    setIsFullscreen(true);
    const target = stageRef.current;
    if (target && typeof target.requestFullscreen === "function") {
      try {
        await target.requestFullscreen();
      } catch {
        // Fallback CSS .is-fullscreen handles environments without native fullscreen
      }
    }
  }, [exitFullscreen, isFullscreen]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        exitFullscreen();
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exitFullscreen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = entries;
    if (q) {
      list = list.filter(
        (item) =>
          item.team_name.toLowerCase().includes(q) ||
          (item.login_id && item.login_id.toLowerCase().includes(q)),
      );
    }

    const parseNum = (name: string, login?: string | null) => {
      const combined = `${login || ""} ${name}`;
      const match = combined.match(/\d+/);
      return match ? parseInt(match[0], 10) : 999999;
    };

    return [...list].sort((a, b) => {
      const r1A = a.round_1_score != null ? Number(a.round_1_score) : -1;
      const r1B = b.round_1_score != null ? Number(b.round_1_score) : -1;
      const r2A = a.round_2_score != null ? Number(a.round_2_score) : -1;
      const r2B = b.round_2_score != null ? Number(b.round_2_score) : -1;
      const r3A = a.round_3_score != null ? Number(a.round_3_score) : -1;
      const r3B = b.round_3_score != null ? Number(b.round_3_score) : -1;
      const numA = parseNum(a.team_name, a.login_id);
      const numB = parseNum(b.team_name, b.login_id);

      if (sortMode === "number") {
        if (numA !== numB) return numA - numB;
        if (r1B !== r1A) return r1B - r1A;
        return a.team_name.localeCompare(b.team_name);
      }
      if (sortMode === "r2") {
        if (r2B !== r2A) return r2B - r2A;
        if (r1B !== r1A) return r1B - r1A;
        if (r3B !== r3A) return r3B - r3A;
        if (numA !== numB) return numA - numB;
        return a.team_name.localeCompare(b.team_name);
      }
      if (sortMode === "r3") {
        if (r3B !== r3A) return r3B - r3A;
        if (r2B !== r2A) return r2B - r2A;
        if (r1B !== r1A) return r1B - r1A;
        if (numA !== numB) return numA - numB;
        return a.team_name.localeCompare(b.team_name);
      }

      // Default: sortMode === "r1" (Round 1 Score Highest First, tie-broken by R2, R3, Team #)
      if (r1B !== r1A) return r1B - r1A;
      if (r2B !== r2A) return r2B - r2A;
      if (r3B !== r3A) return r3B - r3A;
      if (numA !== numB) return numA - numB;
      return a.team_name.localeCompare(b.team_name);
    });
  }, [entries, search, sortMode]);

  function exportCsv() {
    const header = ["Rank", "Investigator Team", "Login ID", "Round 1 Score", "Round 2 Score", "Round 3 Score"];
    const csvRows = [
      header.join(","),
      ...filtered.map((item, idx) =>
        [
          idx + 1,
          `"${item.team_name.replace(/"/g, '""')}"`,
          item.login_id ?? "",
          item.round_1_score ?? "",
          item.round_2_score ?? "",
          item.round_3_score ?? "",
        ].join(","),
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "finquest_sovereign_scoreboard.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const allComplete = entries.length > 0 && entries.every((item) => item.completed_rounds === 3);

  return (
    <section className="sovereign-scoreboard-shell" aria-label="The Sovereign Leaderboard">
      <div className="sovereign-toolbar">
        <label className="sovereign-search">
          <Search size={14} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter investigator team…"
          />
        </label>
        <div className="sovereign-arrange-group" role="group" aria-label="Arrange scoreboard">
          <span className="sovereign-arrange-label">ARRANGE</span>
          <button
            type="button"
            className={`sovereign-arrange-btn ${sortMode === "r1" ? "is-active" : ""}`}
            onClick={() => setSortMode("r1")}
            title="Arrange by Round 01 Score (highest first)"
          >
            Round 01
          </button>
          <button
            type="button"
            className={`sovereign-arrange-btn ${sortMode === "r2" ? "is-active" : ""}`}
            onClick={() => setSortMode("r2")}
            title="Arrange by Round 02 Score (highest first)"
          >
            Round 02
          </button>
          <button
            type="button"
            className={`sovereign-arrange-btn ${sortMode === "r3" ? "is-active" : ""}`}
            onClick={() => setSortMode("r3")}
            title="Arrange by Round 03 Score (highest first)"
          >
            Round 03
          </button>
          <button
            type="button"
            className={`sovereign-arrange-btn ${sortMode === "number" ? "is-active" : ""}`}
            onClick={() => setSortMode("number")}
            title="Arrange sequentially by Team Numbers (1 to N)"
          >
            Team # (1→N)
          </button>
        </div>
        <div className="sovereign-toolbar-actions">
          <span className="sovereign-live-badge" aria-live="polite">
            <span className="sovereign-live-dot" />
            {lastRefreshed ? `LIVE · ${lastRefreshed}` : "SYNCING"}
          </span>
          <button type="button" onClick={fetchBoard}><RefreshCw size={13} /> Refresh</button>
          <button type="button" onClick={exportCsv} disabled={!filtered.length}><Download size={13} /> Export CSV</button>
          <button
            type="button"
            className="sovereign-fullscreen-btn"
            onClick={() => void toggleFullscreen()}
            title="Expand only the leaderboard to full screen (press Esc to exit)"
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen ? "Exit Full Screen" : "Full Screen"}
          </button>
        </div>
      </div>

      <ErrorNotice value={error} />

      <div
        ref={stageRef}
        className={`sovereign-board-stage ${isFullscreen ? "is-fullscreen" : ""} ${embedded ? "is-embedded" : ""}`}
      >
        {isFullscreen ? (
          <div className="sovereign-fullscreen-controls">
            <span className="sovereign-live-badge" aria-live="polite">
              <span className="sovereign-live-dot" />
              {lastRefreshed ? `LIVE SYNC · ${lastRefreshed}` : "SYNCING"}
            </span>
            <button
              type="button"
              className="sovereign-fullscreen-exit"
              onClick={exitFullscreen}
            >
              <Minimize2 size={14} /> Exit Full Screen (Esc)
            </button>
          </div>
        ) : null}

        <header className="sovereign-hero-header">
          <p className="sovereign-kicker">FINQUEST: THE GRINGOTTS CHRONICLES</p>
          <div className="sovereign-banner-row">
            <SovereignShieldCrest />
            <div className="sovereign-title-plaque">
              <h1>THE SOVEREIGN LEADERBOARD</h1>
            </div>
          </div>
          <div className="sovereign-subribbon">
            <span>OFFICIAL TOURNAMENT STANDINGS · {filtered.length} INVESTIGATOR TEAMS</span>
          </div>
        </header>

        <div className="sovereign-ornate-frame">
          <SovereignCornerFiligree pos="tl" />
          <SovereignCornerFiligree pos="tr" />
          <SovereignCornerFiligree pos="bl" />
          <SovereignCornerFiligree pos="br" />
          <SovereignCrestDivider position="top" />

          <div className="sovereign-ledger-well">
            <div className="sovereign-table-scroll">
              <table className="sovereign-table">
                <thead>
                  <tr>
                    <th
                      className="sovereign-col-rank"
                      onClick={() => setSortMode((prev) => prev === "number" ? "r1" : "number")}
                      title="Click to arrange by Team # or Round 01"
                    >
                      <div className="sovereign-col-head">RANK</div>
                    </th>
                    <th
                      className="sovereign-col-team"
                      onClick={() => setSortMode((prev) => prev === "number" ? "r1" : "number")}
                      title="Click to toggle Team # or Round 01 order"
                    >
                      <div className={`sovereign-col-head ${sortMode === "number" ? "is-active-col" : ""}`}>
                        INVESTIGATOR TEAM {sortMode === "number" ? "▲" : ""}
                      </div>
                    </th>
                    <th
                      className="sovereign-col-score"
                      onClick={() => setSortMode("r1")}
                      title="Sort by Round 01 Score"
                    >
                      <div className={`sovereign-col-head ${sortMode === "r1" ? "is-active-col" : ""}`}>
                        ROUND 01 SCORE // {sortMode === "r1" ? "▼" : ""}
                        <small>THE CURSED LEDGER</small>
                      </div>
                    </th>
                    <th
                      className="sovereign-col-score"
                      onClick={() => setSortMode("r2")}
                      title="Sort by Round 02 Score"
                    >
                      <div className={`sovereign-col-head ${sortMode === "r2" ? "is-active-col" : ""}`}>
                        ROUND 02 SCORE // {sortMode === "r2" ? "▼" : ""}
                        <small>LENDING CHALLENGE</small>
                      </div>
                    </th>
                    <th
                      className="sovereign-col-score"
                      onClick={() => setSortMode("r3")}
                      title="Sort by Round 03 Score"
                    >
                      <div className={`sovereign-col-head ${sortMode === "r3" ? "is-active-col" : ""}`}>
                        ROUND 03 SCORE // {sortMode === "r3" ? "▼" : ""}
                        <small>THE LIVING VAULT</small>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item, idx) => {
                    const rankClass = idx === 0 ? "is-rank-1" : idx === 1 ? "is-rank-2" : idx === 2 ? "is-rank-3" : "";
                    const flashClass = updatedIds[item.team_id] ? "is-flash-updated" : "";
                    return (
                      <tr
                        key={item.team_id}
                        className={`sovereign-row ${rankClass} ${flashClass}`}
                        style={{ animationDelay: `${Math.min(idx, 16) * 24}ms` }}
                      >
                        <td className="sovereign-rank-cell">
                          <span className="sovereign-rank-num">{String(idx + 1).padStart(2, "0")}</span>
                        </td>
                        <td className="sovereign-team-cell">
                          <div className="sovereign-team-box">
                            <span className="sovereign-team-name">{item.team_name}</span>
                            {item.login_id ? (
                              <span className="sovereign-team-login">{item.login_id}</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="sovereign-score-cell">
                          <div className="sovereign-bracket-score">
                            <span className="sovereign-bracket">[</span>
                            <span className={item.round_1_score !== null ? "sovereign-val is-scored" : "sovereign-val is-pending"}>
                              {formatScoreCell(item.round_1_score)}
                            </span>
                            <span className="sovereign-bracket">]</span>
                            <span className="sovereign-pts">Pts</span>
                          </div>
                        </td>
                        <td className="sovereign-score-cell">
                          <div className="sovereign-bracket-score">
                            <span className="sovereign-bracket">[</span>
                            <span className={item.round_2_score !== null ? "sovereign-val is-scored" : "sovereign-val is-pending"}>
                              {formatScoreCell(item.round_2_score)}
                            </span>
                            <span className="sovereign-bracket">]</span>
                            <span className="sovereign-pts">Pts</span>
                          </div>
                        </td>
                        <td className="sovereign-score-cell">
                          <div className="sovereign-bracket-score">
                            <span className="sovereign-bracket">[</span>
                            <span className={item.round_3_score !== null ? "sovereign-val is-scored" : "sovereign-val is-pending"}>
                              {formatScoreCell(item.round_3_score)}
                            </span>
                            <span className="sovereign-bracket">]</span>
                            <span className="sovereign-pts">Pts</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="sovereign-empty-row">
                        No registered investigator teams match this filter.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <SovereignCrestDivider position="bottom" />
        </div>

        <footer className="sovereign-stage-footer">
          <div className="sovereign-iron-plaque">
            <span className="sovereign-rivet" />
            <span>GRINGOTTS SPECIAL INVESTIGATIONS</span>
            <span className="sovereign-rivet" />
          </div>
          <div className="sovereign-status-readout">
            STATUS: {allComplete ? "COMPLETE / OFFICIAL STANDINGS" : "INCOMPLETE / TRACKING ACTIVE"}
          </div>
        </footer>
      </div>
    </section>
  );
}

export function ResultsConsole() {
  return <SovereignScoreboardSection />;
}

export function SettingsConsole(){const[data,setData]=useState<Record<string,unknown>|null>(null);const[error,setError]=useState("");useEffect(()=>{adminApi.settings().then(setData).catch(e=>setError(e.message));},[]);return <><Header eyebrow="Safe configuration summary" title="Settings" copy="Read-only operational settings supported by the current backend; secrets and database editing are intentionally excluded."/><ErrorNotice value={error}/><section className="admin-panel"><dl className="admin-summary-grid"><div><dt>Competition</dt><dd>{text(data?.competition_name)}</dd></div><div><dt>Authentication</dt><dd>{text(data?.authentication_model).replaceAll("_"," ")}</dd></div><div><dt>Schedule</dt><dd>{text(data?.schedule_status)}</dd></div><div><dt>Allocated time</dt><dd>{text(data?.schedule_total_minutes)} minutes</dd></div><div><dt>Your role</dt><dd>{text(data?.administrator_role).replaceAll("_"," ")}</dd></div></dl><p className="admin-note">Round availability and timing remain in their dedicated control pages. No service keys, passwords or generic database controls are exposed.</p></section></>}
