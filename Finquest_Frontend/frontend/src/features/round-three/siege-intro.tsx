"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useReducedMotion } from "motion/react";
import type { CrisisState } from "@/types/api";

const scenes = [
  ["The Aftermath", "The lending ledger closes. Deep beneath the bank, every promise becomes exposure."],
  ["The Bells Begin", "Withdrawal bells sound through the marble hall. Depositors are demanding their gold."],
  ["The Vaults Awaken", "Enchanted channels illuminate. Restricted reserves remain sealed by law and spell."],
  ["The Siege", "Every payment, recovery, sale and ward now competes for the same finite liquidity."],
  ["The Command", "Stabilize Gringotts. Preserve the ledger. The living vault awaits your orders."],
] as const;

export function SiegeIntro({ state, onComplete }: { state: CrisisState; onComplete: () => void }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0); const [muted, setMuted] = useState(true);
  const generation = useRef(0); const complete = useRef(false);
  const finish = useCallback(() => { if (complete.current) return; complete.current = true; generation.current += 1; onComplete(); }, [onComplete]);
  const move = useCallback((next: number) => { if (next < 0 || next >= scenes.length) return; generation.current += 1; setIndex(next); }, []);
  useEffect(() => {
    if (reduced) return;
    const token = generation.current;
    const timer = window.setTimeout(() => {
      if (generation.current !== token) return;
      if (index === scenes.length - 1) finish(); else setIndex((value) => value + 1);
    }, 6200);
    return () => window.clearTimeout(timer);
  }, [finish, index, reduced]);
  useEffect(() => () => { generation.current += 1; }, []);
  const replay = () => { complete.current = false; move(0); };
  return <section className={`siege-intro siege-scene-${index + 1}`} aria-label="Siege of Gringotts introduction">
    <div className="siege-intro-architecture" aria-hidden="true"><i/><i/><i/><span className="siege-vault-door"/><span className="siege-warning-light"/></div>
    <header><span>Round III · Scene {index + 1} of {scenes.length}</span><div><button onClick={() => setMuted((value) => !value)} aria-label={muted ? "Enable atmospheric audio" : "Mute atmospheric audio"}>{muted ? <VolumeX/> : <Volume2/>}</button><button onClick={replay}><RotateCcw/> Replay</button><button onClick={finish}>Skip <SkipForward/></button></div></header>
    <main key={index}><p className="eyebrow">Siege of Gringotts · The Living Vault</p><h1>{scenes[index][0]}</h1><p>{scenes[index][1]}</p>{index === 0 ? <small>Inherited liquidity: {state.available_liquidity} · Ruleset {state.round3_ruleset_version}</small> : null}</main>
    <footer><button disabled={index === 0} onClick={() => move(index - 1)}><ArrowLeft/> Back</button><div>{scenes.map(([title], item) => <button key={title} aria-label={`Go to scene ${item + 1}`} aria-current={index === item ? "step" : undefined} onClick={() => move(item)}/>)}</div><button onClick={() => index === scenes.length - 1 ? finish() : move(index + 1)}>{index === scenes.length - 1 ? "Enter the bank" : "Next"}<ArrowRight/></button></footer>
  </section>;
}
