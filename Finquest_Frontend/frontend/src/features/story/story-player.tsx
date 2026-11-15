"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { Brand, BankSeal } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { StoryArtifact } from "./story-artifact";
import { scenes, SCENE_DURATION_MS } from "./scenes";

export function StoryPlayer({ backdrop, onComplete, completionError = "" }: { backdrop?: ReactNode; onComplete?: () => Promise<void> | void; completionError?: string }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [complete, setComplete] = useState(false);
  const [visible, setVisible] = useState(true);
  const reducedMotion = useReducedMotion();
  const scene = scenes[index];
  const finalScene = index === scenes.length - 1;
  const lastTrigger = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const finish = useCallback(async () => {
    lastTrigger.current = document.activeElement as HTMLElement | null;
    setPlaying(false);
    if (onComplete) {
      try { await onComplete(); } catch { return; }
    } else {
      setComplete(true);
    }
  }, [onComplete]);

  const navigate = useCallback((next: number) => {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(scenes.length - 1, next)));
  }, []);

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!playing || reducedMotion || !visible || complete || finalScene) return;
    const timer = window.setTimeout(() => setIndex(current => Math.min(current + 1, scenes.length - 1)), SCENE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [index, playing, reducedMotion, visible, complete, finalScene]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (complete || event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLElement && event.target.closest("button, a, input, textarea, select")) return;
      if (event.key === "ArrowRight") { event.preventDefault(); navigate(index + 1); }
      if (event.key === "ArrowLeft") { event.preventDefault(); navigate(index - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, complete, navigate]);

  function replay() {
    setComplete(false);
    navigate(0);
  }

  return <LazyMotion features={domAnimation} strict>
    <div className={`story-shell story-${scene.visual}`}>
      {backdrop}
      <header className="story-header page-width"><Brand /><p>The opening brief <span>Before Round I</span></p><Button variant="ghost" size="small" onClick={() => void finish()}>Skip intro <SkipForward size={16} aria-hidden="true" /></Button></header>
      <main id="main-content" className="story-main page-width">
        <div className="chapter-context"><span className="chapter-counter">{String(index + 1).padStart(2, "0")}<span> / 06</span></span><span className="chapter-context-rule" /><p>{scene.chapter}</p></div>
        <div className="story-stage">
          <AnimatePresence mode="wait" initial={false}>
            <m.div key={index} className="scene-layout" initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reducedMotion ? undefined : { opacity: 0, y: -6 }} transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}>
              <div className="scene-copy" aria-live="polite" aria-atomic="true">
                <p className="scene-voice">{scene.voice}</p><h1 ref={heading} tabIndex={-1}>{scene.heading}</h1><p className="scene-narrative">{scene.text}</p><p className="scene-note"><span />{scene.note}</p>
              </div>
              <div className="scene-art"><StoryArtifact scene={scene} /></div>
            </m.div>
          </AnimatePresence>
        </div>
        {completionError ? <p className="form-error" role="alert">{completionError} Try again to continue.</p> : null}
        <div className="story-controls"><div className="playback-controls">
          <Button variant="outline" size="icon" aria-label="Restart introduction" onClick={() => navigate(0)}><RotateCcw size={17} aria-hidden="true" /></Button>
          {reducedMotion ? <span className="playback-label">Reduced motion · manual playback</span> : <Button variant="ghost" size="small" aria-pressed={playing && !finalScene} onClick={() => { if (finalScene) setIndex(0); setPlaying(!playing || finalScene); }}>{playing && !finalScene ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}{playing && !finalScene ? "Pause story" : "Play story"}</Button>}
        </div><div className="scene-navigation"><Button variant="ghost" disabled={index === 0} onClick={() => navigate(index - 1)}><ArrowLeft size={17} aria-hidden="true" />Previous</Button><Button onClick={() => finalScene ? void finish() : navigate(index + 1)}>{finalScene ? "Begin investigation" : "Continue"}<ArrowRight size={17} aria-hidden="true" /></Button></div></div>
        <nav className="chapter-track" aria-label="Story chapters">{scenes.map((chapter, i) => <button key={chapter.chapter} className={`chapter-step ${i === index ? "is-current" : ""} ${i < index ? "is-past" : ""}`} aria-current={i === index ? "step" : undefined} aria-label={`Chapter ${i + 1}: ${chapter.chapter}`} onClick={() => navigate(i)}><span className="chapter-step-line" /><span className="chapter-step-label"><span>{i < index ? <Check size={13} aria-hidden="true" /> : String(i + 1).padStart(2, "0")}</span>{chapter.chapter}</span></button>)}</nav>
      </main>
      <footer className="story-footer page-width"><Link href="/">Return to the bank entrance</Link><span>Read at your own pace <span className="footer-dot">◆</span> Use ← → to turn the page</span></footer>
    </div>
    <Dialog open={complete} onOpenChange={setComplete}><DialogContent onCloseAutoFocus={event => { event.preventDefault(); lastTrigger.current?.focus(); }}>
      <BankSeal className="completion-seal" /><p className="section-kicker">Briefing Complete</p><DialogTitle className="completion-title">Your investigation vault is ready.</DialogTitle><DialogDescription className="completion-description">Continue to the participant dashboard for the official round and challenge state.</DialogDescription><div className="completion-actions"><Button asChild><Link href="/dashboard">Open dashboard <ArrowRight size={17} aria-hidden="true" /></Link></Button><Button variant="ghost" onClick={replay}><RotateCcw size={16} aria-hidden="true" />Replay introduction</Button></div>
    </DialogContent></Dialog>
    <noscript><p className="noscript-notice">The interactive briefing needs JavaScript. Gringotts has discovered corrupted ledgers linked to Morsmordre Holdings. Your team is called to investigate, make responsible lending decisions, and protect the bank during a financial crisis. <Link href="/round-1">Begin Round I.</Link></p></noscript>
  </LazyMotion>;
}
