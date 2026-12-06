import { describe, expect, it } from "vitest";
import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { midiToFrequency } from "@keyboard-sensei/audio-analysis";
import { gradeAttempt, type PlayedNote } from "./grade";

const note = (id: string, midi: number, startBeat: number) =>
  ({ id, note: midi, startBeat, durationBeats: 1, hand: "right", finger: null, chordGroupId: null, voice: "melody" }) as const;
const exercise = { exerciseId: "t", tempoBpm: 60, expected: [note("a", 69, 0), note("b", 71, 1), note("c", 73, 2)] } as unknown as MidiExercise;
const opts = { offsetS: 0, toleranceCents: 30, timingToleranceMs: 150 };
const play = (midi: number, startS: number, cents = 0): PlayedNote => ({ startS, endS: startS + 0.9, frequency: midiToFrequency(midi + cents / 100) });

describe("gradeAttempt", () => {
  it("scores a clean performance 100", () => {
    const r = gradeAttempt(exercise, [play(69, 0), play(71, 1), play(73, 2)], opts);
    expect(r.score).toBe(100);
    expect(r.notes.every((n) => n.verdict === "good")).toBe(true);
  });
  it("flags sharp and flat notes beyond tolerance", () => {
    const r = gradeAttempt(exercise, [play(69, 0, 40), play(71, 1, -35), play(73, 2, 10)], opts);
    expect(r.notes.map((n) => n.verdict)).toEqual(["sharp", "flat", "good"]);
    expect(r.meanAbsCents).toBeCloseTo((40 + 35 + 10) / 3, 3);
  });
  it("marks missed notes and wrong notes", () => {
    const r = gradeAttempt(exercise, [play(69, 0), play(74, 1)], opts);
    expect(r.notes.map((n) => n.verdict)).toEqual(["good", "wrong-note", "missed"]);
    expect(r.notes[2]!.cents).toBeNull();
  });
  it("reports early and late timing in ms and lowers the score", () => {
    const r = gradeAttempt(exercise, [play(69, -0.2), play(71, 1.3), play(73, 2)], opts);
    expect(r.notes[0]!.timingMs).toBeCloseTo(-200, 3);
    expect(r.notes[1]!.timingMs).toBeCloseTo(300, 3);
    expect(r.score).toBe(80);
  });
  it("does not reuse one played note for two expected notes", () => {
    const r = gradeAttempt(exercise, [play(69, 0.5)], opts);
    expect(r.notes.filter((n) => n.verdict === "missed")).toHaveLength(2);
  });
  it("applies the count-in offset", () => {
    const r = gradeAttempt(exercise, [play(69, 4), play(71, 5), play(73, 6)], { ...opts, offsetS: 4 });
    expect(r.score).toBe(100);
  });
});
