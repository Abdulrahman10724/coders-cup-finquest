// Generative orchestral-style drone score via Web Audio (no external audio files needed).
export type ScoreMode = "ledger" | "gambit" | "war";
export type Score = {
  setScene: (id: number, intensity: number) => void;
  setVolume: (vol: number) => void;
  stop: () => void;
};

const TUNING: Record<ScoreMode, { voices: number[]; bass: number; choir: number[]; filter: number }> = {
  ledger: { voices: [73.42, 110, 146.83, 174.61, 220], bass: 36.7, choir: [293.66, 349.23, 440], filter: 400 },
  gambit: { voices: [82.41, 123.47, 164.81, 196, 246.94], bass: 41.2, choir: [329.63, 392, 493.88], filter: 480 },
  war: { voices: [58.27, 87.31, 116.54, 155.56, 174.61], bass: 29.14, choir: [277.18, 311.13, 415.3], filter: 340 },
};

export function startScore(mode: ScoreMode = "ledger"): Score {
  if (typeof window === "undefined") {
    return { setScene: () => {}, setVolume: () => {}, stop: () => {} };
  }

  try {
    const T = TUNING[mode];
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { setScene: () => {}, setVolume: () => {}, stop: () => {} };
    }

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 3);

    const verbDelay = ctx.createDelay();
    verbDelay.delayTime.value = 0.35;
    const fb = ctx.createGain();
    fb.gain.value = 0.45;
    verbDelay.connect(fb).connect(verbDelay);

    master.connect(ctx.destination);
    master.connect(verbDelay);
    verbDelay.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = T.filter;
    filter.connect(master);

    const voices = T.voices.map((freq) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = freq;
      g.gain.value = 0.04;
      o.connect(g).connect(filter);
      o.start();
      return { o, g, base: freq };
    });

    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = "sine";
    bass.frequency.value = T.bass;
    bassGain.gain.value = 0.16;
    bass.connect(bassGain).connect(master);
    bass.start();
    let stopped = false;

    return {
      setScene(_id: number, intensity: number) {
        try {
          const clamped = Math.max(0, Math.min(1, intensity));
          filter.frequency.linearRampToValueAtTime(T.filter + clamped * 500, ctx.currentTime + 1.5);
          voices.forEach((v, i) => {
            const shift = (Math.sin(ctx.currentTime * 0.15 + i) * 1.5) * clamped;
            v.o.frequency.setValueAtTime(v.base + shift, ctx.currentTime);
          });
        } catch {
          // Audio modulation safe fail
        }
      },
      setVolume(vol: number) {
        try {
          const clamped = Math.max(0, Math.min(1, vol));
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.linearRampToValueAtTime(clamped, ctx.currentTime + 0.3);
        } catch {
          // Ignore volume transition error
        }
      },
      stop() {
        if (stopped) return;
        stopped = true;
        try {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
          window.setTimeout(() => {
            if (ctx.state === "closed") return;
            voices.forEach((v) => {
              try { v.o.stop(); } catch { /* oscillator was already stopped */ }
            });
            try { bass.stop(); } catch { /* oscillator was already stopped */ }
            void ctx.close().catch(() => { /* context was closed during teardown */ });
          }, 1400);
        } catch {
          // Ignore audio shutdown errors
        }
      },
    };
  } catch (e) {
    console.warn("Web Audio score unavailable:", e);
    return { setScene: () => {}, setVolume: () => {}, stop: () => {} };
  }
}
