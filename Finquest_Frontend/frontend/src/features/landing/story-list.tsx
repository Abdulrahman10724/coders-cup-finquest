import { ArrowRight } from "lucide-react";
import { scenes } from "@/features/story/scenes";

export const ROMAN = ["I", "II", "III", "IV", "V", "VI"] as const;

/** Plain, readable story: used for the server render and in low-motion mode. */
export function StoryList({ onEnter }: { onEnter: () => void }) {
  return (
    <section id="story" className="landing-story-list" aria-labelledby="story-title">
      <h2 id="story-title" className="landing-story-kicker">The Gringotts Chronicles</h2>
      <ol className="landing-story-chapters">
        {scenes.map((scene, index) => (
          <li key={scene.chapter} className="landing-story-chapter" style={{ animationDelay: `${index * 60}ms` }}>
            <p className="landing-chapter-label">
              Chapter {ROMAN[index]} · {scene.chapter}
            </p>
            <h3 className="landing-chapter-heading">{scene.heading}</h3>
            <p className="landing-chapter-text">{scene.text}</p>
            <p className="landing-chapter-voice">{scene.voice}</p>
            <p className="landing-chapter-note">{scene.note}</p>
          </li>
        ))}
      </ol>
      <div className="landing-story-final">
        <button type="button" className="landing-cta-primary landing-cta-large" onClick={onEnter}>
          Enter the Bank <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
