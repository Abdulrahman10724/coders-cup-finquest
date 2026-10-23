"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { startScore, type Score, type ScoreMode } from "@/lib/score";

export type Cue = {
  at: number;
  kind: "title" | "line" | "whisper";
  text: string;
  who?: string;
  dur?: number;
};

export type Scene = {
  id: number;
  dur: number;
  img?: string;
  motion: "in" | "pan" | "push";
  tint: string;
  intensity: number;
  cues: Cue[];
  fx?: (local: number) => ReactNode;
};

export type RoundCard = {
  eyebrow: string;
  title: string;
  subtitle: string;
  button: string;
  hint: string;
  bg: string;
};

export type RoundEnd = {
  heading: string;
  sub: string;
  next?: { label: string; onClick?: () => void; href?: string };
};

export function Cinema({
  scenes,
  mode,
  card,
  end,
  onComplete,
  autoStart = false,
}: {
  scenes: Scene[];
  mode: ScoreMode;
  card: RoundCard;
  end: RoundEnd;
  onComplete?: () => void;
  autoStart?: boolean;
}) {
  const [phase, setPhase] = useState<"idle" | "play" | "end">(autoStart ? "play" : "idle");
  const [t, setT] = useState(0);
  const score = useRef<Score | null>(null);
  const TOTAL = scenes.reduce((a, s) => a + s.dur, 0);

  useEffect(() => {
    if (autoStart) {
      play();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== "play") return;
    const start = performance.now() - t * 1000;
    let raf = 0;
    const tick = () => {
      const now = (performance.now() - start) / 1000;
      if (now >= TOTAL) {
        setT(TOTAL);
        setPhase("end");
        return;
      }
      setT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, TOTAL, t]);

  let acc = 0;
  let idx = scenes.length - 1;
  for (let i = 0; i < scenes.length; i++) {
    if (t < acc + scenes[i]!.dur) {
      idx = i;
      break;
    }
    acc += scenes[i]!.dur;
    idx = i;
  }
  const scene = scenes[idx]!;
  const local = t - acc;
  const isLast = idx === scenes.length - 1;

  useEffect(() => {
    if (phase === "play") {
      score.current?.setScene(scene.id, scene.intensity);
    }
  }, [scene.id, scene.intensity, phase]);

  useEffect(() => {
    return () => {
      score.current?.stop();
    };
  }, []);

  const play = () => {
    score.current?.stop();
    score.current = startScore(mode);
    setT(0);
    setPhase("play");
  };

  const stop = () => {
    score.current?.stop();
    setPhase("end");
    if (onComplete) {
      onComplete();
    }
  };

  if (phase === "idle") {
    return <TitleCard card={card} onPlay={play} onSkip={onComplete} />;
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0d10] text-[#f5f1e8] font-serif select-none">
      {phase === "play" && <SceneView key={scene.id} scene={scene} local={local} isLast={isLast} />}
      {phase === "end" && <EndCard end={end} onReplay={play} onProceed={onComplete} />}

      {/* Cinematic letterbox bars */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[8vh] bg-[#0b0d10] z-20" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[8vh] bg-[#0b0d10] z-20" />

      {/* Timeline progress line */}
      {phase === "play" && (
        <div className="absolute inset-x-0 bottom-[3.5vh] mx-auto h-[2px] w-1/3 bg-[#d4af37]/20 z-30 overflow-hidden">
          <div
            className="h-full bg-[#d4af37] transition-all duration-100 ease-linear"
            style={{ width: `${(t / TOTAL) * 100}%` }}
          />
        </div>
      )}

      {/* Skip button */}
      {phase === "play" && (
        <button
          onClick={stop}
          className="absolute right-6 top-[2.5vh] z-30 font-display text-xs uppercase tracking-[0.3em] text-[#d4af37] hover:text-[#f5f1e8] border border-[#d4af37]/40 px-4 py-1.5 rounded transition-all bg-[#0b0d10]/60 backdrop-blur-sm cursor-pointer"
        >
          Skip Intro ⏭
        </button>
      )}
    </div>
  );
}

export function Dust() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
      {Array.from({ length: 36 }).map((_, i) => (
        <span
          key={i}
          className="absolute block rounded-full bg-[#d4af37]"
          style={{
            left: `${(i * 37) % 100}%`,
            bottom: `-${(i * 13) % 20}%`,
            width: 2 + (i % 3),
            height: 2 + (i % 3),
            animation: `rise ${14 + (i % 7) * 2}s linear ${-(i * 1.3)}s infinite`,
            filter: "blur(0.5px)",
          }}
        />
      ))}
    </div>
  );
}

function SceneView({ scene, local, isLast }: { scene: Scene; local: number; isLast: boolean }) {
  const style = { "--dur": `${scene.dur}s` } as CSSProperties;
  const fadeOut = isLast && local > scene.dur - 3.5;
  return (
    <div className="absolute inset-0">
      {scene.img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={scene.img}
          alt=""
          style={style}
          className={`absolute inset-0 h-full w-full object-cover ${
            scene.motion === "in" ? "anim-in" : scene.motion === "pan" ? "anim-pan" : "anim-push"
          }`}
        />
      )}
      <div className="absolute inset-0" style={{ background: scene.tint }} />
      <div className="absolute inset-0 vignette" />
      <Dust />
      {scene.fx?.(local)}
      {fadeOut && <div className="absolute inset-0 bg-[#0b0d10] transition-opacity duration-1000 opacity-100" />}
      {scene.cues.map((c, i) => (local >= c.at && local < c.at + (c.dur ?? 3) ? <CueView key={i} cue={c} /> : null))}
    </div>
  );
}

function CueView({ cue }: { cue: Cue }) {
  if (cue.kind === "title") {
    return (
      <div className="absolute inset-0 flex items-center justify-center px-6 z-10">
        <h1 className="anim-fade-up text-center font-display text-3xl uppercase tracking-[0.25em] text-[#d4af37] text-glow md:text-6xl drop-shadow-2xl">
          {cue.text}
        </h1>
      </div>
    );
  }
  return (
    <div className="absolute inset-x-0 bottom-[12vh] flex flex-col items-center px-6 text-center z-10">
      {cue.who && (
        <span className="font-display text-xs uppercase tracking-[0.4em] text-[#d4af37]/90 drop-shadow">
          {cue.who}
        </span>
      )}
      <p
        className={`mt-2 max-w-3xl text-xl text-[#f5f1e8] md:text-3xl drop-shadow-lg ${
          cue.kind === "whisper" ? "italic text-[#e8dcc2]/90" : "font-serif"
        }`}
      >
        “{cue.text}”
      </p>
    </div>
  );
}

/* ---- Shared cinematic FX pieces ---- */

export function StampText({
  local,
  text,
  at = 2,
  className = "",
}: {
  local: number;
  text: string;
  at?: number;
  className?: string;
}) {
  if (local <= at || local >= at + 1.6) return null;
  return <div className={`font-display text-[#c0392b] anim-flicker text-2xl font-bold tracking-widest ${className}`}>{text}</div>;
}

export function RowsFx({
  local,
  rows,
  left = "33%",
  top = "58%",
  rotate = -6,
}: {
  local: number;
  rows: string[];
  left?: string;
  top?: string;
  rotate?: number;
}) {
  return (
    <div
      className="absolute w-[30vw] space-y-1 text-base text-[#1a1713] font-mono z-10"
      style={{ left, top, transform: `rotate(${rotate}deg)` }}
    >
      {rows.map(
        (r, i) =>
          local > 3.5 + i * 1.1 && (
            <div
              key={i}
              className={`transition-opacity duration-700 ${
                i >= rows.length - 2 ? "anim-scramble text-[#c0392b] font-bold" : "opacity-90"
              }`}
            >
              {r}
            </div>
          )
      )}
    </div>
  );
}

export function TrailFx({ local, text, className = "" }: { local: number; text: string; className?: string }) {
  if (local <= 6.5) return null;
  return (
    <div className={`absolute left-[36%] top-[50%] font-serif text-xl italic text-[#1a1713]/90 anim-scramble z-10 ${className}`}>
      {text}
    </div>
  );
}

export function RedGlow({ className = "" }: { className?: string }) {
  return (
    <div
      className={`absolute right-[8%] top-[40%] h-[30vh] w-[16vw] rounded-full anim-red z-10 ${className}`}
      style={{ background: "radial-gradient(circle, rgba(192, 57, 43, 0.7) 0%, transparent 70%)", filter: "blur(18px)" }}
    />
  );
}

export function GreenGlow() {
  return (
    <div
      className="absolute left-1/2 top-1/2 h-[40vh] w-[26vw] -translate-x-1/2 -translate-y-1/2 rounded-full anim-red z-10"
      style={{ background: "radial-gradient(circle, rgba(46, 125, 50, 0.7) 0%, transparent 70%)", filter: "blur(22px)" }}
    />
  );
}

export function MissionParchment({
  local,
  lines,
  stamp = "G",
}: {
  local: number;
  lines: { at: number; text: string; kind: "small" | "round" | "big" | "body" }[];
  stamp?: string;
}) {
  return (
    <div className="absolute inset-0 flex items-center justify-center z-10">
      <div className="absolute inset-0 opacity-25 blur-md anim-scramble font-mono text-xs leading-6 text-[#98a092]">
        {Array.from({ length: 24 }).map((_, i) => (
          <div key={i}>{`TX-${(i * 7919) % 99999} · Vault ${(i * 131) % 999} · ${(i * 373) % 9999} G · ██████`}</div>
        ))}
      </div>
      <div
        className="relative w-[min(640px,88vw)] rounded bg-[#ede2cb] px-10 py-12 text-center text-[#1a1713] anim-unroll shadow-2xl border border-[#b8a786]"
        style={{ backgroundImage: "radial-gradient(ellipse at center, transparent 40%, rgba(184, 167, 134, 0.35) 100%)" }}
      >
        <div className="absolute -right-5 -top-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#c0392b] font-display text-3xl text-[#ede2cb] anim-stamp shadow-lg">
          {stamp}
        </div>
        {lines.map(
          (l, i) =>
            local > l.at && (
              <p
                key={i}
                className={`anim-fade-up font-display uppercase ${
                  l.kind === "big"
                    ? "text-3xl tracking-[0.15em] text-[#1a1713] font-bold"
                    : l.kind === "body"
                    ? "mt-5 font-serif text-xl normal-case italic text-[#292a23]"
                    : l.kind === "round"
                    ? "mt-4 text-base tracking-[0.35em] text-[#8a7045]"
                    : "text-sm tracking-[0.35em] text-[#45463c]"
                }`}
              >
                {l.text}
              </p>
            )
        )}
      </div>
    </div>
  );
}

export function FinaleText({
  local,
  text,
  sub,
  at = 4.5,
  subAt = 6,
}: {
  local: number;
  text: string;
  sub: string;
  at?: number;
  subAt?: number;
}) {
  if (local < at) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center z-10 px-6">
      <h2 className="anim-fade-up font-display text-4xl uppercase tracking-[0.3em] text-[#d4af37] text-glow md:text-6xl">
        {text}
      </h2>
      {local > subAt && <p className="anim-fade-up font-serif text-2xl italic text-[#f5f1e8]/90">{sub}</p>}
    </div>
  );
}

/* ---- Screen Cards ---- */

function TitleCard({
  card,
  onPlay,
  onSkip,
}: {
  card: RoundCard;
  onPlay: () => void;
  onSkip?: () => void;
}) {
  return (
    <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#0b0d10] text-[#f5f1e8]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.bg} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
      <div className="absolute inset-0 vignette" />
      <Dust />
      <div className="relative text-center px-6 max-w-3xl z-10">
        <p className="font-display text-xs uppercase tracking-[0.5em] text-[#d4af37]">{card.eyebrow}</p>
        <div className="mx-auto my-5 h-px w-36 bg-gradient-to-r from-transparent via-[#d4af37]/70 to-transparent" />
        <h1 className="font-display text-4xl uppercase tracking-[0.2em] text-[#f5f1e8] text-glow md:text-7xl">
          {card.title}
        </h1>
        <p className="mt-4 font-serif text-2xl italic text-[#e8dcc2]/90">{card.subtitle}</p>
        <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={onPlay}
            className="border border-[#d4af37] bg-[#d4af37]/15 hover:bg-[#d4af37] hover:text-[#0b0d10] px-10 py-3.5 font-display text-sm uppercase tracking-[0.35em] text-[#d4af37] transition-all rounded backdrop-blur-sm cursor-pointer shadow-lg"
          >
            ▶ {card.button}
          </button>
          {onSkip && (
            <button
              onClick={onSkip}
              className="px-6 py-3 font-display text-xs uppercase tracking-[0.3em] text-[#98a092] hover:text-[#f5f1e8] transition-colors cursor-pointer"
            >
              Skip to Investigation →
            </button>
          )}
        </div>
        <p className="mt-6 text-xs text-[#98a092] tracking-wider font-mono">{card.hint}</p>
        <div className="mt-6">
          <Link
            href="/"
            className="font-display text-xs uppercase tracking-[0.3em] text-[#98a092]/80 hover:text-[#d4af37] transition-colors"
          >
            ← Return to Bank Entrance
          </Link>
        </div>
      </div>
    </main>
  );
}

function EndCard({
  end,
  onReplay,
  onProceed,
}: {
  end: RoundEnd;
  onReplay: () => void;
  onProceed?: () => void;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center z-10 bg-[#0b0d10]/80 backdrop-blur-md">
      <h2 className="anim-fade-up font-display text-4xl uppercase tracking-[0.3em] text-[#d4af37] text-glow md:text-6xl">
        {end.heading}
      </h2>
      <p className="font-serif text-2xl italic text-[#f5f1e8]/90 max-w-xl">{end.sub}</p>
      <div className="mt-8 flex flex-col sm:flex-row items-center gap-4">
        {onProceed && (
          <button
            onClick={onProceed}
            className="border border-[#d4af37] bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] px-8 py-3.5 font-display text-xs uppercase tracking-[0.35em] font-semibold transition-all rounded cursor-pointer shadow-lg"
          >
            Enter Investigation Workspace →
          </button>
        )}
        {end.next && end.next.href && (
          <Link
            href={end.next.href}
            className="border border-[#d4af37]/60 px-8 py-3.5 font-display text-xs uppercase tracking-[0.35em] text-[#d4af37] hover:bg-[#d4af37]/20 transition-all rounded"
          >
            {end.next.label}
          </Link>
        )}
        <button
          onClick={onReplay}
          className="font-display text-xs uppercase tracking-[0.35em] text-[#98a092] hover:text-[#f5f1e8] transition-colors px-4 py-2 cursor-pointer"
        >
          ↺ Replay Cinematic
        </button>
      </div>
      <Link
        href="/"
        className="mt-4 font-display text-xs uppercase tracking-[0.3em] text-[#98a092]/70 hover:text-[#d4af37] transition-colors"
      >
        ← Bank Entrance
      </Link>
    </div>
  );
}
