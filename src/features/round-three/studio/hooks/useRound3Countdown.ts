'use client';

import { formatClock, useOfficialClock } from '@/features/competition/official-clock';

/** Treated as "plenty of time" until the first clock reading arrives. */
const UNKNOWN_SECONDS = 24 * 3600;

/**
 * Round 3 countdown = the single competition clock (admin timer), the same time as
 * Rounds 1 and 2 and the admin panel. It used to be a local 18:18 timer per browser.
 */
export function useRound3Countdown() {
  const clock = useOfficialClock();
  const known = clock.remainingSeconds !== null;
  const remainingSeconds = known ? (clock.remainingSeconds as number) : UNKNOWN_SECONDS;
  return {
    remainingSeconds,
    remainingMs: remainingSeconds * 1000,
    formatted: formatClock(clock.remainingSeconds),
    isOver: clock.isOver,
    paused: clock.state === 'paused' || clock.state === 'locked',
    known,
  };
}
