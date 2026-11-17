"use client";

import { useSyncExternalStore } from "react";
import { competitionApi } from "@/lib/api/client";
import type { OfficialTimersResponse } from "@/types/api";

/**
 * The single competition clock (the admin timer), shared by every screen in the tab.
 *
 * One poll every 5 s per tab, however many components show the time; between polls the
 * remaining time is counted down locally from the server's deadline, corrected for the
 * laptop's clock offset. An admin extension or pause reaches every team within ~5 s,
 * without a refresh. Every poll after the deadline also lets the server start the
 * time-up auto-submit.
 */
export type ClockState = "loading" | "locked" | "open" | "paused" | "closed";

export interface OfficialClock {
  state: ClockState;
  remainingSeconds: number | null;
  deadline: string | null;
  isOver: boolean;
  revision: number;
}

const POLL_MS = 5_000;
const INITIAL: OfficialClock = { state: "loading", remainingSeconds: null, deadline: null, isOver: false, revision: 0 };

let snapshot: OfficialClock = INITIAL;
let serverOffsetMs = 0;
let frozenRemaining: number | null = null;
let deadlineMs: number | null = null;
let pollTimer: number | undefined;
let tickTimer: number | undefined;
let inFlight = false;
const listeners = new Set<() => void>();

function publish(next: OfficialClock) {
  if (
    next.state === snapshot.state &&
    next.remainingSeconds === snapshot.remainingSeconds &&
    next.deadline === snapshot.deadline &&
    next.revision === snapshot.revision
  ) {
    return;
  }
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function tick() {
  if (snapshot.state === "loading") return;
  if (snapshot.state === "open" && deadlineMs !== null) {
    const remaining = Math.max(0, Math.floor((deadlineMs - (Date.now() + serverOffsetMs)) / 1000));
    publish({ ...snapshot, remainingSeconds: remaining, state: remaining === 0 ? "closed" : "open", isOver: remaining === 0 });
  } else if (frozenRemaining !== null) {
    publish({ ...snapshot, remainingSeconds: frozenRemaining });
  }
}

export function applyOfficialTimers(response: OfficialTimersResponse) {
  serverOffsetMs = new Date(response.server_time).getTime() - Date.now();
  const clock = response.clock;
  if (!clock) return;
  deadlineMs = clock.deadline ? new Date(clock.deadline).getTime() : null;
  frozenRemaining = clock.state === "open" ? null : clock.remaining_seconds;
  publish({
    state: clock.state,
    remainingSeconds: clock.remaining_seconds,
    deadline: clock.deadline,
    isOver: clock.state === "closed",
    revision: clock.revision,
  });
  tick();
}

async function poll() {
  if (inFlight || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
  inFlight = true;
  try {
    applyOfficialTimers(await competitionApi.officialTimers());
  } catch {
    // Keep counting down from the last known deadline; the next poll retries.
  } finally {
    inFlight = false;
  }
}

function onVisible() {
  if (document.visibilityState === "visible") void poll();
}

function start() {
  void poll();
  pollTimer = window.setInterval(() => void poll(), POLL_MS);
  tickTimer = window.setInterval(tick, 1_000);
  document.addEventListener("visibilitychange", onVisible);
}

function stop() {
  window.clearInterval(pollTimer);
  window.clearInterval(tickTimer);
  document.removeEventListener("visibilitychange", onVisible);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

export function useOfficialClock(): OfficialClock {
  return useSyncExternalStore(subscribe, () => snapshot, () => INITIAL);
}

export function formatClock(seconds: number | null): string {
  if (seconds === null) return "--:--";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${two(hours)}:${two(minutes)}:${two(secs)}` : `${two(minutes)}:${two(secs)}`;
}

/** Test hook: reset module state between tests. */
export function resetOfficialClockForTests() {
  stop();
  listeners.clear();
  snapshot = INITIAL;
  serverOffsetMs = 0;
  frozenRemaining = null;
  deadlineMs = null;
  inFlight = false;
}
