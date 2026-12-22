import type { MidiExercise, RawMidiEvent } from "@keyboard-sensei/shared-types";
import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryStore, setOfflineStore } from "./kvStore";
import { rememberLessonDetail, syncContentBundle } from "./offlineContent";
import { scoreAttemptOffline } from "./offlineScoring";
import { bundle, exercise, goodNotes } from "./testFixtures";

beforeEach(() => setOfflineStore(createMemoryStore()));

const timedExercise = (exerciseId: string): MidiExercise => ({
  ...exercise(exerciseId),
  scoring: "timed",
  tempoBpm: 60,
  timingToleranceMs: 120,
});

const rawEventsFor = (notes: number[], stepMs = 1000, holdMs = 800): RawMidiEvent[] =>
  notes.flatMap((note, index) => [
    { note, velocity: 80, type: "noteon" as const, timestampMs: 1000 + index * stepMs },
    { note, velocity: 0, type: "noteoff" as const, timestampMs: 1000 + index * stepMs + holdMs },
  ]);

describe("scoreAttemptOffline", () => {
  it("returns null when neither bundle nor cached lesson detail contains the exercise", async () => {
    expect(await scoreAttemptOffline("u1", "exercise-01", { performedNotes: goodNotes })).toBeNull();
  });

  it("returns null when the bundle exists but does not contain the requested exercise", async () => {
    await syncContentBundle(async () => bundle());
    expect(await scoreAttemptOffline("u1", "exercise-99", { performedNotes: goodNotes })).toBeNull();
  });

  it("scores a matching performedNotes attempt from the cached bundle", async () => {
    await syncContentBundle(async () => bundle());
    const result = await scoreAttemptOffline("u1", "exercise-01", { performedNotes: goodNotes });
    expect(result).not.toBeNull();
    expect(result!.score).toBe(100);
    expect(result!.noteAccuracy).toBe(100);
    expect(result!.mistakes).toEqual([]);
  });

  it("penalizes wrong notes in performedNotes", async () => {
    await syncContentBundle(async () => bundle());
    const wrongNotes = goodNotes.map((note) => ({ ...note, note: note.note + 1 }));
    const result = await scoreAttemptOffline("u1", "exercise-01", { performedNotes: wrongNotes });
    expect(result).not.toBeNull();
    expect(result!.noteAccuracy).toBe(0);
    expect(result!.score).toBeLessThan(70);
    expect(result!.mistakes.length).toBeGreaterThan(0);
  });

  it("scores an empty performedNotes array with 0 accuracy and missed-note mistakes", async () => {
    await syncContentBundle(async () => bundle());
    const result = await scoreAttemptOffline("u1", "exercise-01", { performedNotes: [] });
    expect(result).not.toBeNull();
    expect(result!.noteAccuracy).toBe(0);
    expect(result!.score).toBe(0);
    expect(result!.mistakes.every((m) => m.issue === "missed")).toBe(true);
    expect(result!.mistakes).toHaveLength(3);
  });

  it("pairs rawEvents into performed notes when performedNotes is omitted", async () => {
    await syncContentBundle(async () => bundle());
    const result = await scoreAttemptOffline("u1", "exercise-01", { rawEvents: rawEventsFor([60, 62, 64]) });
    expect(result).not.toBeNull();
    expect(result!.score).toBe(100);
    expect(result!.noteAccuracy).toBe(100);
  });

  it("handles velocity-0 noteon events as note-offs when pairing rawEvents", async () => {
    await syncContentBundle(async () => bundle());
    const rawEvents: RawMidiEvent[] = [60, 62, 64].flatMap((note, index) => [
      { note, velocity: 85, type: "noteon", timestampMs: 1000 + index * 1000 },
      { note, velocity: 0, type: "noteon", timestampMs: 1800 + index * 1000 },
    ]);
    const result = await scoreAttemptOffline("u1", "exercise-01", { rawEvents });
    expect(result).not.toBeNull();
    expect(result!.score).toBe(100);
  });

  it("prefers performedNotes over rawEvents when both are provided", async () => {
    await syncContentBundle(async () => bundle());
    const result = await scoreAttemptOffline("u1", "exercise-01", {
      performedNotes: goodNotes,
      rawEvents: rawEventsFor([70, 72, 74]),
    });
    expect(result).not.toBeNull();
    expect(result!.score).toBe(100);
  });

  it("handles an empty payload with neither performedNotes nor rawEvents", async () => {
    await syncContentBundle(async () => bundle());
    const result = await scoreAttemptOffline("u1", "exercise-01", {});
    expect(result).not.toBeNull();
    expect(result!.score).toBe(0);
    expect(result!.mistakes).toHaveLength(3);
  });

  it("falls back to per-user cached lesson detail and isolates across user scopes", async () => {
    await rememberLessonDetail("u1", {
      lesson: { id: "lesson-custom" } as never,
      progress: null,
      exercises: [exercise("exercise-custom")],
      exerciseBests: {},
    });
    const u1Result = await scoreAttemptOffline("u1", "exercise-custom", { performedNotes: goodNotes });
    expect(u1Result).not.toBeNull();
    expect(u1Result!.score).toBe(100);
    expect(await scoreAttemptOffline("u2", "exercise-custom", { performedNotes: goodNotes })).toBeNull();
  });

  it("forwards tempoPct to scoreExercise for timed exercises", async () => {
    await rememberLessonDetail("u1", {
      lesson: { id: "lesson-timed" } as never,
      progress: null,
      exercises: [timedExercise("exercise-timed")],
      exerciseBests: {},
    });
    // At 50% of 60 BPM (30 BPM), each beat is 2000ms apart.
    const halfSpeedNotes = [60, 62, 64].map((note, index) => ({
      note,
      velocity: 80,
      startTimestampMs: 1000 + index * 2000,
      endTimestampMs: 2800 + index * 2000,
      durationMs: 1800,
    }));
    const atHalf = await scoreAttemptOffline("u1", "exercise-timed", { performedNotes: halfSpeedNotes, tempoPct: 50 });
    const atFull = await scoreAttemptOffline("u1", "exercise-timed", { performedNotes: halfSpeedNotes, tempoPct: 100 });
    expect(atHalf).not.toBeNull();
    expect(atFull).not.toBeNull();
    expect(atHalf!.timingAccuracy).toBeGreaterThan(atFull!.timingAccuracy);
    expect(atHalf!.score).toBeGreaterThan(atFull!.score);
  });
});
