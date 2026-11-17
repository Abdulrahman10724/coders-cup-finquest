"use client";

import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";

export const roundCinematicSeenKey = (round: 2 | 3) => `finquest_r${round}_cinematic_seen`;

const noopSubscribe = () => () => undefined;

function readSeen(round: 2 | 3): boolean {
  try {
    if (new URLSearchParams(window.location.search).get("cinematic") === "false") return true;
    return window.localStorage.getItem(roundCinematicSeenKey(round)) === "true";
  } catch {
    return false;
  }
}

/**
 * Plays the round's entry visuals the first time a team enters Round 2 or Round 3,
 * from any enter button, then shows the workspace. Round 1 does the same in its page.
 */
export function RoundEntryCinematic({ round, children }: { round: 2 | 3; children: ReactNode }) {
  // null on the server: decide only in the browser, so the workspace never flashes first.
  const seenAtLoad = useSyncExternalStore<boolean | null>(noopSubscribe, () => readSeen(round), () => null);
  const [finished, setFinished] = useState(false);

  const complete = useCallback(() => {
    try {
      window.localStorage.setItem(roundCinematicSeenKey(round), "true");
    } catch {
      // Storage blocked: the visuals simply play again next time.
    }
    setFinished(true);
  }, [round]);

  if (seenAtLoad === null) {
    return <main className="state-screen" aria-busy="true"><div className="vault-loader" aria-hidden="true" /></main>;
  }
  if (!seenAtLoad && !finished) {
    return <RoundVisualStory round={round} onComplete={complete} />;
  }
  return <>{children}</>;
}
