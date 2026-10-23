// Generative orchestral-style drone score via Web Audio (no external audio files needed).
export type ScoreMode = "ledger" | "gambit" | "war";
export type Score = { setScene: (id: number, intensity: number) => void; stop: () => void };

const TUNING: Record<ScoreMode, { voices: number[]; bass: number; choir: number[]; filter: number }> = {
  ledger: { voices: [73.42, 110, 146.83, 174.61, 220], bass: 36.7, choir: [293.66, 349.23, 440], filter: 400 },
  gambit: { voices: [82.41, 123.47, 164.81, 196, 246.94], bass: 41.2, choir: [329.63, 392, 493.88], filter: 480 },
  war: { voices: [58.27, 87.31, 116.54, 155.56, 174.61], bass: 29.14, choir: [277.18, 311.13, 415.3], filter: 340 },
};

export function startScore(mode: ScoreMode = "ledger"): Score {
  if (typeof window === "undefined") {
    return { setScene: () => {}, stop: () => {} };
  }

  try {
    const T = TUNING[mode];
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { setScene: () => {}, stop: () => {} };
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

    // strings: detuned saws
    const voices = T.voices.map((f, i) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      o.detune.value = (i - 2) * 6;
      const g = ctx.createGain();
      g.gain.value = i < 2 ? 0.08 : 0.035;
      o.connect(g).connect(filter);
      o.start();
      return { o, g };
    });

    // choir: soft sines
    const choir = T.choir.map((f) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g).connect(master);
      o.start();
      return g;
    });

    // bass
    const bass = ctx.createOscillator();
    bass.type = "sine";
    bass.frequency.value = T.bass;
    const bassG = ctx.createGain();
    bassG.gain.value = 0;
    bass.connect(bassG).connect(master);
    bass.start();

    const ramp = (p: AudioParam, v: number, s = 2) => {
      p.cancelScheduledValues(ctx.currentTime);
      p.setValueAtTime(p.value, ctx.currentTime);
      p.linearRampToValueAtTime(v, ctx.currentTime + s);
    };

    return {
      setScene(_id, intensity) {
        ramp(filter.frequency, Math.min(2400, T.filter + intensity * 1200));
        choir.forEach((g) => ramp(g.gain, intensity > 0.4 ? (intensity - 0.4) * 0.08 : 0));
        ramp(bassG.gain, 0.04 + intensity * 0.08);
      },
      stop() {
        try {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
          setTimeout(() => {
            voices.forEach((v) => v.o.stop());
            bass.stop();
            ctx.close();
          }, 1400);
        } catch {
          // Ignore audio shutdown errors
        }
      },
    };
  } catch (e) {
    console.warn("Web Audio score unavailable:", e);
    return { setScene: () => {}, stop: () => {} };
  }
}
