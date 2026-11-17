"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CandleLight } from "@/components/entry/CandleLight";
import { GoldDust } from "@/components/entry/GoldDust";
import { useLowMotion } from "@/components/entry/useLowMotion";
import { LOGIN_PHASE_EVENT, type LoginPhase } from "./login-phase";

const MAX_TILT_DEG = 2.5;

/**
 * Interactive shell around the login composite: dark veil entrance, cursor
 * candle light, gold dust, a gentle 3D tilt of the certificate toward the
 * cursor, and the wax-seal / card reactions to the form's login phase.
 * Purely presentational: it never touches authentication.
 */
export function LoginStage({ children }: { children: ReactNode }) {
  const low = useLowMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<LoginPhase>("idle");
  const [phaseRun, setPhaseRun] = useState(0);

  useEffect(() => {
    const onPhase = (event: Event) => {
      const next = (event as CustomEvent<LoginPhase>).detail;
      setPhase(next);
      setPhaseRun((run) => run + 1);
    };
    window.addEventListener(LOGIN_PHASE_EVENT, onPhase);
    return () => window.removeEventListener(LOGIN_PHASE_EVENT, onPhase);
  }, []);

  useEffect(() => {
    if (low) return;
    const root = rootRef.current;
    const card = root?.querySelector<HTMLElement>(".login-card-tilt");
    if (!root || !card) return;
    let frame = 0;
    let rx = 0;
    let ry = 0;
    const apply = () => {
      frame = 0;
      card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      const box = card.getBoundingClientRect();
      const dx = (event.clientX - (box.left + box.width / 2)) / window.innerWidth;
      const dy = (event.clientY - (box.top + box.height / 2)) / window.innerHeight;
      ry = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, dx * MAX_TILT_DEG * 2));
      rx = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, -dy * MAX_TILT_DEG * 2));
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) window.cancelAnimationFrame(frame);
      card.style.transform = "";
    };
  }, [low]);

  return (
    <div
      ref={rootRef}
      className="login-master-stage"
      data-phase={phase}
      data-phase-run={phaseRun % 2}
      data-low={low ? "true" : "false"}
    >
      <div className="login-entry-veil" aria-hidden="true" />
      <GoldDust count={11} className="login-gold-dust" />
      <CandleLight intensity={0.9} />
      {children}
    </div>
  );
}
