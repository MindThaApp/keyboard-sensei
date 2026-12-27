import { describe, expect, it } from "vitest";
import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { midiToFrequency } from "@keyboard-sensei/audio-analysis";
import { gradeAttempt, practisedSeconds, toleranceFor, type PlayedNote } from "./grade";

const note = (id: string, midi: number, startBeat: number, durationBeats = 1) =>
  ({ id, note: midi, startBeat, durationBeats, hand: "right", finger: null, chordGroupId: null, voice: "melody" }) as const;
const exercise = { exerciseId: "t", tempoBpm: 60, expected: [note("a", 69, 0), note("b", 71, 1), note("c", 73, 2)] } as unknown as MidiExercise;
const opts = { offsetS: 0, toleranceCents: 30, timingToleranceMs: 150 };
const play = (midi: number, startS: number, cents = 0, durationS = 0.9, a4 = 440): PlayedNote => ({
  startS,
  endS: startS + durationS,
  frequency: midiToFrequency(midi + cents / 100, a4),
});

describe("gradeAttempt", () => {
  it("scores a clean performance 100", () => {
    const r = gradeAttempt(exercise, [play(69, 0), play(71, 1), play(73, 2)], opts);
    expect(r.score).toBe(100);
    expect(r.withinTolerancePct).toBe(100);
    expect(r.meanAbsCents).toBeCloseTo(0, 5);
    expect(r.meanAbsTimingMs).toBeCloseTo(0, 5);
    expect(r.notes.every((n) => n.verdict === "good")).toBe(true);
    expect(r.notes[0]!.lengthRatio).toBeCloseTo(0.9, 5);
  });
  it("flags sharp and flat notes beyond tolerance", () => {
    const r = gradeAttempt(exercise, [play(69, 0, 40), play(71, 1, -35), play(73, 2, 10)], opts);
    expect(r.notes.map((n) => n.verdict)).toEqual(["sharp", "flat", "good"]);
    expect(r.meanAbsCents).toBeCloseTo((40 + 35 + 10) / 3, 3);
    expect(r.withinTolerancePct).toBe(33);
  });
  it("treats exact tolerance boundaries as good and exact 100 cents as sharp/flat", () => {
    const r = gradeAttempt(exercise, [play(69, 0, 30), play(71, 1, -99.9), play(73, 2, 100.1)], opts);
    expect(r.notes.map((n) => n.verdict)).toEqual(["good", "flat", "wrong-note"]);
  });
  it("marks missed notes and wrong notes and excludes wrong notes from meanAbsCents", () => {
    const r = gradeAttempt(exercise, [play(69, 0, 12), play(74, 1)], opts);
    expect(r.notes.map((n) => n.verdict)).toEqual(["good", "wrong-note", "missed"]);
    expect(r.notes[2]!.cents).toBeNull();
    expect(r.notes[2]!.timingMs).toBeNull();
    expect(r.notes[2]!.lengthRatio).toBeNull();
    expect(r.meanAbsCents).toBeCloseTo(12, 3);
    expect(r.meanAbsTimingMs).toBeCloseTo(0, 3);
  });
  it("reports early and late timing in ms and lowers the score", () => {
    const r = gradeAttempt(exercise, [play(69, -0.2), play(71, 1.3), play(73, 2)], opts);
    expect(r.notes[0]!.timingMs).toBeCloseTo(-200, 3);
    expect(r.notes[1]!.timingMs).toBeCloseTo(300, 3);
    expect(r.meanAbsTimingMs).toBeCloseTo((200 + 300 + 0) / 3, 3);
    expect(r.score).toBe(80);
  });
  it("does not reuse one played note for two expected notes", () => {
    const r = gradeAttempt(exercise, [play(69, 0.5)], opts);
    expect(r.notes.filter((n) => n.verdict === "missed")).toHaveLength(2);
  });
  it("picks the closest played note when multiple notes fall within the window", () => {
    const r = gradeAttempt(exercise, [play(69, 0.35, 50), play(69, 0.05, 0), play(71, 1), play(73, 2)], opts);
    expect(r.notes[0]!.verdict).toBe("good");
    expect(r.notes[0]!.timingMs).toBeCloseTo(50, 3);
  });
  it("marks notes outside the matching window as missed", () => {
    const r = gradeAttempt(exercise, [play(69, 0.6), play(71, 1), play(73, 2)], opts);
    expect(r.notes[0]!.verdict).toBe("missed");
    expect(r.notes[1]!.verdict).toBe("good");
    expect(r.notes[2]!.verdict).toBe("good");
  });
  it("returns zero score and all missed when nothing was played", () => {
    const r = gradeAttempt(exercise, [], opts);
    expect(r.score).toBe(0);
    expect(r.withinTolerancePct).toBe(0);
    expect(r.meanAbsCents).toBe(0);
    expect(r.meanAbsTimingMs).toBe(0);
    expect(r.notes.every((n) => n.verdict === "missed")).toBe(true);
  });
  it("handles an exercise with no expected notes without NaN", () => {
    const empty = { exerciseId: "empty", tempoBpm: 60, expected: [] } as unknown as MidiExercise;
    const r = gradeAttempt(empty, [play(69, 0)], opts);
    expect(r.notes).toEqual([]);
    expect(r.score).toBe(0);
    expect(r.meanAbsCents).toBe(0);
    expect(r.meanAbsTimingMs).toBe(0);
    expect(r.withinTolerancePct).toBe(0);
  });
  it("applies the count-in offset and custom A4 reference pitch", () => {
    const r = gradeAttempt(exercise, [play(69, 4, 0, 0.9, 442), play(71, 5, 0, 0.9, 442), play(73, 6, 0, 0.9, 442)], {
      ...opts,
      offsetS: 4,
      a4: 442,
    });
    expect(r.score).toBe(100);
    expect(r.meanAbsCents).toBeCloseTo(0, 5);
  });
  it("computes lengthRatio relative to tempo and durationBeats", () => {
    const halfNoteEx = { exerciseId: "len", tempoBpm: 120, expected: [note("a", 69, 0, 2)] } as unknown as MidiExercise;
    // At 120 bpm, 2 beats = 1.0 s. Playing 0.5 s => lengthRatio 0.5.
    const r = gradeAttempt(halfNoteEx, [play(69, 0, 0, 0.5)], opts);
    expect(r.notes[0]!.lengthRatio).toBeCloseTo(0.5, 5);
  });
});

describe("toleranceFor", () => {
  it("uses exercise tolerance when defined and falls back to 30 cents", () => {
    expect(toleranceFor({ intonationToleranceCents: 25 } as MidiExercise)).toBe(25);
    expect(toleranceFor({} as MidiExercise)).toBe(30);
  });
});

describe("latency and practice time", () => {
  it("takes the known delay off every onset", () => {
    const late = [play(69, 0.18), play(71, 1.18), play(73, 2.18)];
    expect(gradeAttempt(exercise, late, opts).notes[0]!.timingMs).toBeCloseTo(180, 3);
    const r = gradeAttempt(exercise, late, { ...opts, latencyMs: 180 });
    expect(r.notes[0]!.timingMs).toBeCloseTo(0, 3);
    expect(r.score).toBe(100);
  });
  it("counts practice only when the player was actually playing", () => {
    expect(practisedSeconds(gradeAttempt(exercise, [], opts), 20)).toBe(0);
    expect(practisedSeconds(gradeAttempt(exercise, [play(69, 0)], opts), 20.4)).toBe(20);
  });
});
