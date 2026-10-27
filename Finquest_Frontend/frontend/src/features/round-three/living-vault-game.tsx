"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, Banknote, BookOpenText, Boxes, CheckCircle2, Clock3, Coins, History, Landmark, LoaderCircle, Map, RotateCcw, Scale, ShieldCheck, Trash2, X } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import type { CrisisAction, RoundThreeStationId } from "@/types/api";
import { SiegeIntro } from "./siege-intro";
import { StationPanel } from "./stations";
import { useLivingVault } from "./use-living-vault";

const stations: Array<{ id: RoundThreeStationId; title: string; short: string; icon: typeof Landmark; x: number; y: number }> = [
  { id: "gold-flow", title: "Enchanted Gold Channels", short: "Gold Flow", icon: Landmark, x: 50, y: 53 },
  { id: "bank-run", title: "Depositor Panic Hall", short: "Bank Run", icon: Banknote, x: 18, y: 33 },
  { id: "debt-recovery", title: "Chamber of Broken Promises", short: "Debt Recovery", icon: Scale, x: 80, y: 30 },
  { id: "emergency-auction", title: "Chamber of Last Resorts", short: "Auction", icon: Boxes, x: 77, y: 78 },
  { id: "vault-defense", title: "Chamber of the Last Shield", short: "Vault Defense", icon: ShieldCheck, x: 22, y: 77 },
];

const money = (state: Record<string, unknown>, key: string) => typeof state[key] === "string" || typeof state[key] === "number" ? String(state[key]) : "0";
const actionName = (action: CrisisAction) => ({ route_gold: "Route gold", pay_obligation: "Pay obligation", draw_financing: "Draw financing", recover_debt: "Recover debt", sell_asset: "Sell asset", deploy_defense: "Deploy defense" })[action.kind];

function StatusHud({ game, onHistory }: { game: ReturnType<typeof useLivingVault>; onHistory: () => void }) {
  const state = game.state!; const bank = state.state;
  return <aside className="vault-hud" aria-label="Canonical bank status"><header><span>Canonical bank state</span><strong>REV {state.state_revision}</strong></header><dl><div><dt>Available liquidity</dt><dd>{state.available_liquidity}</dd></div><div><dt>Unrestricted cash</dt><dd>{money(bank, "unrestricted_cash")}</dd></div><div><dt>Restricted cash</dt><dd>{money(bank, "restricted_cash")}</dd></div><div><dt>Outstanding withdrawals</dt><dd>{money(bank, "outstanding_withdrawals")}</dd></div><div><dt>Loan exposure</dt><dd>{money(bank, "loan_exposure")}</dd></div><div><dt>Financing liabilities</dt><dd>{money(bank, "financing_liabilities")}</dd></div></dl><button onClick={onHistory}><History/> Open recovery ledger <span>{game.history.length}</span></button></aside>;
}

function ActionPlanner({ game }: { game: ReturnType<typeof useLivingVault> }) {
  const [confirming, setConfirming] = useState(false); const previewState = game.preview?.state;
  return <aside className={game.plan.length ? "action-planner has-actions" : "action-planner"} aria-label="Action plan"><header><div><Coins/><span><small>Uncommitted workspace</small><h2>Action Plan</h2></span></div>{game.plan.length ? <button aria-label="Clear action plan" onClick={game.clearPlan}><Trash2/></button> : null}</header>{game.plan.length ? <ol>{game.plan.map((action, index) => <li key={action.action_id}><span>{index + 1}</span><p><strong>{actionName(action)}</strong><small>{action.amount ? `${action.amount} · ` : ""}{action.resource_id ?? action.asset_key ?? action.borrower_id}</small></p><button aria-label={`Remove ${actionName(action)}`} onClick={() => game.removeAction(action.action_id!)}><X/></button></li>)}</ol> : <div className="planner-empty"><Map/><p>Open a station and add a decision. Nothing changes until the backend accepts a commit.</p></div>}{game.preview ? <div className="preview-delta"><strong><CheckCircle2/> Preview valid</strong><span>Liquidity</span><b>{game.state?.available_liquidity} → {previewState?.available_liquidity}</b><small>{game.preview.ledger_preview.length} ledger effects · not committed</small></div> : null}<footer><button className="lv-secondary" disabled={!game.plan.length || Boolean(game.busy)} onClick={game.previewPlan}>{game.busy === "preview" ? <LoaderCircle className="spin"/> : null}Preview plan</button><button className="lv-primary" disabled={!game.preview || Boolean(game.busy)} onClick={() => setConfirming(true)}>Commit decisions</button></footer>{confirming ? <div className="commit-dialog" role="dialog" aria-modal="true" aria-labelledby="commit-title"><div><ShieldCheck/><h3 id="commit-title">Seal this financial decision?</h3><p>This commit is official and immutable. The same safety key will be reused if the response is interrupted.</p><button className="lv-primary" onClick={() => { setConfirming(false); void game.commitPlan(); }}>Confirm official commit</button><button className="lv-secondary" onClick={() => setConfirming(false)}>Return to preview</button></div></div> : null}</aside>;
}

function HistoryPanel({ game, close }: { game: ReturnType<typeof useLivingVault>; close: () => void }) {
  const finalized = game.state?.turn_status === "finalized";
  return <section className="recovery-ledger"><header><div><BookOpenText/><span><small>{finalized ? "Final immutable record" : "Team recovery ledger"}</small><h2>{finalized ? "The Final Ledger" : "Financial history"}</h2></span></div><button onClick={close}><X/> Close</button></header><div className="ledger-summary"><div><span>Final liquidity</span><strong>{game.state?.available_liquidity}</strong></div><div><span>State revision</span><strong>{game.state?.state_revision}</strong></div><div><span>Receipts</span><strong>{game.history.length}</strong></div><div><span>Status</span><strong>{game.state?.turn_status}</strong></div></div><div className="ledger-entries">{game.history.length ? [...game.history].reverse().map((receipt) => <article key={receipt.id}><div><span>Revision {receipt.expected_revision} → {receipt.resulting_revision}</span><time>{new Date(receipt.committed_at).toLocaleString()}</time></div><h3>{receipt.action_plan.map((item) => String(item.kind ?? "decision").replaceAll("_", " ")).join(" · ")}</h3><p>{receipt.ledger.length} immutable ledger {receipt.ledger.length === 1 ? "entry" : "entries"}</p></article>) : <p className="station-empty">No official decisions have been committed yet.</p>}</div></section>;
}

function BankWorld({ game, onHistory, onReplay }: { game: ReturnType<typeof useLivingVault>; onHistory: () => void; onReplay: () => void }) {
  const state = game.state!; const available = new Set(state.public_scenario.current_chapter?.stations ?? []); const [focus, setFocus] = useState<RoundThreeStationId>();
  const select = (id: RoundThreeStationId) => { if (!available.has(id)) return; setFocus(id); void game.openStation(id); };
  return <div className={`living-bank-world ${focus ? `focus-${focus}` : ""}`}>
    <header className="vault-commandbar"><div><span className="eyebrow">Round III · Team-authoritative session</span><h1>Siege of Gringotts</h1></div><div className="chapter-status"><span>Chapter</span><strong>{state.public_scenario.current_chapter?.title ?? state.current_chapter_key}</strong><small>Turn {state.current_turn} · {state.turn_status}</small></div><div><button onClick={onReplay}><RotateCcw/> Replay opening</button><Link href="/dashboard">Dashboard <ArrowUpRight/></Link></div></header>
    <div className="bank-stage" aria-label="Living bank station map"><div className="bank-perspective" aria-hidden="true"><i className="bank-floor"/><i className="bank-dome"/><i className="bank-rail rail-one"/><i className="bank-rail rail-two"/></div>{stations.map(({ id, title, short, icon: Icon, x, y }) => { const unlocked = available.has(id); return <button key={id} className={`bank-room ${unlocked ? "is-available" : "is-locked"} ${focus === id ? "is-focused" : ""}`} style={{ left: `${x}%`, top: `${y}%` }} onClick={() => select(id)} disabled={!unlocked} aria-label={`${title}: ${unlocked ? "available" : "locked in this chapter"}`}><span><Icon/></span><b>{short}</b><small>{unlocked ? "Enter station" : "Sealed"}</small></button>; })}<div className="bank-heart"><span/><b>Living Vault</b><small>Shared financial state</small></div><div className="world-caption"><Clock3/><span>Logical time advances only when your team confirms it.</span></div></div>
    <StatusHud game={game} onHistory={onHistory}/><ActionPlanner game={game}/>
    <footer className="turn-controls"><div><span>Current objective</span><strong>{state.public_scenario.current_chapter?.objective ?? "Stabilize the living bank using released information."}</strong></div><button className="lv-secondary" disabled={Boolean(game.busy) || Boolean(game.plan.length)} onClick={game.advanceTurn}>Advance turn</button><button className="lv-primary" disabled={Boolean(game.busy) || Boolean(game.plan.length)} onClick={() => { if (window.confirm("Close this chapter using the current canonical state?")) void game.closeChapter(); }}>{state.turn_status === "finalized" ? "Final ledger sealed" : "Close chapter"}</button></footer>
  </div>;
}

export function LivingVaultGame() {
  const competition = useCompetition(); const game = useLivingVault(); const [intro, setIntro] = useState(true); const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => { queueMicrotask(() => { if (sessionStorage.getItem("finquest-r3-intro-seen") === "yes") setIntro(false); }); }, []);
  const completeIntro = () => { sessionStorage.setItem("finquest-r3-intro-seen", "yes"); setIntro(false); };
  const teamLabel = useMemo(() => competition.me.team.name || competition.me.profile.display_name, [competition.me]);
  if (game.loading) return <div className="living-vault-state" aria-busy="true"><div className="vault-loader"/><h1>Awakening the living vault</h1><p>Reconciling {teamLabel}&apos;s finalized lending ledger…</p></div>;
  if (game.error && !game.state) return <div className="living-vault-state is-error"><AlertTriangle/><h1>Round III remains sealed</h1><p>{game.error}</p><div><button className="lv-primary" onClick={() => void game.reload()}>Try again</button><Link className="lv-secondary" href="/dashboard">Return to dashboard</Link></div></div>;
  if (!game.state) return null;
  if (intro) return <SiegeIntro state={game.state} onComplete={completeIntro}/>;
  const vaultBalances = game.state.state.vault_balances;
  const vaultSources = vaultBalances && typeof vaultBalances === "object" && !Array.isArray(vaultBalances) ? Object.keys(vaultBalances) : [];
  return <section className="living-vault-game"><div className="small-screen-boundary"><Landmark/><h2>The living vault needs a wider desk</h2><p>Use a desktop viewport at least 1100px wide to preserve the full spatial bank and decision controls.</p></div><BankWorld game={game} onHistory={() => setHistoryOpen(true)} onReplay={() => setIntro(true)}/>{game.station ? <StationPanel data={game.station} add={game.addAction} close={game.closeStation} vaultSources={vaultSources}/> : null}{historyOpen ? <HistoryPanel game={game} close={() => setHistoryOpen(false)}/> : null}{game.error ? <div className="vault-toast is-error" role="alert"><AlertTriangle/><span>{game.error}</span><button onClick={() => void game.reload()}>Refresh state</button></div> : game.notice ? <div className="vault-toast" role="status"><CheckCircle2/><span>{game.notice}</span></div> : null}</section>;
}
