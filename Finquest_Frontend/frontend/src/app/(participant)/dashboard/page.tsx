"use client";

import Link from "next/link";
import { ArrowRight, BookOpenCheck, Database, FileCheck2, Landmark, MessageSquareText, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { PageHeading, StatusMark, formatDate } from "@/components/competition/shared";
import { useCompetition } from "@/features/competition/competition-provider";

export default function DashboardPage() {
  const reduceMotion = useReducedMotion();
  const { me, activeRound, rounds, messages } = useCompetition();
  const progress = rounds.reduce((sum, round) => sum + round.submitted_count, 0);
  const total = rounds.reduce((sum, round) => sum + round.challenge_count, 0);
  const latest = messages.slice(0, 3);
  return <div className="dashboard-page">
    <PageHeading title={`Welcome, ${me.team.name}`} description="Your unit has authority to examine released evidence and submit findings to the official ledger." />
    <motion.section className="mission-dossier" initial={reduceMotion ? false : { opacity: 0, transform: "translateY(12px)" }} animate={{ opacity: 1, transform: "translateY(0)" }} transition={{ duration: .26, ease: "easeOut" }}>
      <div className="dossier-spine"><ShieldCheck aria-hidden="true" /><span>Mission {activeRound?.sequence ?? "—"}</span></div>
      <div className="dossier-copy"><div className="dossier-meta"><StatusMark state={activeRound?.state ?? "locked"} /><span>Deadline · {formatDate(activeRound?.ends_at ?? null)}</span></div>
        <h2>{activeRound?.title ?? "Awaiting the next directive"}</h2>
        <p>{activeRound?.story_summary ?? "The organizers have not released an active mission."}</p>
        <div className="dossier-objective"><span>Investigation objective</span><strong>{activeRound?.objective ?? "Remain ready for official instructions."}</strong></div>
        {activeRound ? <Link className="button button-gold" href={`/rounds/${activeRound.id}`}>Open mission dossier <ArrowRight aria-hidden="true" /></Link> : null}
      </div>
      <div className="dossier-seal"><Landmark aria-hidden="true" /><span>Authority verified</span><strong>{me.team.name}</strong><small>Unit {me.team.id.slice(0,8).toUpperCase()}</small></div>
    </motion.section>

    <section className="dashboard-ledger-grid">
      <div className="vault-status-panel"><header><div><p className="section-kicker">Vault status</p><h2>Competition access</h2></div><StatusMark state={activeRound ? "active" : "locked"} /></header>
        <dl><div><dt>Team standing</dt><dd>{me.team.status}</dd></div><div><dt>Released rounds</dt><dd>{rounds.filter(round => ["active","completed","closed"].includes(round.state)).length} / 3</dd></div><div><dt>Official submissions</dt><dd>{progress}</dd></div></dl>
        <p className="truth-note">Financial balances will appear only when the simulation engine becomes authoritative in a later phase.</p>
      </div>
      <div className="progress-panel"><p className="section-kicker">Investigation progress</p><div className="progress-number"><strong>{total ? Math.round(progress / total * 100) : 0}%</strong><span>{progress} of {total} released challenges submitted</span></div>
        <div className="progress-track"><span style={{ transform: `scaleX(${total ? progress / total : 0})` }} /></div>
        <ol>{rounds.map(round => <li key={round.id}><span>{round.sequence}</span><div><strong>{round.title}</strong><small>{round.submitted_count}/{round.challenge_count} findings filed</small></div><StatusMark state={round.state} /></li>)}</ol>
      </div>
    </section>

    <section className="dispatch-section"><header><div><p className="section-kicker">Owl Dispatch</p><h2>Official messages</h2></div><Link href="/messages">Open dispatch ledger <ArrowRight aria-hidden="true" /></Link></header>
      <div className="dispatch-list">{latest.length ? latest.map(message => <Link href="/messages" key={message.id} className={!message.read_at ? "is-unread" : ""}><MessageSquareText aria-hidden="true" /><div><span>{message.speaker}</span><strong>{message.title}</strong><p>{message.content}</p></div><time>{formatDate(message.published_at)}</time></Link>) : <p className="empty-copy">No official messages have been published.</p>}</div>
    </section>

    <section className="quick-access"><Link href="/challenges"><BookOpenCheck aria-hidden="true" /><span>Mission files<strong>Review released challenges</strong></span><ArrowRight aria-hidden="true" /></Link><Link href="/datasets"><Database aria-hidden="true" /><span>Evidence vault<strong>Preview authorized datasets</strong></span><ArrowRight aria-hidden="true" /></Link><Link href="/submissions"><FileCheck2 aria-hidden="true" /><span>Official ledger<strong>Drafts and finalized findings</strong></span><ArrowRight aria-hidden="true" /></Link></section>
  </div>;
}
