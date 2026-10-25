"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Database,
  FileCheck2,
  Film,
  Landmark,
  MessageSquareText,
  ShieldAlert,
  UsersRound,
} from "lucide-react";
import { StatusMark, formatDate } from "@/components/competition/shared";
import { useCompetition } from "@/features/competition/competition-provider";

export default function DashboardPage() {
  const { me, activeRound, rounds, messages } = useCompetition();
  const submitted = rounds.reduce((sum, round) => sum + round.submitted_count, 0);
  const challenges = rounds.reduce((sum, round) => sum + round.challenge_count, 0);
  const progress = challenges ? Math.round(submitted / challenges * 100) : 0;
  const unread = messages.filter((message) => !message.read_at);
  const latest = messages.slice(0, 3);
  const released = rounds.filter((round) => ["active", "completed", "closed"].includes(round.state)).length;
  const synchronizedAt = new Intl.DateTimeFormat("en", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(me.server_time));

  const metrics = [
    { label: "Authorized team", value: me.team.name, detail: me.team.status, icon: UsersRound, tone: "text-[var(--gold-light)]" },
    { label: "Active mission", value: activeRound ? "Round " + activeRound.sequence : "Awaiting release", detail: activeRound?.title ?? released + " of " + rounds.length + " rounds released", icon: Landmark, tone: "text-[var(--gold-light)]" },
    { label: "Submission progress", value: progress + "%", detail: submitted + " of " + challenges + " findings filed", icon: CheckCircle2, tone: "text-[var(--color-success-text)]" },
    { label: "Unread dispatches", value: String(unread.length), detail: unread.length ? "Official messages need review" : "Dispatch ledger is clear", icon: MessageSquareText, tone: unread.length ? "text-[var(--color-warning-text)]" : "text-[var(--color-success-text)]" },
  ];

  return <div className="space-y-8">
    <header className="flex flex-col gap-4 border-b border-[var(--divider)] pb-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="flex items-center gap-3 font-cinzel text-2xl font-bold tracking-[0.12em] text-[var(--gold-light)] md:text-3xl">
          <Landmark size={27} className="text-[var(--gold)]" aria-hidden="true" />
          Gringotts Bank Overview
        </h1>
        <p className="mt-2 font-spectral text-sm text-[var(--muted)]">Live competition authority for {me.team.name}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link href="/story?replay=1" className="flex items-center gap-2 rounded border border-[var(--border)] bg-[var(--surface-interactive)] px-4 py-2 font-cinzel text-xs text-[var(--gold-light)] transition-colors hover:bg-[var(--surface-hover)]"><Film size={14} aria-hidden="true" /> Replay visual story</Link>
        <div className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 font-mono text-xs text-[var(--muted)]">
          <Clock3 size={14} className="text-[var(--gold)]" aria-hidden="true" />
          <span>Server synchronized</span>
          <strong className="text-[var(--foreground)]">{synchronizedAt}</strong>
        </div>
      </div>
    </header>

    <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4" aria-label="Competition indicators">
      {metrics.map(({ label, value, detail, icon: Icon, tone }) => <article key={label} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]">
        <div className="flex items-center justify-between">
          <p className="font-spectral text-xs uppercase tracking-wider text-[var(--muted)]">{label}</p>
          <Icon size={17} className="text-[var(--gold)]" aria-hidden="true" />
        </div>
        <p className={"mt-3 truncate font-cinzel text-2xl font-bold " + tone} title={value}>{value}</p>
        <p className="mt-2 truncate font-mono text-[10px] text-[var(--muted-quiet)]" title={detail}>{detail}</p>
      </article>)}
    </section>

    <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <article className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)]">
          <div className="mb-6 flex items-start justify-between gap-5">
            <div>
              <p className="section-kicker">Current directive</p>
              <h2 className="mt-2 font-cinzel text-xl font-semibold tracking-wide text-[var(--gold-light)]">{activeRound?.title ?? "Awaiting the next mission"}</h2>
            </div>
            <StatusMark state={activeRound?.state ?? "locked"} />
          </div>
          {activeRound ? <>
            <p className="max-w-3xl font-spectral text-sm leading-7 text-[var(--muted)]">{activeRound.story_summary}</p>
            <div className="my-6 border-l-2 border-[var(--gold)] bg-[var(--alpha-gold-03)] px-5 py-4">
              <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--gold)]">Investigation objective</span>
              <strong className="mt-2 block font-spectral text-sm font-medium text-[var(--foreground)]">{activeRound.objective}</strong>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--divider)] pt-5">
              <span className="font-mono text-[10px] text-[var(--muted)]">Deadline · {formatDate(activeRound.ends_at)}</span>
              <Link href={"/rounds/" + activeRound.id} className="button button-gold">Open mission dossier <ArrowRight aria-hidden="true" /></Link>
            </div>
          </> : <p className="py-10 text-center font-spectral text-sm text-[var(--muted)]">Organizers have not released an active mission.</p>}
        </article>

        <article className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)]">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="font-cinzel text-base font-semibold tracking-wider text-[var(--gold-light)]">Round Progress</h2>
            <span className="font-mono text-xs text-[var(--muted)]">{submitted}/{challenges} filed</span>
          </div>
          <div className="space-y-5">
            {rounds.map((round) => {
              const roundProgress = round.challenge_count ? round.submitted_count / round.challenge_count : 0;
              return <div key={round.id}>
                <div className="mb-2 flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded border border-[var(--border)] font-cinzel text-sm text-[var(--gold)]">{round.sequence}</span>
                  <div className="min-w-0 flex-1"><strong className="block truncate font-spectral text-sm text-[var(--foreground)]">{round.title}</strong><small className="font-mono text-[9px] text-[var(--muted)]">{round.submitted_count}/{round.challenge_count} findings filed</small></div>
                  <StatusMark state={round.state} />
                </div>
                <div className="ml-11 h-1 overflow-hidden rounded bg-[var(--divider)]"><span className="block h-full origin-left bg-[var(--gold)] transition-transform duration-300" style={{ transform: "scaleX(" + roundProgress + ")" }} /></div>
              </div>;
            })}
          </div>
        </article>
      </div>

      <article className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)]">
        <h2 className="mb-5 flex items-center gap-2 font-cinzel text-base font-semibold tracking-wider text-[var(--gold-light)]">
          <ShieldAlert size={18} className="text-[var(--color-warning-text)]" aria-hidden="true" />
          Recent Alerts
        </h2>
        <div className="flex-1 space-y-4">
          {latest.length ? latest.map((message) => <Link href="/messages" key={message.id} className={"flex items-start gap-3 rounded-lg border-l-2 bg-[var(--surface-elevated)] p-4 transition-colors hover:bg-[var(--surface-interactive)] " + (message.read_at ? "border-[var(--border)]" : "border-[var(--gold)]")}>
            <AlertTriangle size={16} className={message.read_at ? "mt-0.5 shrink-0 text-[var(--muted)]" : "mt-0.5 shrink-0 text-[var(--color-warning-text)]"} aria-hidden="true" />
            <span className="min-w-0"><span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--gold)]">{message.speaker}</span><strong className="mt-1 block font-spectral text-xs text-[var(--foreground)]">{message.title}</strong><span className="mt-1 line-clamp-2 block font-spectral text-[11px] leading-5 text-[var(--muted)]">{message.content}</span><time className="mt-2 block font-mono text-[9px] text-[var(--muted-quiet)]">{formatDate(message.published_at)}</time></span>
          </Link>) : <p className="rounded-lg bg-[var(--surface-elevated)] p-6 text-center font-spectral text-sm text-[var(--muted)]">No official alerts have been published.</p>}
        </div>
        <Link href="/messages" className="mt-6 flex items-center justify-center gap-2 rounded border border-[var(--border)] bg-[var(--surface-interactive)] px-4 py-3 font-cinzel text-xs text-[var(--gold-light)] transition-colors hover:bg-[var(--surface-hover)]">
          View dispatch ledger <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </article>
    </section>

    <section className="grid grid-cols-1 gap-4 md:grid-cols-3" aria-label="Quick access">
      <Link href="/challenges" className="flex items-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--alpha-gold-03)] p-5 hover:bg-[var(--alpha-gold-07)]"><BookOpenCheck className="text-[var(--gold)]" aria-hidden="true" /><span className="flex-1 text-xs text-[var(--muted)]"><strong className="mb-1 block font-cinzel text-sm text-[var(--foreground)]">Mission files</strong>Review released challenges</span><ArrowRight size={16} className="text-[var(--gold)]" aria-hidden="true" /></Link>
      <Link href="/datasets" className="flex items-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--alpha-gold-03)] p-5 hover:bg-[var(--alpha-gold-07)]"><Database className="text-[var(--gold)]" aria-hidden="true" /><span className="flex-1 text-xs text-[var(--muted)]"><strong className="mb-1 block font-cinzel text-sm text-[var(--foreground)]">Evidence vault</strong>Preview authorized datasets</span><ArrowRight size={16} className="text-[var(--gold)]" aria-hidden="true" /></Link>
      <Link href="/submissions" className="flex items-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--alpha-gold-03)] p-5 hover:bg-[var(--alpha-gold-07)]"><FileCheck2 className="text-[var(--gold)]" aria-hidden="true" /><span className="flex-1 text-xs text-[var(--muted)]"><strong className="mb-1 block font-cinzel text-sm text-[var(--foreground)]">Official ledger</strong>Drafts and final findings</span><ArrowRight size={16} className="text-[var(--gold)]" aria-hidden="true" /></Link>
    </section>
  </div>;
}
