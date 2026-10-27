"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Clipboard, KeyRound, Plus, Printer, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { adminApi, type AdminTeam, type CredentialIssue, type RoundControl } from "@/lib/api/admin";

function Header({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return <header className="admin-page-header"><div><p>{eyebrow}</p><h1>{title}</h1><span>{copy}</span></div><time>{new Date().toLocaleDateString()}</time></header>;
}
function ErrorNotice({ value }: { value: string }) { return value ? <p className="admin-error" role="alert"><ShieldAlert />{value}</p> : null; }

export function AdminOverview() {
  const [data, setData] = useState<Record<string, unknown> | null>(null); const [error, setError] = useState("");
  useEffect(() => { adminApi.dashboard().then(setData).catch(e => setError(e.message)); }, []);
  const completion = (data?.round_completion ?? {}) as Record<string, number>;
  const metrics: [string, unknown][] = [['Registered teams',data?.total_teams],['Active teams',data?.active_teams],['Participants',data?.total_participants],['Round 1 complete',completion['1']],['Round 2 complete',completion['2']],['Round 3 complete',completion['3']]];
  return <><Header eyebrow="Operational command" title="Competition overview" copy="Authoritative team, submission and round state."/><ErrorNotice value={error}/>
    <section className="admin-kpis">
      {metrics.map(([label,value])=><article key={label}><span>{label}</span><strong>{data ? String(value ?? 0) : '—'}</strong></article>)}
    </section>
    <section className="admin-panel"><h2>Operational status</h2><p>Round controls, official time and recent immutable submissions are loaded from the FastAPI administration API. No participant state is inferred from browser presence.</p></section>
  </>;
}

function CredentialSlip({ issue, close }: { issue: CredentialIssue; close: () => void }) {
  async function copy() { await navigator.clipboard.writeText(`FinQuest\nTeam: ${issue.team_name}\nLogin ID: ${issue.login_id}\nTemporary password: ${issue.temporary_password}\nLogin: ${issue.login_url}`); }
  return <div className="credential-slip" role="status"><p>Issued once · store securely</p><h2>Team created successfully</h2><dl><dt>Team</dt><dd>{issue.team_name}</dd><dt>Login ID</dt><dd>{issue.login_id}</dd><dt>Temporary password</dt><dd className="secret-value">{issue.temporary_password}</dd><dt>Login URL</dt><dd>{issue.login_url}</dd></dl><div><button className="button button-gold" onClick={copy}><Clipboard/>Copy credentials</button><button className="button button-outline" onClick={() => window.print()}><Printer/>Print slip</button><button className="button button-ghost" onClick={close}>Hide permanently</button></div></div>;
}

export function TeamsConsole({ credentialsOnly = false }: { credentialsOnly?: boolean }) {
  const [teams,setTeams]=useState<AdminTeam[]>([]); const [search,setSearch]=useState(""); const [error,setError]=useState(""); const [issue,setIssue]=useState<CredentialIssue|null>(null);
  const load=useCallback(()=>adminApi.teams(search).then(setTeams).catch(e=>setError(e.message)),[search]); useEffect(()=>{load();},[load]);
  async function create(event:FormEvent<HTMLFormElement>){event.preventDefault();setError("");const f=new FormData(event.currentTarget);try{const created=await adminApi.createTeam({name:String(f.get('name')),login_id:String(f.get('login_id')),members:[{display_name:String(f.get('captain')),designation:'captain',contact_email:String(f.get('contact_email')||'')||undefined}]});setIssue(created);event.currentTarget.reset();load();}catch(e){setError(e instanceof Error?e.message:'Could not create team.');}}
  async function reset(team:AdminTeam){if(!confirm(`Rotate ${team.name}'s login password? The previous password will stop working.`))return;try{setIssue(await adminApi.resetCredentials(team.id));}catch(e){setError(e instanceof Error?e.message:'Reset failed.');}}
  return <><Header eyebrow={credentialsOnly?'Identity operations':'Team operations'} title={credentialsOnly?'Credentials':'Registered teams'} copy="One shared Supabase Auth identity per team; roster members are information only."/><ErrorNotice value={error}/>{issue?<CredentialSlip issue={issue} close={()=>setIssue(null)}/>:null}
    {!credentialsOnly?<form className="admin-create-form" onSubmit={create}><h2><Plus/>Register a team</h2><label>Team name<input name="name" required maxLength={100}/></label><label>Login ID<input name="login_id" required pattern="[a-z0-9][a-z0-9-]{2,49}" placeholder="team-phoenix"/></label><label>Captain name<input name="captain" required/></label><label>Contact email (optional)<input name="contact_email" type="email"/></label><button className="button button-gold">Create & issue credentials</button></form>:null}
    <section className="admin-panel"><div className="admin-toolbar"><label><Search/>Search teams<input value={search} onChange={e=>setSearch(e.target.value)}/></label><button onClick={load}><RefreshCw/>Refresh</button></div><div className="admin-table-wrap"><table><thead><tr><th>Team</th><th>Login</th><th>Captain</th><th>Members</th><th>R1</th><th>R2</th><th>R3</th><th>Action</th></tr></thead><tbody>{teams.map(team=><tr key={team.id}><td><strong>{team.name}</strong><small>{team.id}</small></td><td>{team.login_id??'Legacy account'}<small>{team.login_status}</small></td><td>{team.captain??'—'}</td><td>{team.member_count}</td><td>{team.round_1_status}</td><td>{team.round_2_status}</td><td>{team.round_3_status}</td><td><button onClick={()=>reset(team)} disabled={!team.login_id}><KeyRound/>Reset</button></td></tr>)}</tbody></table></div></section>
  </>;
}

export function RoundControlConsole({ timerOnly=false }: { timerOnly?: boolean }) {
  const [rounds,setRounds]=useState<RoundControl[]>([]);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [reason,setReason]=useState("Authorized competition operation");
  const [schedule,setSchedule]=useState<Record<string, unknown>|null>(null);
  const [durations,setDurations]=useState<Record<string,number>>({});
  const [pending,setPending]=useState("");
  const load=useCallback(async()=>{
    try {
      const [controls,currentSchedule]=await Promise.all([adminApi.controls(),adminApi.schedule()]);
      setRounds(controls);setSchedule(currentSchedule);
      const configured=Array.isArray(currentSchedule.rounds)?currentSchedule.rounds as Record<string,unknown>[]:[];
      setDurations(Object.fromEntries(controls.map(round=>{
        const saved=configured.find(item=>item.round_id===round.round_id);
        return [round.round_id,Number(saved?.allocated_minutes??round.allocated_minutes??0)];
      })));
    } catch(e) { setError(e instanceof Error?e.message:"Could not load round controls."); }
  },[]);
  useEffect(()=>{void Promise.resolve().then(load);},[load]);
  const total=rounds.reduce((sum,round)=>sum+(durations[round.round_id]||0),0);
  async function act(round:RoundControl,action:string){
    let extension: number|undefined;
    if(action==='extend'){
      const entered=prompt(`How many minutes should Round ${round.sequence} be extended?`,'5');
      if(entered===null)return;
      extension=Number(entered);
      if(!Number.isInteger(extension)||extension<=0){setError('Enter a positive whole number of extension minutes.');return;}
    }
    setError('');setNotice('');setPending(`${round.round_id}:${action}`);
    try{
      const updated=await adminApi.control(round.round_id,{action,expected_revision:round.revision,reason,extension_minutes:extension});
      setRounds(current=>current.map(item=>item.round_id===updated.round_id?updated:item));
      setNotice(action==='extend'?`Round ${round.sequence} extended by ${extension} minutes.`:`Round ${round.sequence} is now ${updated.state.toUpperCase()}.`);
    }catch(e){setError(e instanceof Error?e.message:'Command failed.');}
    finally{setPending('');}
  }
  async function saveSchedule(){
    if(total!==120){setError(`Allocate exactly 120 minutes. Currently allocated: ${total}; remaining: ${120-total}.`);return;}
    if(rounds.some(round=>(durations[round.round_id]||0)<=0)){setError('Every round must receive at least one minute.');return;}
    setError('');setNotice('');setPending('schedule:save');
    try{
      const revision=schedule?.status==='draft'?Number(schedule.revision):null;
      const saved=await adminApi.saveSchedule(rounds.map(round=>({round_id:round.round_id,allocated_minutes:durations[round.round_id]})),revision);
      setSchedule(saved);setNotice('Schedule draft saved. Publish it to activate these durations.');
    }catch(e){setError(e instanceof Error?e.message:'Schedule failed.');}
    finally{setPending('');}
  }
  async function publish(){
    if(!schedule?.id||typeof schedule.revision!=="number")return;
    setError('');setNotice('');setPending('schedule:publish');
    try{const published=await adminApi.publishSchedule(String(schedule.id),schedule.revision);setSchedule(published);setNotice('Competition schedule published. Round controls now use these durations.');await load();}
    catch(e){setError(e instanceof Error?e.message:'Schedule publication failed.');}
    finally{setPending('');}
  }
  return <><Header eyebrow="Server-authoritative timing" title={timerOnly?'Competition timer':'Round Control Center'} copy="Revision-safe commands are persisted and audited; participant browsers are display-only."/><ErrorNotice value={error}/>{notice?<p className="admin-success" role="status">{notice}</p>:null}<section className="admin-panel">
    <div className="admin-toolbar"><label>Operation reason<input value={reason} onChange={e=>setReason(e.target.value)}/></label></div>
    {timerOnly?<div className="schedule-editor"><div className="schedule-duration-grid">{rounds.map(round=><label key={round.round_id}>Round {round.sequence}: {round.title}<span><input type="number" min={1} max={118} value={durations[round.round_id]||''} onChange={event=>setDurations(current=>({...current,[round.round_id]:Number(event.target.value)}))}/> minutes</span></label>)}</div><div className={`schedule-total ${total===120?'is-valid':'is-invalid'}`}><strong>{total} / 120 minutes allocated</strong><span>{total===120?'Ready to save':`${120-total} minutes remaining`}</span></div><div className="schedule-actions"><button className="button button-gold" onClick={saveSchedule} disabled={pending!==''}>{pending==='schedule:save'?'Saving…':'Save schedule draft'}</button>{schedule?.status==='draft'?<button className="button button-outline" onClick={publish} disabled={pending!==''}>{pending==='schedule:publish'?'Publishing…':'Publish schedule'}</button>:null}<span>Current status: {String(schedule?.status??'unconfigured')}</span></div></div>:null}
    <div className="round-control-grid">{rounds.map(round=>{const busy=pending.startsWith(`${round.round_id}:`);return <article key={round.round_id}><p>Round {round.sequence}</p><h2>{round.title}</h2><span className={`state state-${round.state}`}>{round.state}</span><dl><dt>Allocation</dt><dd>{round.allocated_minutes??'Not published'} min</dd><dt>Extension</dt><dd>{round.extension_seconds/60} min</dd><dt>Deadline</dt><dd>{round.effective_deadline?new Date(round.effective_deadline).toLocaleString():'Not started'}</dd></dl><div>{!timerOnly&&<><button disabled={busy||!['locked','scheduled'].includes(round.state)} onClick={()=>act(round,'open')}>{pending===`${round.round_id}:open`?'Opening…':'Open'}</button><button disabled={busy||round.state!=='open'} onClick={()=>act(round,'pause')}>{pending===`${round.round_id}:pause`?'Pausing…':'Pause'}</button><button disabled={busy||round.state!=='paused'} onClick={()=>act(round,'resume')}>{pending===`${round.round_id}:resume`?'Resuming…':'Resume'}</button><button disabled={busy||!['open','paused'].includes(round.state)} onClick={()=>act(round,'close')}>Close</button><button disabled={busy||!['scheduled','open','paused'].includes(round.state)} onClick={()=>act(round,'lock')}>{pending===`${round.round_id}:lock`?'Locking…':'Lock'}</button></>}<button disabled={busy||!['open','paused'].includes(round.state)} onClick={()=>act(round,'extend')}>{pending===`${round.round_id}:extend`?'Extending…':'Extend'}</button></div></article>})}</div></section></>;
}

export function SubmissionConsole({ monitoring=false }: { monitoring?: boolean }) {
  const [teams,setTeams]=useState<AdminTeam[]>([]);const [selected,setSelected]=useState("");const [review,setReview]=useState<Record<string,unknown>|null>(null);const [error,setError]=useState("");
  useEffect(()=>{adminApi.teams().then(setTeams).catch(e=>setError(e.message));},[]);async function inspect(id:string){setSelected(id);try{setReview(await adminApi.review(id));}catch(e){setError(e instanceof Error?e.message:'Review failed.');}}
  if(monitoring)return <><Header eyebrow="Read-only operational view" title="Live team progress" copy="Derived from persisted backend activity, never fabricated browser presence."/><ErrorNotice value={error}/><section className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Team</th><th>Round 1</th><th>Round 2</th><th>Round 3</th><th>Last activity</th></tr></thead><tbody>{teams.map(t=><tr key={t.id}><td>{t.name}</td><td>{t.round_1_status}</td><td>{t.round_2_status}</td><td>{t.round_3_status}</td><td>{t.last_activity_at?new Date(t.last_activity_at).toLocaleString():'No activity'}</td></tr>)}</tbody></table></div></section></>;
  return <><Header eyebrow="Immutable evidence review" title="Team submissions" copy="Drafts are not presented as final answers. Select a team to inspect authoritative round records."/><ErrorNotice value={error}/><section className="submission-review"><aside>{teams.map(t=><button key={t.id} className={selected===t.id?'active':''} onClick={()=>inspect(t.id)}>{t.name}<small>{t.round_1_status} · {t.round_2_status} · {t.round_3_status}</small></button>)}</aside><article>{review?<><h2>{String((review.team as Record<string,unknown>)?.name??'Team review')}</h2>{(['round_1','round_2','round_3'] as const).map((key,index)=><details key={key} open={index===0}><summary>Round {index+1}</summary><pre>{JSON.stringify(review[key]??null,null,2)}</pre></details>)}</>:<p>Select a team. Review is read-only and opening it never executes code or replays financial mutations.</p>}</article></section></>;
}

export function AnnouncementConsole(){const[error,setError]=useState("");const[done,setDone]=useState(false);async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);try{await adminApi.announce({title:String(f.get('title')),content:String(f.get('content')),round_id:null});setDone(true);e.currentTarget.reset();}catch(x){setError(x instanceof Error?x.message:'Publish failed.');}}return <><Header eyebrow="Official dispatch" title="Announcements" copy="Publish an in-app notice to authenticated participants."/><ErrorNotice value={error}/>{done?<p className="admin-success">Announcement published and recorded in the audit ledger.</p>:null}<form className="admin-panel announcement-form" onSubmit={submit}><label>Subject<input name="title" required/></label><label>Message<textarea name="content" required rows={8}/></label><button className="button button-gold">Publish announcement</button></form></>}

export function AuditConsole(){const[rows,setRows]=useState<Record<string,unknown>[]>([]);const[error,setError]=useState("");useEffect(()=>{adminApi.audit().then(setRows).catch(e=>setError(e.message));},[]);return <><Header eyebrow="Immutable operations ledger" title="Audit logs" copy="Sensitive organizer actions with actor, target, timestamp and safe metadata."/><ErrorNotice value={error}/><section className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Time</th><th>Action</th><th>Resource</th><th>Actor</th><th>Metadata</th></tr></thead><tbody>{rows.map((r,i)=><tr key={String(r.id??i)}><td>{new Date(String(r.created_at)).toLocaleString()}</td><td>{String(r.action)}</td><td>{String(r.resource_type)}<small>{String(r.resource_id??'')}</small></td><td>{String(r.actor_user_id??'system')}</td><td><code>{JSON.stringify(r.metadata)}</code></td></tr>)}</tbody></table></div></section></>}

export function ContentConsole(){
  const[data,setData]=useState<{source:{key:string;version:number;type:string;state:string;action:string}[];database:Record<string,unknown>[]} | null>(null);const[error,setError]=useState("");const[notice,setNotice]=useState("");
  const load=useCallback(()=>adminApi.content().then(setData).catch(e=>setError(e.message)),[]);useEffect(()=>{load();},[load]);
  async function publish(){if(!confirm('Publish every source version explicitly marked published? Draft/test content will remain private.'))return;setError('');try{const result=await adminApi.publishApprovedContent();setNotice(`${result.published.length} approved content versions synchronized.`);load();}catch(e){setError(e instanceof Error?e.message:'Content publication failed.');}}
  const live=new Set((data?.database??[]).map(row=>`${String(row.content_key)}:${String(row.version)}`));
  return <><Header eyebrow="Validated publication pipeline" title="Competition content" copy="Inspect source states and publish only explicitly approved versions without using Supabase manually."/><ErrorNotice value={error}/>{notice?<p className="admin-success">{notice}</p>:null}<section className="admin-panel"><div className="admin-toolbar"><p>Test and draft entries are validation-only and cannot be released automatically.</p><button className="button button-gold" onClick={publish}>Publish approved content</button></div><div className="admin-table-wrap"><table><thead><tr><th>Content key</th><th>Type</th><th>Version</th><th>Source state</th><th>Database status</th></tr></thead><tbody>{data?.source.map(item=><tr key={`${item.key}:${item.version}`}><td>{item.key}</td><td>{item.type}</td><td>{item.version}</td><td>{item.state}</td><td>{live.has(`${item.key}:${item.version}`)?'Published':'Not published'}</td></tr>)}</tbody></table></div></section></>;
}

export function PolicyConsole({section}:{section:string}){const copy:Record<string,[string,string]>={judging:['Manual judging','Judging is post-competition only. Judge assignments and rubric publication require an authorized configured workflow.'],results:['Results publication','Draft marks are private. Only approved snapshots may be frozen and published.'],settings:['Administrative settings','Sensitive settings remain server-authoritative and require Super Admin authority.']};const [title,text]=copy[section]??['Control Room','This administrative module is protected by backend RBAC.'];return <><Header eyebrow="Governed workflow" title={title} copy={text}/><section className="admin-panel"><h2>Security boundary</h2><p>No generic database editor is exposed. Final submissions are read-only, credentials cannot be recovered, and participant routes cannot call privileged operations.</p></section></>}
