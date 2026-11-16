"use client";

import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import { scenes } from "@/features/story/scenes";
import { ROMAN } from "./story-list";
import { StoryVisual } from "./story-visuals";

const CHAPTERS = scenes.length;

/**
 * Sticky, scroll-driven story: each chapter takes about one viewport of scroll.
 * React state only changes when the active chapter changes (6 times in total);
 * the per-chapter drift is a motion value bound straight to `transform`.
 */
export function StoryScroller({ onEnter }: { onEnter: () => void }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });

  // The sticky section scrolls (CHAPTERS - 1) viewports: chapter i is centred at i viewports,
  // matching the rail's goTo(i), so each chapter owns about one viewport of scroll.
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    const next = Math.min(CHAPTERS - 1, Math.max(0, Math.round(value * (CHAPTERS - 1))));
    setActive((current) => (current === next ? current : next));
  });

  const withinChapter = useTransform(scrollYProgress, (value) => (value * (CHAPTERS - 1) + 0.5) % 1);
  const visualY = useTransform(withinChapter, [0, 1], [24, -24]);
  const railFill = useTransform(scrollYProgress, [0, 1], [0, 1]);

  const goTo = (index: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top + window.scrollY + index * window.innerHeight + 2;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
  };

  const scene = scenes[active];
  const isFinal = active === CHAPTERS - 1;

  return (
    <section
      id="story"
      ref={sectionRef}
      className="landing-story-scroll"
      style={{ height: `${CHAPTERS * 100}svh` }}
      aria-labelledby="story-scroll-title"
    >
      <div className="landing-story-sticky" data-visual={scene.visual}>
        <h2 id="story-scroll-title" className="sr-only">The Gringotts Chronicles</h2>

        {/* Chapter progress rail I–VI */}
        <nav className="landing-story-rail" aria-label="Story chapters">
          <span className="landing-rail-track" aria-hidden="true">
            <motion.span className="landing-rail-fill" style={{ scaleY: railFill }} />
          </span>
          {scenes.map((item, index) => (
            <button
              key={item.chapter}
              type="button"
              className="landing-rail-numeral"
              aria-current={index === active ? "step" : undefined}
              aria-label={`Chapter ${ROMAN[index]}: ${item.chapter}`}
              onClick={() => goTo(index)}
            >
              {ROMAN[index]}
            </button>
          ))}
        </nav>

        <div className="landing-story-stage">
          {/* Keyed by chapter: remounting replays the CSS reveal (fade, rise, ink). */}
          <article key={scene.chapter} className="landing-story-copy" aria-live="polite">
            <p className="landing-chapter-label">Chapter {ROMAN[active]} · {scene.chapter}</p>
            <h3 className="landing-chapter-heading landing-reveal" style={{ animationDelay: "80ms" }}>
              {scene.heading}
            </h3>
            <p className="landing-chapter-text landing-ink">
              {scene.text.split(" ").map((word, index) => (
                <span key={index} className="landing-ink-word" style={{ animationDelay: `${220 + index * 22}ms` }}>
                  {word}{" "}
                </span>
              ))}
            </p>
            <p className="landing-chapter-voice landing-reveal" style={{ animationDelay: "700ms" }}>{scene.voice}</p>
            <p className="landing-chapter-note landing-reveal" style={{ animationDelay: "850ms" }}>{scene.note}</p>
            {isFinal ? (
              <button type="button" className="landing-cta-primary landing-cta-large landing-reveal"
                style={{ animationDelay: "950ms" }} onClick={onEnter}>
                Enter the Bank <ArrowRight size={18} aria-hidden="true" />
              </button>
            ) : null}
          </article>

          <motion.div className="landing-story-visual" style={{ y: visualY }} aria-hidden="true">
            <StoryVisual key={scene.visual} kind={scene.visual} />
          </motion.div>
        </div>

        <div className="landing-threat-smoke" data-on={scene.visual === "threat" ? "true" : "false"} aria-hidden="true">
          <span /><span /><span />
        </div>
      </div>
    </section>
  );
}
