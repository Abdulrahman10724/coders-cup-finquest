"use client";

import { useEffect, useRef } from "react";
import { useLowMotion } from "./useLowMotion";

/** Full door sequence budget: appear → bolts retract → wheel spins → door swings open. */
export const VAULT_DOOR_DURATION_MS = 800;
const LOW_MOTION_FADE_MS = 200;

interface VaultDoorProps {
  /** false: the door is shown closed. true: it unlocks and swings open, then calls onDone. */
  open: boolean;
  onDone?: () => void;
  /** Fade the closed door in first (leaving a page). Omit when arriving already inside. */
  appear?: boolean;
}

const BOLTS = Array.from({ length: 8 }, (_, index) => index * 45);

/**
 * Round Gringotts vault door overlay (SVG + CSS transforms/opacity only).
 * The whole sequence takes 800ms (budget: ≤ 900ms); in low-motion mode it is a 200ms fade.
 */
export function VaultDoor({ open, onDone, appear = false }: VaultDoorProps) {
  const low = useLowMotion();
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(
      () => doneRef.current?.(),
      low ? LOW_MOTION_FADE_MS : VAULT_DOOR_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [open, low]);

  return (
    <div
      className="entry-vault-door"
      data-open={open ? "true" : "false"}
      data-appear={appear ? "true" : "false"}
      data-low={low ? "true" : "false"}
      aria-hidden="true"
    >
      <div className="entry-vault-backdrop" />
      <div className="entry-vault-hinge">
        <svg className="entry-vault-svg" viewBox="0 0 400 400">
          <defs>
            <radialGradient id="entry-vault-face" cx="50%" cy="42%" r="62%">
              <stop offset="0%" stopColor="#5a4520" />
              <stop offset="55%" stopColor="#2c2210" />
              <stop offset="100%" stopColor="#120d06" />
            </radialGradient>
            <linearGradient id="entry-vault-rim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f1d68a" />
              <stop offset="50%" stopColor="#a87d2c" />
              <stop offset="100%" stopColor="#5d4316" />
            </linearGradient>
          </defs>
          <circle cx="200" cy="200" r="190" fill="url(#entry-vault-rim)" />
          <circle cx="200" cy="200" r="176" fill="url(#entry-vault-face)" stroke="#d9b45f" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="200" cy="200" r="150" fill="none" stroke="#d9b45f" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="6 8" />
          {BOLTS.map((angle) => (
            <g key={angle} transform={`rotate(${angle} 200 200)`}>
              <g className="entry-vault-bolt" style={{ transitionDelay: `${100 + (angle / 45) * 25}ms` }}>
                <rect x="190" y="18" width="20" height="44" rx="4" fill="#c99d45" stroke="#f3dc95" strokeWidth="1.5" />
                <circle cx="200" cy="26" r="4" fill="#5d4316" />
              </g>
            </g>
          ))}
          <g className="entry-vault-wheel">
            <circle cx="200" cy="200" r="70" fill="none" stroke="#e6c46c" strokeWidth="9" />
            {[0, 60, 120].map((angle) => (
              <rect key={angle} x="194" y="118" width="12" height="164" rx="6" fill="#d9b45f"
                transform={`rotate(${angle} 200 200)`} />
            ))}
            <circle cx="200" cy="200" r="26" fill="#2c2210" stroke="#f1d68a" strokeWidth="5" />
            <circle cx="200" cy="200" r="7" fill="#f1d68a" />
          </g>
        </svg>
      </div>
    </div>
  );
}
