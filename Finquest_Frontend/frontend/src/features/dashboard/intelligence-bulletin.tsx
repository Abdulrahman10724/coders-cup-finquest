import { Landmark } from "lucide-react";
import { formatDate } from "@/components/competition/shared";
import type { StoryEvent } from "@/types/api";

export function IntelligenceBulletin({ message }: { message?: StoryEvent }) {
  // Default fallback matching the exact reference image
  const display = message ?? {
    speaker: "Snape",
    published_at: "2008-11-01T19:00:00Z",
    title: "A PATTERN BENEATH THE TOTALS",
    content:
      "Do not assume that every repeated transaction is accidental. Trace the parties and timing before drawing a conclusion.",
  };

  return (
    <section className="desk-bulletin-scroll" aria-labelledby="bulletin-title">
      <div className="desk-bulletin-top">
        <div className="desk-bulletin-brand">
          <Landmark size={17} aria-hidden="true" />
          <span>GRINGOTTS</span>
        </div>
        <h3 id="bulletin-title" className="desk-bulletin-title">
          INTELLIGENCE BULLETIN
        </h3>
        <span className="desk-bulletin-edition">Special investigation edition</span>
      </div>

      <div className="desk-bulletin-content">
        <div className="desk-bulletin-seal" aria-hidden="true">
          G
        </div>
        <div className="desk-bulletin-text">
          <strong className="desk-bulletin-headline">{display.title}</strong>
          <span className="desk-bulletin-author">
            {display.speaker} ·{" "}
            {message?.published_at ? formatDate(message.published_at) : "1 Nov 2008, 19:00"}
          </span>
          <p className="desk-bulletin-body">{display.content}</p>
        </div>
      </div>
    </section>
  );
}
