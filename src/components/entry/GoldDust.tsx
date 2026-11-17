"use client";

import { useState } from "react";
import { useLowMotion } from "./useLowMotion";

interface GoldDustProps {
  /** 10–15 particles (hard capped at 15 for low-end venue laptops). */
  count?: number;
  className?: string;
}

interface Mote {
  left: number;
  top: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
}

function makeMotes(count: number): Mote[] {
  return Array.from({ length: Math.min(15, Math.max(0, count)) }, () => ({
    left: Math.random() * 100,
    top: 35 + Math.random() * 65,
    size: 2 + Math.random() * 2.5,
    duration: 9 + Math.random() * 9,
    delay: -Math.random() * 14,
    drift: (Math.random() - 0.5) * 60,
  }));
}

/** Slowly drifting gold motes (CSS transform/opacity only). Renders nothing in low-motion. */
export function GoldDust({ count = 12, className = "" }: GoldDustProps) {
  const low = useLowMotion();
  const [motes] = useState(() => makeMotes(count));
  if (low) return null;
  return (
    <div className={`entry-gold-dust ${className}`} aria-hidden="true">
      {motes.map((mote, index) => (
        <span
          key={index}
          className="entry-gold-mote"
          style={{
            left: `${mote.left}%`,
            top: `${mote.top}%`,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            animationDuration: `${mote.duration}s`,
            animationDelay: `${mote.delay}s`,
            ["--drift" as string]: `${mote.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
