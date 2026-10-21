import { useEffect, useRef, useState, type CSSProperties } from "react";
import bank from "@/assets/bank.jpg";
import ledger from "@/assets/ledger.jpg";
import vaults from "@/assets/vaults.jpg";
import records from "@/assets/records.jpg";
import { startScore, type Score } from "@/lib/score";

const unsplash = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1920&q=80`;
export const TUNNEL = unsplash("photo-1766934697091-9c2c803b05d6");
export const LIBRARY = unsplash("photo-1728506972831-193841eb2961");
export const CASTLE = unsplash("photo-1789297938579-67d37892df96");

type Cue = { at: number; kind: "title" | "line" | "whisper" | "narrator"; text: string; who?: string; eyebrow?: string; dur?: number };
type Scene = { id: number; dur: number; img?: string; motion: "in" | "pan" | "push"; tint: string; intensity: number; cues: Cue[]; fx?: string };

// Every scene uses its own image — no repeats across the sequence.
const SCENES: Scene[] = [
  { id: 1, dur: 10, img: bank, motion: "in", tint: "rgb(8 12 24 / 0.35)", intensity: 0.2, cues: [
    { at: 1.5, kind: "title", eyebrow: "Diagon Alley · London · Midnight", text: "Gringotts Wizarding Bank", dur: 3 },
    { at: 5, kind: "title", eyebrow: "A FinTech Investigation", text: "Finquest", dur: 2.6 },
    { at: 7.8, kind: "title", eyebrow: "Round I", text: "The Cursed Ledger", dur: 2.2 },
  ] },
  { id: 2, dur: 12, img: ledger, motion: "push", tint: "rgb(10 20 16 / 0.3)", intensity: 0.35, fx: "ledger", cues: [
    { at: 1, kind: "narrator", text: "Seven vaults. Seven ledgers. Not one of them agrees.", dur: 4.5 },
  ] },
  { id: 3, dur: 10, img: vaults, motion: "pan", tint: "rgb(4 10 18 / 0.4)", intensity: 0.5, fx: "vault-red", cues: [
    { at: 1.5, kind: "narrator", text: "Far beneath London, a vault that should be empty begins to glow.", dur: 5 },
  ] },
  { id: 4, dur: 12, img: records, motion: "push", tint: "rgb(16 10 4 / 0.3)", intensity: 0.65, fx: "trail", cues: [
    { at: 8.4, kind: "whisper", who: "Hermione Granger", text: "That's not possible…", dur: 3.2 },
  ] },
  { id: 5, dur: 14, img: TUNNEL, motion: "in", tint: "rgb(12 8 4 / 0.45)", intensity: 0.55, cues: [
    { at: 1, kind: "line", who: "Griphook", text: "Seven vaults have reported discrepancies.", dur: 3.2 },
    { at: 4.5, kind: "line", who: "Griphook", text: "Someone has been moving gold through records that do not add up.", dur: 3.5 },
    { at: 8.2, kind: "line", who: "Harry Potter", text: "Do you know who's behind it?", dur: 2.1 },
    { at: 10.4, kind: "line", who: "Griphook", text: "No. But I know this —", dur: 1.5 },
    { at: 12, kind: "line", who: "Griphook", text: "If the records cannot be trusted, neither can the trail they reveal.", dur: 2 },
  ] },
  { id: 6, dur: 10, img: LIBRARY, motion: "push", tint: "rgb(6 6 14 / 0.5)", intensity: 0.8, cues: [
    { at: 1.6, kind: "line", who: "Albus Dumbledore", text: "Then we must begin with the records.", dur: 3.4 },
    { at: 5.6, kind: "line", who: "Albus Dumbledore", text: "Find the truth hidden among the numbers.", dur: 4.2 },
  ] },
  { id: 7, dur: 9, motion: "in", tint: "transparent", intensity: 0.7, fx: "parchment", cues: [] },
  { id: 8, dur: 9, img: CASTLE, motion: "push", tint: "rgb(3 4 8 / 0.5)", intensity: 0.9, fx: "final", cues: [] },
];
const TOTAL = SCENES.reduce((a, s) => a + s.dur, 0);

export default function Cinematic({ onFinish }: { onFinish: () => void }) {
  const [phase, setPhase] = useState<"idle" | "play" | "end">("idle");
  const [t, setT] = useState(0);
  const score = useRef<Score | null>(null);

  useEffect(() => {
    if (phase !== "play") return;
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const now = (performance.now() - start) / 1000;
      if (now >= TOTAL) { setT(TOTAL); setPhase("end"); return; }
      setT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  let acc = 0;
  let idx = SCENES.length - 1;
  for (let i = 0; i < SCENES.length; i++) {
    if (t < acc + SCENES[i]!.dur) { idx = i; break; }
    acc += SCENES[i]!.dur;
  }
  if (idx === SCENES.length - 1 && t >= TOTAL) acc = TOTAL - SCENES[idx]!.dur;
  const scene = SCENES[idx]!;
  const local = t - acc;

  useEffect(() => { score.current?.setScene(scene.id, scene.intensity); }, [scene.id, scene.intensity]);
  useEffect(() => () => score.current?.stop(), []);

  const play = () => { score.current?.stop(); score.current = startScore(); setT(0); setPhase("play"); };
  const finish = () => { score.current?.stop(); score.current = null; onFinish(); };

  if (phase === "idle") return <TitleCard onPlay={play} onSkip={finish} />;

  return (
    <main className="grain relative h-screen w-screen overflow-hidden bg-soot">
      {phase === "play" && <SceneView key={scene.id} scene={scene} local={local} />}
      {phase === "end" && <EndCard onReplay={play} onContinue={finish} />}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[8vh] bg-soot" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[8vh] bg-soot" />
      {phase === "play" && (
        <>
          <div className="absolute inset-x-0 bottom-[3.6vh] z-30 mx-auto h-px w-1/3 bg-parchment/15">
            <div className="h-full bg-galleon" style={{ width: `${(t / TOTAL) * 100}%` }} />
          </div>
          <button onClick={finish} className="absolute right-6 top-[2.4vh] z-30 font-label text-sm tracking-[0.3em] text-parchment-dim transition hover:text-galleon-light">
            Skip intro →
          </button>
          <span className="absolute left-6 top-[2.4vh] z-30 font-label text-sm tracking-[0.3em] text-parchment-dim/70">
            Scene {scene.id} / {SCENES.length}
          </span>
        </>
      )}
    </main>
  );
}

function Dust() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 36 }).map((_, i) => (
        <span key={i} className="anim-rise absolute block rounded-full bg-galleon-light"
          style={{ left: `${(i * 37) % 100}%`, bottom: `-${(i * 13) % 20}%`, width: 1.5 + (i % 3), height: 1.5 + (i % 3),
            animationDuration: `${14 + (i % 7) * 2}s`, animationDelay: `${-(i * 1.3)}s`, filter: "blur(0.6px)" }} />
      ))}
    </div>
  );
}

function SceneView({ scene, local }: { scene: Scene; local: number }) {
  const style = { "--dur": `${scene.dur}s` } as CSSProperties;
  const motion = scene.motion === "in" ? "anim-in" : scene.motion === "pan" ? "anim-pan" : "anim-push";
  const activeCues = scene.cues.filter((c) => local >= c.at && local < c.at + (c.dur ?? 3));
  return (
    <div className="fade-in absolute inset-0">
      {scene.img && (
        <img src={scene.img} alt="" style={style}
          className={`absolute inset-0 h-full w-full object-cover ${motion} ${scene.fx === "final" && local > 3 ? "anim-flicker" : ""}`} />
      )}
      {!scene.img && <div className="absolute inset-0 bg-umber" />}
      <div className="absolute inset-0" style={{ background: scene.tint }} />
      <div className="vignette absolute inset-0" />
      <Dust />

      {scene.fx === "ledger" && <LedgerFx local={local} />}
      {scene.fx === "vault-red" && (
        <div className="anim-red absolute right-[8%] top-[36%] h-[34vh] w-[18vw] rounded-full"
          style={{ background: "radial-gradient(circle, var(--color-ember) 0%, transparent 70%)", filter: "blur(18px)" }} />
      )}
      {scene.fx === "trail" && local > 2 && <TrailFx local={local} />}
      {scene.fx === "parchment" && <Parchment local={local} />}
      {scene.fx === "final" && local > 5.5 && <div className="fade-in absolute inset-0 bg-soot/85" />}
      {scene.fx === "final" && local > 6 && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 px-6 text-center">
          <h2 className="anim-fade-up font-display text-5xl text-galleon-light text-glow md:text-7xl">Round I Begins.</h2>
          {local > 7.1 && <p className="anim-fade-up font-fell text-2xl italic text-parchment md:text-3xl">Your first mission awaits.</p>}
        </div>
      )}

      {activeCues.map((c) => <CueView key={c.text} cue={c} />)}
      {scene.id === 3 && local > 4 && local < 4.6 && <div className="absolute inset-0 bg-ember/10" />}
    </div>
  );
}

function CueView({ cue }: { cue: Cue }) {
  if (cue.kind === "title")
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center px-6">
        <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 60% 40% at center, rgb(5 4 3 / 0.7), transparent 75%)" }} />
        <div className="relative text-center">
          {cue.eyebrow && <p className="anim-fade-up font-label text-sm tracking-[0.45em] text-galleon md:text-base">{cue.eyebrow}</p>}
          <div className="anim-fade-up gilt-rule mx-auto my-5 w-40" />
          <h1 className="anim-fade-up font-display text-5xl leading-none text-parchment text-glow md:text-8xl">{cue.text}</h1>
        </div>
      </div>
    );

  // Subtitles sit on a solid scrim so they read over any image.
  return (
    <div className="fade-in absolute inset-x-0 bottom-[8vh] z-10 flex flex-col items-center bg-gradient-to-t from-soot via-soot/80 to-transparent px-6 pb-[5vh] pt-24 text-center">
      {cue.who && (
        <span className="font-label text-sm tracking-[0.35em] text-galleon md:text-base">{cue.who}</span>
      )}
      <p className={`mt-3 max-w-3xl text-legible text-[clamp(1.35rem,2.6vw,2.1rem)] leading-snug text-parchment ${cue.kind === "narrator" ? "font-fell italic text-parchment/90" : cue.kind === "whisper" ? "font-body font-light italic" : "font-body"}`}>
        {cue.kind === "narrator" ? cue.text : `“${cue.text}”`}
      </p>
    </div>
  );
}

function LedgerFx({ local }: { local: number }) {
  const rows = [
    { v: "Vault 312", g: "4,120 G", bad: false },
    { v: "Vault 687", g: "1,950 G", bad: false },
    { v: "Vault 687", g: "1,950 G", bad: true, note: "duplicate" },
    { v: "Vault ———", g: "—— G", bad: true, note: "missing" },
    { v: "Vault 711", g: "−8,400 G", bad: true, note: "impossible" },
  ];
  if (local < 5) return null;
  return (
    <div className="anim-fade-up absolute right-[8%] top-[16%] z-10 w-[min(380px,80vw)] rotate-[-2deg] parchment-bg p-6 text-ink shadow-2xl shadow-black/60">
      <p className="font-label text-xs tracking-[0.35em] text-ink/70">Gringotts · Ledger Folio VII</p>
      <div className="my-3 h-px bg-ink/30" />
      <ul className="space-y-2 font-fell text-lg">
        {rows.map((r, i) => local > 5.4 + i * 0.9 && (
          <li key={i} className="fade-in flex items-baseline justify-between gap-4">
            <span className={r.bad ? "anim-strike text-oxblood" : ""}>{r.v}</span>
            <span className="flex items-baseline gap-2">
              {r.bad && <span className="font-label text-[10px] tracking-widest text-ember">{r.note}</span>}
              <span className={`tabular-nums ${r.bad ? "text-oxblood" : ""}`}>{r.g}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrailFx({ local }: { local: number }) {
  const hops = ["Vault 713", "Knockturn Trust", "3,1—— G", "M———— Holdings"];
  return (
    <div className="absolute inset-x-0 top-[22%] z-10 flex justify-center px-6">
      <div className="fade-in flex flex-wrap items-center justify-center gap-3 border border-galleon/30 bg-soot/75 px-6 py-4 backdrop-blur-sm">
        {hops.map((h, i) => local > 2.5 + i * 1.3 && (
          <span key={h} className="anim-fade-up flex items-center gap-3">
            {i > 0 && <span className="text-galleon">→</span>}
            <span className={`font-fell text-xl md:text-2xl ${i === hops.length - 1 ? "text-ember anim-flicker" : "text-parchment"}`}>{h}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Parchment({ local }: { local: number }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center">
      <div className="relative w-[min(620px,86vw)] parchment-bg anim-unroll px-10 py-14 text-center text-ink shadow-2xl shadow-black/70">
        <div className="anim-stamp absolute -right-6 -top-6 flex h-24 w-24 items-center justify-center rounded-full bg-oxblood font-display text-4xl text-parchment shadow-lg ring-4 ring-oxblood/40">G</div>
        {local > 1.4 && <p className="anim-fade-up font-label text-base tracking-[0.35em] text-ink/80">By Order of the Goblins</p>}
        {local > 2.6 && <p className="anim-fade-up mt-4 font-display text-3xl md:text-4xl">Gringotts Needs Investigators</p>}
        {local > 3.8 && <div className="anim-fade-up mx-auto my-6 h-px w-32 bg-ink/40" />}
        {local > 4.2 && <p className="anim-fade-up font-label text-lg tracking-[0.3em] text-oxblood">Round I · The Cursed Ledger</p>}
        {local > 5.8 && <p className="anim-fade-up mt-6 font-fell text-2xl italic">The trail begins with the numbers.</p>}
      </div>
    </div>
  );
}

function TitleCard({ onPlay, onSkip }: { onPlay: () => void; onSkip: () => void }) {
  return (
    <main className="grain relative flex h-screen w-screen items-center justify-center overflow-hidden bg-soot">
      <img src={vaults} alt="Seven vault doors in a dark corridor" className="absolute inset-0 h-full w-full object-cover opacity-35" />
      <div className="vignette absolute inset-0" />
      <Dust />
      <div className="relative px-6 text-center">
        <p className="font-label text-sm tracking-[0.5em] text-galleon">A FinTech Investigation</p>
        <div className="gilt-rule mx-auto my-6 w-56" />
        <h1 className="font-display text-5xl leading-none text-parchment text-glow md:text-8xl">Finquest</h1>
        <p className="mt-5 font-fell text-2xl italic text-parchment/85 md:text-3xl">The Secret of the Seven Vaults</p>
        <button onClick={onPlay} className="group mt-14 border border-galleon/70 bg-soot/40 px-10 py-4 font-label text-base tracking-[0.35em] text-galleon-light backdrop-blur-sm transition hover:bg-galleon hover:text-soot">
          Begin the Chronicle
        </button>
        <p className="mt-6 font-body text-sm text-parchment-dim">Sound on · about 86 seconds</p>
        <button onClick={onSkip} className="mt-3 font-label text-xs tracking-[0.3em] text-parchment-dim/70 underline-offset-4 transition hover:text-galleon-light hover:underline">
          Skip to the story
        </button>
      </div>
    </main>
  );
}

function EndCard({ onReplay, onContinue }: { onReplay: () => void; onContinue: () => void }) {
  useEffect(() => { const id = window.setTimeout(onContinue, 6000); return () => window.clearTimeout(id); }, [onContinue]);
  return (
    <div className="fade-in-slow absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 px-6 text-center">
      <h2 className="font-display text-5xl text-galleon-light text-glow md:text-7xl">Round I Begins.</h2>
      <p className="font-fell text-2xl italic text-parchment md:text-3xl">Your first mission awaits.</p>
      <button onClick={onContinue} className="mt-10 border border-galleon/70 px-8 py-3 font-label text-sm tracking-[0.35em] text-galleon-light transition hover:bg-galleon hover:text-soot">
        Read the full chronicle
      </button>
      <button onClick={onReplay} className="font-label text-xs tracking-[0.35em] text-parchment-dim transition hover:text-galleon-light">↺ Replay intro</button>
    </div>
  );
}
