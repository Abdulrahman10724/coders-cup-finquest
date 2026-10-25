import { Landmark } from "lucide-react";
import { formatDate } from "@/components/competition/shared";
import type { StoryEvent } from "@/types/api";

export function IntelligenceBulletin({ message }: { message?: StoryEvent }) {
  return <section className="intelligence-bulletin" aria-labelledby="bulletin-title">
    <header><div><Landmark aria-hidden="true" /><span>Gringotts</span></div><h2 id="bulletin-title">Intelligence Bulletin</h2><p>Special investigations edition</p></header>
    <div className="bulletin-rule" />
    {message ? <article><div className="bulletin-seal" aria-hidden="true">G</div><div><span>{message.speaker} · {formatDate(message.published_at)}</span><h3>{message.title}</h3><p>{message.content}</p></div></article> : <article className="bulletin-empty"><div className="bulletin-seal" aria-hidden="true">G</div><div><span>Official notice</span><h3>No current intelligence bulletin</h3><p>Published Gringotts intelligence will appear here when released by competition organizers.</p></div></article>}
  </section>;
}
