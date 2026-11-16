"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { RuneLogo } from "@/components/brand/RuneLogo";
import { GoldDust } from "@/components/entry/GoldDust";
import { VaultDoor } from "@/components/entry/VaultDoor";
import { useLowMotion } from "@/components/entry/useLowMotion";
import { StoryList } from "./story-list";
import "@/styles/landing-entry.css";

// The scroll-driven story (motion) is a separate chunk, loaded only on capable machines.
const StoryScroller = dynamic(() => import("./story-scroller").then((mod) => mod.StoryScroller), {
  ssr: false,
  loading: () => null,
});

const TITLE = "FINQUEST";
const TAGLINE = "Uncover the conspiracy. Follow the evidence to Vault Zero. Protect Gringotts.";

type DoorPhase = "idle" | "closing" | "opening";

export function LandingExperience() {
  const router = useRouter();
  const low = useLowMotion();
  const [door, setDoor] = useState<DoorPhase>("idle");
  const [scrollerReady, setScrollerReady] = useState(false);
  const imageLayer = useRef<HTMLDivElement | null>(null);
  const shadeLayer = useRef<HTMLDivElement | null>(null);
  const dustLayer = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    router.prefetch("/login");
  }, [router]);

  // Load the scroll story chunk only after the hero is interactive (keeps first load light).
  useEffect(() => {
    if (low) return;
    const ready = () => setScrollerReady(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(ready, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(ready, 600);
    return () => globalThis.clearTimeout(id);
  }, [low]);

  // Mouse parallax: three layers, each moved ≤10px with translate3d, once per frame.
  useEffect(() => {
    if (low) return;
    let frame = 0;
    let nx = 0;
    let ny = 0;
    const apply = () => {
      frame = 0;
      const move = (node: HTMLDivElement | null, depth: number) => {
        if (node) node.style.transform = `translate3d(${(nx * depth).toFixed(2)}px, ${(ny * depth).toFixed(2)}px, 0)`;
      };
      move(imageLayer.current, -6);
      move(shadeLayer.current, -3);
      move(dustLayer.current, 10);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      nx = event.clientX / window.innerWidth - 0.5;
      ny = event.clientY / window.innerHeight - 0.5;
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [low]);

  const enterBank = useCallback(() => {
    if (door !== "idle") return;
    router.prefetch("/login");
    setDoor("closing");
    // Let the closed door paint, then unlock it on the next frames.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => setDoor("opening")));
  }, [door, router]);

  const scrollToStory = useCallback(() => {
    const target = document.getElementById("story");
    if (!target) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, []);

  return (
    <div className="landing-root" data-low={low ? "true" : "false"}>
      {/* ---------------- HERO ---------------- */}
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-layers" aria-hidden="true">
          <div ref={imageLayer} className="landing-layer landing-layer-image">
            <Image
              src="/assets/bank.jpg"
              alt=""
              fill
              priority
              sizes="100vw"
              className="landing-hero-image"
            />
          </div>
          <div ref={shadeLayer} className="landing-layer landing-layer-shade" />
          {!low ? <div className="landing-lantern-glow" /> : null}
          <div ref={dustLayer} className="landing-layer">
            <GoldDust count={13} />
          </div>
        </div>

        <header className="landing-header">
          <Link href="/" className="landing-brand" aria-label="FinQuest home">
            <RuneLogo size={26} glow />
            <span>FINQUEST</span>
          </Link>
          <nav className="landing-nav" aria-label="Main">
            <button type="button" className="landing-nav-link" onClick={scrollToStory}>
              Story
            </button>
            <Link href="/login" className="landing-nav-login">
              Login
            </Link>
          </nav>
        </header>

        <div className="landing-hero-content">
          <div className="landing-rune-breathe">
            <RuneLogo size={80} />
          </div>
          <h1 id="landing-title" className="landing-title" aria-label={TITLE}>
            {TITLE.split("").map((letter, index) => (
              <span
                key={index}
                aria-hidden="true"
                className="landing-title-letter"
                style={{ animationDelay: `${40 + index * 60}ms` }}
              >
                {letter}
              </span>
            ))}
          </h1>
          <p className="landing-subtitle">A Harry Potter-Inspired FinTech &amp; Data Science Competition</p>
          <p className="landing-tagline">{TAGLINE}</p>
          <div className="landing-actions">
            <button
              type="button"
              className="landing-cta-primary"
              onClick={enterBank}
              onPointerEnter={() => router.prefetch("/login")}
              onFocus={() => router.prefetch("/login")}
            >
              Enter the Bank <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="landing-cta-secondary" onClick={scrollToStory}>
              Read the story
            </button>
          </div>
        </div>

        <a href="#story" className="landing-scroll-cue" aria-label="Scroll to the story"
          onClick={(event) => { event.preventDefault(); scrollToStory(); }}>
          <span>The story</span>
          <ChevronDown size={18} aria-hidden="true" />
        </a>
      </section>

      {/* ---------------- STORY ---------------- */}
      {!low && scrollerReady ? (
        <StoryScroller onEnter={enterBank} />
      ) : (
        <StoryList onEnter={enterBank} />
      )}

      {door !== "idle" ? (
        <VaultDoor appear open={door === "opening"} onDone={() => router.push("/login")} />
      ) : null}
    </div>
  );
}
