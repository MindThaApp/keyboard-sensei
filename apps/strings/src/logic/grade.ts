import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { midiToFrequency } from "@keyboard-sensei/audio-analysis";

/** What the tracker reports for each note the player produced (seconds on the attempt clock). */
export interface PlayedNote {
  startS: number;
  endS: number;
  frequency: number;
}

export type NoteVerdict = "good" | "flat" | "sharp" | "wrong-note" | "missed";

export interface NoteResult {
  expectedId: string;
  verdict: NoteVerdict;
  /** Offset from the expected pitch, cents (null when missed). */
  cents: number | null;
  /** Onset relative to the beat, ms: negative = early (null when missed). */
  timingMs: number | null;
  /** Played length divided by written length (null when missed). */
  lengthRatio: number | null;
}

export interface AttemptResult {
  notes: NoteResult[];
  /** 0-100. */
  score: number;
  meanAbsCents: number;
  meanAbsTimingMs: number;
  withinTolerancePct: number;
}

export interface GradeOptions {
  /** Seconds between the attempt clock's zero and the first beat (count-in length). */
  offsetS: number;
  /** Intonation tolerance, cents. */
  toleranceCents: number;
  /** Timing tolerance, ms. */
  timingToleranceMs: number;
  a4?: number;
  /** Known delay between playing and detection, ms; taken off every onset. */
  latencyMs?: number;
}

const centsBetween = (f: number, ref: number) => 1200 * Math.log2(f / ref);

/**
 * Pairs each expected note with the closest unused played note that starts within a
 * window of it, then judges intonation (cents), timing and length. A played note
 * more than a semitone off the written pitch counts as the wrong note, not as out of tune.
 */
export function gradeAttempt(exercise: MidiExercise, played: readonly PlayedNote[], options: GradeOptions): AttemptResult {
  const spb = 60 / exercise.tempoBpm;
  const a4 = options.a4 ?? 440;
  const window = Math.max(spb * 0.5, 0.25);
  const used = new Set<number>();
  const results: NoteResult[] = [];

  for (const exp of exercise.expected) {
    const at = options.offsetS + (options.latencyMs ?? 0) / 1000 + exp.startBeat * spb;
    let best = -1;
    let bestDist = Infinity;
    played.forEach((p, i) => {
      if (used.has(i)) return;
      const dist = Math.abs(p.startS - at);
      if (dist <= window && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    if (best < 0) {
      results.push({ expectedId: exp.id, verdict: "missed", cents: null, timingMs: null, lengthRatio: null });
      continue;
    }
    used.add(best);
    const p = played[best]!;
    const cents = centsBetween(p.frequency, midiToFrequency(exp.note, a4));
    const verdict: NoteVerdict =
      Math.abs(cents) > 100 ? "wrong-note" : Math.abs(cents) <= options.toleranceCents ? "good" : cents > 0 ? "sharp" : "flat";
    results.push({
      expectedId: exp.id,
      verdict,
      cents,
      timingMs: (p.startS - at) * 1000,
      lengthRatio: (p.endS - p.startS) / (exp.durationBeats * spb),
    });
  }

  const heard = results.filter((r) => r.cents !== null);
  const pitched = heard.filter((r) => r.verdict !== "wrong-note");
  const n = Math.max(1, results.length);
  const good = results.filter((r) => r.verdict === "good").length;
  const onTime = heard.filter((r) => Math.abs(r.timingMs!) <= options.timingToleranceMs).length;
  // Pitch carries 70% of the score, rhythm 30%.
  const score = Math.round(((good / n) * 0.7 + (onTime / n) * 0.3) * 100);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  return {
    notes: results,
    score,
    meanAbsCents: mean(pitched.map((r) => Math.abs(r.cents!))),
    meanAbsTimingMs: mean(heard.map((r) => Math.abs(r.timingMs!))),
    withinTolerancePct: Math.round((good / n) * 100),
  };
}

/** Seconds of an attempt that count as practice: all of it if at least a third of the notes were heard, otherwise none. */
export function practisedSeconds(result: AttemptResult, attemptS: number): number {
  const heard = result.notes.filter((n) => n.verdict !== "missed").length;
  return heard * 3 >= result.notes.length ? Math.round(attemptS) : 0;
}

/** The course's own tolerance (tighter as tiers advance). */
export function toleranceFor(exercise: MidiExercise): number {
  return exercise.intonationToleranceCents ?? 30;
}
