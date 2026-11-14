"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, SkipForward, Volume2 } from "lucide-react";
import { useReducedMotion } from "motion/react";
import type { RoundTwoScenario } from "@/types/api";

const SCENES = [
  { title: "The Summons", image: "/assets/r2-hall.jpg", duration: 7000 },
  { title: "The Treasury Crisis", image: "/assets/r2-parchment.jpg", duration: 8000 },
  { title: "The Loan Applicants", image: "/assets/r2-goblin.jpg", duration: 9000 },
  { title: "The Investigator's Duty", image: "/assets/r2-shadow.jpg", duration: 8000 },
  { title: "Enter the Treasury", image: "/assets/r2-hall.jpg", duration: 7000 },
] as const;

export function RoundTwoCinematic({ scenario, onComplete }: { scenario: RoundTwoScenario; onComplete: () => void }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0); const [epoch, setEpoch] = useState(0);
  const generation = useRef(0); const locked = useRef(false); const completed = useRef(false); const completeRef = useRef(onComplete); const unlockTimer = useRef<number | undefined>(undefined);
  useEffect(() => { completeRef.current = onComplete; }, [onComplete]);
  const finish = useCallback(() => { if (completed.current) return; completed.current = true; generation.current += 1; completeRef.current(); }, []);
  const move = useCallback((next: number) => { if (locked.current || next < 0 || next >= SCENES.length) return; locked.current = true; generation.current += 1; completed.current = false; setIndex(next); setEpoch((value) => value + 1); window.clearTimeout(unlockTimer.current); unlockTimer.current = window.setTimeout(() => { locked.current = false; }, 180); }, []);
  useEffect(() => {
    if (reduceMotion) return;
    const current = generation.current;
    const timer = window.setTimeout(() => {
      if (generation.current !== current) return;
      if (index === SCENES.length - 1) finish(); else { generation.current += 1; setIndex((value) => value + 1); setEpoch((value) => value + 1); }
    }, SCENES[index].duration);
    return () => window.clearTimeout(timer);
  }, [epoch, finish, index, reduceMotion]);
  useEffect(() => () => { generation.current += 1; window.clearTimeout(unlockTimer.current); }, []);
  const replay = () => { locked.current = false; move(0); };

  const scene = SCENES[index];
  const applicantNames = scenario.borrowers.map((borrower) => borrower.name);
  const totalRequested = scenario.borrowers.map((borrower) => `${borrower.requested_amount} ${scenario.currency_unit}`).join(" · ");
  const copy = [
    <>Gringotts has called your team below the public banking hall. A lending decision must be made before the vault is sealed.</>,
    <>The authorized treasury contains <strong>{scenario.treasury_amount} {scenario.currency_unit}</strong>. Its reserve requirement is {scenario.reserve_requirement} {scenario.currency_unit}; every allocation will be checked against ruleset {scenario.ruleset_version}.</>,
    <><strong>{scenario.borrowers.length} released applications</strong> await review: {applicantNames.join(", ") || "none released"}. Their requests total ledger entries of {totalRequested || "none"}.</>,
    <>Compare only released evidence. Record uncertainty honestly. No instrument may invent risk, intent, or a future outcome.</>,
    <>The investigation desk is ready. Examine the records, preserve your reasoning, and seal one backend-validated loan contract.</>,
  ][index];
  return <div className="round-two-cinematic">
    <Image key={scene.image} src={scene.image} alt="" fill priority sizes="100vw" className="round-two-cinematic-image"/>
    <div className="round-two-cinematic-vignette"/>
    <header><span>Round II · Scene {index + 1} of {SCENES.length}</span><div><button onClick={replay}><RotateCcw aria-hidden="true"/> Replay</button><button onClick={finish}>Skip to workspace <SkipForward aria-hidden="true"/></button></div></header>
    <main key={epoch}><span className="eyebrow">The Dark Lord&apos;s Treasury</span><h1>{scene.title}</h1><p>{copy}</p>{index === 4 ? <div className="cinematic-seal"><Volume2 aria-hidden="true"/> Authorized for {scenario.currency_unit}-denominated review</div> : null}</main>
    <footer><button disabled={index === 0} onClick={() => move(index - 1)}><ArrowLeft aria-hidden="true"/> Back</button><div>{SCENES.map((item, itemIndex) => <button key={item.title} aria-label={`Go to scene ${itemIndex + 1}`} aria-current={index === itemIndex ? "step" : undefined} onClick={() => move(itemIndex)}/>)}</div><button onClick={() => index === SCENES.length - 1 ? finish() : move(index + 1)}>{index === SCENES.length - 1 ? "Enter treasury" : "Next"}<ArrowRight aria-hidden="true"/></button></footer>
  </div>;
}
