"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CandleLight } from "@/components/entry/CandleLight";
import { GoldDust } from "@/components/entry/GoldDust";
import { useOptionalCompetition } from "@/features/competition/competition-provider";
import { useOfficialClock } from "@/features/competition/official-clock";
import "@/styles/welcome-redesign.css";
import "@/styles/waiting-room.css";

const WELCOME_DEADLINE_KEY = "finquest-welcome-deadline";
/** If the clock cannot be read (network), stop holding the page after this long. */
const CLOCK_WAIT_LIMIT_MS = 4_000;

const VAULTS = [
  { numeral: "I", title: "The Cursed Ledger", teaser: "Someone has been writing in the bank's books. Bring Python, patience and a sharp eye." },
  { numeral: "II", title: "The Lending Challenge", teaser: "Six petitioners, one treasury. Not every story is what it seems." },
  { numeral: "III", title: "The Living Vault", teaser: "A crisis strikes. Recover what you can, and sell only what you must." },
];

const RULES = [
  { mark: "⏳", text: "One clock runs for the whole competition, across all three vaults." },
  { mark: "🗝", text: "Vaults open in order. Seal one to reach the next; a sealed vault never reopens." },
  { mark: "📜", text: "Round 1 answers stay on this laptop until you seal them. Keep this browser open." },
  { mark: "⚖", text: "Trust evidence, not stories. Every figure you need is somewhere in the vault." },
  { mark: "🛡", text: "One laptop per team. No outside help: the goblins are watching." },
  { mark: "🔔", text: "At 00:00 everything you have done is submitted automatically." },
];

const PROVERBS = [
  "A ledger that balances too neatly is hiding something.",
  "Gold remembers every hand that touched it.",
  "Lend to the plan, not to the smile.",
  "Read the numbers twice; sign once.",
  "In Gringotts, patience is also a currency.",
];

function useRotatingIndex(length: number, everyMs: number) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % length), everyMs);
    return () => window.clearInterval(timer);
  }, [length, everyMs]);
  return index;
}

export function WaitingRoom({ teamName }: { teamName?: string }) {
  const proverb = useRotatingIndex(PROVERBS.length, 6_500);
  const [flipped, setFlipped] = useState<number | null>(null);

  return (
    <main className="wr-root" aria-labelledby="wr-title">
      <div className="wr-backdrop" aria-hidden="true" />
      <CandleLight intensity={0.8} />
      <GoldDust count={12} />

      <header className="wr-top">
        <span className="wr-brand">FinQuest · Gringotts</span>
        {teamName ? <span className="wr-team">{teamName}</span> : null}
      </header>

      <section className="wr-hero">
        <div className="wr-dial" aria-hidden="true">
          <div className="wr-dial-ring" />
          <div className="wr-dial-ring wr-dial-ring-inner" />
          <div className="wr-dial-core">⚜</div>
        </div>
        <p className="wr-eyebrow">The vault doors are sealed</p>
        <h1 id="wr-title" className="wr-title">The competition begins soon</h1>
        <p className="wr-sub">
          You are signed in. When the organizers start the clock, this page opens by itself —
          no need to refresh.
        </p>
        <p className="wr-status" role="status">
          <span className="wr-pulse" aria-hidden="true" /> Waiting for the clock to start
        </p>
      </section>

      <section className="wr-vaults" aria-label="The three vaults">
        {VAULTS.map((vault, index) => (
          <button
            key={vault.numeral}
            type="button"
            className={`wr-vault ${flipped === index ? "is-flipped" : ""}`}
            onClick={() => setFlipped((value) => (value === index ? null : index))}
            aria-pressed={flipped === index}
            aria-label={`Vault ${vault.numeral}: ${vault.title}. ${vault.teaser}`}
          >
            <span className="wr-vault-inner">
              <span className="wr-vault-face">
                <span className="wr-vault-numeral">{vault.numeral}</span>
                <span className="wr-vault-title">{vault.title}</span>
                <span className="wr-vault-hint">Tap to peek</span>
              </span>
              <span className="wr-vault-face wr-vault-back">{vault.teaser}</span>
            </span>
          </button>
        ))}
      </section>

      <section className="wr-rules" aria-labelledby="wr-rules-title">
        <h2 id="wr-rules-title">Rules of the Vault</h2>
        <ul>
          {RULES.map((rule) => (
            <li key={rule.text}>
              <span className="wr-rule-mark" aria-hidden="true">{rule.mark}</span>
              <span>{rule.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="wr-proverb" aria-live="polite">
        <span key={proverb}>“{PROVERBS[proverb]}” <em>— goblin proverb</em></span>
      </footer>
    </main>
  );
}

/**
 * Before the admin starts the competition clock, every team page shows the waiting room.
 * When the clock starts (seen within ~5 s), the team goes to the welcome animation and on
 * from there. After the start, nobody sees the waiting room.
 */
export function WaitingRoomGate({ children }: { children: ReactNode }) {
  const clock = useOfficialClock();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const competition = useOptionalCompetition();
  const [gaveUpWaiting, setGaveUpWaiting] = useState(false);
  const waitedRef = useRef(false);

  const notStarted = clock.state === "locked" && clock.deadline === null;
  const loading = clock.state === "loading" && !gaveUpWaiting;

  useEffect(() => {
    if (clock.state !== "loading") return;
    const timer = window.setTimeout(() => setGaveUpWaiting(true), CLOCK_WAIT_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [clock.state]);

  useEffect(() => {
    if (notStarted) {
      waitedRef.current = true;
      return;
    }
    if (!waitedRef.current || clock.state === "loading") return;
    // The clock just started while this team was waiting: play the welcome animation.
    waitedRef.current = false;
    try {
      sessionStorage.removeItem(WELCOME_DEADLINE_KEY);
    } catch {
      // Storage blocked: the welcome screen still plays from its own timer.
    }
    if (pathname !== "/welcome") router.replace("/welcome");
  }, [notStarted, clock.state, pathname, router]);

  if (loading) {
    return <main className="wr-root wr-root-loading" aria-busy="true"><div className="wr-backdrop" aria-hidden="true" /></main>;
  }
  if (notStarted) return <WaitingRoom teamName={competition?.me?.team?.name} />;
  return <>{children}</>;
}
