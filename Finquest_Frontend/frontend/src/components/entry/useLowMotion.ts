"use client";

import { useSyncExternalStore } from "react";

/**
 * True when the visitor (or their machine) should get the light version of the
 * entry flow: reduced-motion preference, a weak CPU (<= 4 logical cores), or a
 * touch / mobile device. Venue laptops are often low-end, so this errs toward "low".
 *
 * The server snapshot is `true`, so the first (hydrated) render is always the
 * light, static version and rich effects switch on only after hydration — server
 * and client HTML always match.
 */
const QUERIES = ["(prefers-reduced-motion: reduce)", "(pointer: coarse)", "(hover: none)"];

function computeLowMotion(): boolean {
  if (typeof window === "undefined") return true;
  const media = window.matchMedia?.bind(window);
  const reduced = media ? media(QUERIES[0]).matches : false;
  const coarse = media ? media(QUERIES[1]).matches || media(QUERIES[2]).matches : false;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
  const weakCpu = typeof cores === "number" && cores > 0 && cores <= 4;
  return reduced || coarse || weakCpu;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => undefined;
  const lists = QUERIES.map((query) => window.matchMedia(query));
  for (const list of lists) list.addEventListener?.("change", onChange);
  return () => {
    for (const list of lists) list.removeEventListener?.("change", onChange);
  };
}

export function useLowMotion(): boolean {
  return useSyncExternalStore(subscribe, computeLowMotion, () => true);
}
