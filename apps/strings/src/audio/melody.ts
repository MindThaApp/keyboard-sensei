import { midiToFrequency } from "@keyboard-sensei/audio-analysis";
import type { MidiExercise } from "@keyboard-sensei/shared-types";

export interface MelodyPlayer {
  /** Seconds since the first note was due; negative before it. */
  elapsed(): number;
  leadS: number;
  stop(): void;
}

/** Plays an exercise with a simple bowed-string tone, so the learner can hear it first. */
export function playMelody(exercise: MidiExercise, a4: number): MelodyPlayer {
  const ctx = new AudioContext();
  const leadS = 0.25;
  const t0 = ctx.currentTime + leadS;
  const spb = 60 / exercise.tempoBpm;
  const out = ctx.createGain();
  out.gain.value = 0.22;
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 3200;
  tone.connect(out).connect(ctx.destination);
  for (const n of exercise.expected) {
    const from = t0 + n.startBeat * spb;
    const to = from + n.durationBeats * spb * 0.94;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = midiToFrequency(n.note, a4);
    env.gain.setValueAtTime(0, from);
    env.gain.linearRampToValueAtTime(1, from + 0.05);
    env.gain.setValueAtTime(1, Math.max(from + 0.05, to - 0.06));
    env.gain.linearRampToValueAtTime(0, to);
    osc.connect(env).connect(tone);
    osc.start(from);
    osc.stop(to + 0.02);
  }
  void ctx.resume();
  return { elapsed: () => ctx.currentTime - t0, leadS, stop: () => void ctx.close() };
}
