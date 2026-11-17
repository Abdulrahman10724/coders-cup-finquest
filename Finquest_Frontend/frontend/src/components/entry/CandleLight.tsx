"use client";

import { useEffect, useRef } from "react";
import { useLowMotion } from "./useLowMotion";

/**
 * Warm candle glow that follows the cursor on desktop. The light is a fixed-size
 * radial gradient moved with translate3d (compositor-only), updated at most once
 * per animation frame. Hidden in low-motion / touch / weak-CPU mode.
 */
export function CandleLight({ intensity = 1 }: { intensity?: number }) {
  const low = useLowMotion();
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (low) return;
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    const apply = () => {
      frame = 0;
      node.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [low]);

  if (low) return null;
  return (
    <div className="entry-candle-layer" aria-hidden="true">
      <div ref={ref} className="entry-candle-light" style={{ opacity: Math.max(0, Math.min(1, intensity)) }} />
    </div>
  );
}
