export type Score = { setScene: (id: number, intensity: number) => void; stop: () => void };

/** Procedural ambient score: a D-minor drone, a breathing filter, distant bells and a heartbeat that grows with intensity. */
export function startScore(): Score {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.45, ctx.currentTime + 4);
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 500;
  filter.Q.value = 3;
  filter.connect(master);

  const oscs: OscillatorNode[] = [];
  [73.42, 110, 146.83, 174.61].forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = i % 2 ? "sawtooth" : "triangle";
    o.frequency.value = f;
    o.detune.value = (i - 1.5) * 5;
    const g = ctx.createGain();
    g.gain.value = i % 2 ? 0.035 : 0.09;
    o.connect(g).connect(filter);
    o.start();
    oscs.push(o);
  });

  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.08;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
  oscs.push(lfo);

  let intensity = 0.2;
  const bellNotes = [587.33, 698.46, 880, 1046.5, 1174.66, 932.33];

  const bell = () => {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = bellNotes[Math.floor(Math.random() * bellNotes.length)]!;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 3.6);
  };

  const heartbeat = () => {
    const t = ctx.currentTime;
    [0, 0.28].forEach((d) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(62, t + d);
      o.frequency.exponentialRampToValueAtTime(38, t + d + 0.25);
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.35 * intensity, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.3);
      o.connect(g).connect(master);
      o.start(t + d);
      o.stop(t + d + 0.35);
    });
  };

  const bellTimer = window.setInterval(() => { if (Math.random() < 0.35 + intensity * 0.4) bell(); }, 1800);
  const beatTimer = window.setInterval(() => { if (intensity > 0.5) heartbeat(); }, 1300);

  return {
    setScene(_id, next) {
      intensity = next;
      filter.frequency.linearRampToValueAtTime(380 + next * 1500, ctx.currentTime + 2);
    },
    stop() {
      window.clearInterval(bellTimer);
      window.clearInterval(beatTimer);
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 1.2);
      window.setTimeout(() => { oscs.forEach((o) => o.stop()); void ctx.close(); }, 1400);
    },
  };
}
