import Link from "next/link";
import { ArrowRight, Check, LockKeyhole, Shield } from "lucide-react";
import type { RoundSummary } from "@/types/api";

function vaultState(round: RoundSummary) {
  if (["locked", "upcoming"].includes(round.state)) return "locked";
  if (["completed", "closed"].includes(round.state)) return "completed";
  return "active";
}

export function VaultMission({ activeRound, rounds }: { activeRound?: RoundSummary; rounds: RoundSummary[] }) {
  const ordered = [...rounds].sort((a, b) => a.sequence - b.sequence).slice(0, 3);
  return <section className="dashboard-mission" aria-labelledby="active-mission-title">
    <div className="dashboard-mission-copy">
      <div><p className="section-kicker">Active mission</p><span className={`mission-state mission-state-${activeRound?.state ?? "locked"}`}>{activeRound?.state ?? "awaiting release"}</span></div>
      <h2 id="active-mission-title">{activeRound?.title ?? "The next vault remains sealed"}</h2>
      <p>{activeRound?.objective ?? "Competition organizers have not released another investigation."}</p>
      {activeRound ? <Link className="dashboard-enter-round" href={`/rounds/${activeRound.id}/cinematic`}>Enter Round {activeRound.sequence}<ArrowRight aria-hidden="true" /></Link> : null}
    </div>
    <div className="vault-progress" aria-label="Vault progress">
      {ordered.map((round) => {
        const state = vaultState(round);
        const Icon = state === "locked" ? LockKeyhole : state === "completed" ? Check : Shield;
        return <article key={round.id} className={`engraved-vault vault-${state}`}>
          <div className="vault-door" aria-hidden="true"><span><Icon /></span></div>
          <strong>Vault {String(round.sequence).padStart(2, "0")}</strong>
          <span>{state === "locked" ? "Sealed" : round.title}</span>
          <small>{state}</small>
        </article>;
      })}
    </div>
  </section>;
}
