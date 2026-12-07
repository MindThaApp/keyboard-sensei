import { describe, expect, it } from "vitest";
import type { MidiExercise, RawMidiEvent } from "@keyboard-sensei/shared-types";
import { pairRawMidiEvents } from "./pairing.js";
import { scoreRawMidiEvents } from "./index.js";

const on = (note: number, timestampMs: number, velocity = 90): RawMidiEvent => ({
  type: "noteon",
  note,
  velocity,
  timestampMs,
});

const off = (note: number, timestampMs: number, velocity = 0): RawMidiEvent => ({
  type: "noteoff",
  note,
  velocity,
  timestampMs,
});

describe("pairRawMidiEvents", () => {
  it("returns an empty array for empty input", () => {
    expect(pairRawMidiEvents([])).toEqual([]);
  });

  it("pairs a simple noteon and noteoff with exact duration", () => {
    expect(pairRawMidiEvents([on(60, 100, 84), off(60, 450)])).toEqual([
      { note: 60, velocity: 84, startTimestampMs: 100, endTimestampMs: 450, durationMs: 350 },
    ]);
  });

  it("treats noteon with velocity 0 as noteoff", () => {
    expect(pairRawMidiEvents([on(64, 50, 100), on(64, 300, 0)])).toEqual([
      { note: 64, velocity: 100, startTimestampMs: 50, endTimestampMs: 300, durationMs: 250 },
    ]);
  });

  it("ignores orphan noteoff and orphan velocity-0 noteon events", () => {
    expect(pairRawMidiEvents([off(60, 10), on(62, 20, 0), off(60, 30)])).toEqual([]);
  });

  it("leaves unclosed noteon events with null endTimestampMs and durationMs", () => {
    expect(pairRawMidiEvents([on(60, 100, 75), on(67, 250, 95)])).toEqual([
      { note: 60, velocity: 75, startTimestampMs: 100, endTimestampMs: null, durationMs: null },
      { note: 67, velocity: 95, startTimestampMs: 250, endTimestampMs: null, durationMs: null },
    ]);
  });

  it("pairs overlapping same-pitch notes in FIFO order", () => {
    const paired = pairRawMidiEvents([
      on(60, 100, 80),
      on(60, 200, 110),
      off(60, 350),
      off(60, 500),
    ]);
    expect(paired).toEqual([
      { note: 60, velocity: 80, startTimestampMs: 100, endTimestampMs: 350, durationMs: 250 },
      { note: 60, velocity: 110, startTimestampMs: 200, endTimestampMs: 500, durationMs: 300 },
    ]);
  });

  it("uses input order as tie-breaker when timestamps are equal", () => {
    // noteon before noteoff at the same ms closes with 0 duration
    expect(pairRawMidiEvents([on(60, 100, 90), off(60, 100)])).toEqual([
      { note: 60, velocity: 90, startTimestampMs: 100, endTimestampMs: 100, durationMs: 0 },
    ]);

    // noteoff before noteon at the same ms is an orphan; the noteon remains open
    expect(pairRawMidiEvents([off(60, 100), on(60, 100, 90)])).toEqual([
      { note: 60, velocity: 90, startTimestampMs: 100, endTimestampMs: null, durationMs: null },
    ]);
  });

  it("does not let an earlier orphan noteoff close a later noteon", () => {
    const paired = pairRawMidiEvents([off(60, 50), on(60, 200, 88), off(60, 600)]);
    expect(paired).toEqual([
      { note: 60, velocity: 88, startTimestampMs: 200, endTimestampMs: 600, durationMs: 400 },
    ]);
  });

  it("pairs interleaved polyphonic notes independently and sorts output by startTimestampMs", () => {
    const paired = pairRawMidiEvents([
      off(67, 700),
      on(64, 200, 85),
      on(60, 100, 90),
      off(60, 500),
      on(67, 300, 95),
      off(64, 650),
    ]);
    expect(paired).toEqual([
      { note: 60, velocity: 90, startTimestampMs: 100, endTimestampMs: 500, durationMs: 400 },
      { note: 64, velocity: 85, startTimestampMs: 200, endTimestampMs: 650, durationMs: 450 },
      { note: 67, velocity: 95, startTimestampMs: 300, endTimestampMs: 700, durationMs: 400 },
    ]);
  });

  it("does not mutate the input array", () => {
    const raw: RawMidiEvent[] = [off(60, 500), on(60, 100, 70)];
    const snapshot = raw.map((e) => ({ ...e }));
    pairRawMidiEvents(raw);
    expect(raw).toEqual(snapshot);
  });
});

describe("scoreRawMidiEvents", () => {
  const exercise: MidiExercise = {
    exerciseId: "raw-test",
    tempoBpm: 120,
    difficulty: "beginner",
    simultaneityWindowMs: 100,
    timingToleranceMs: 120,
    durationTolerancePercent: 10,
    expected: [
      { id: "n1", note: 60, startBeat: 0, durationBeats: 1, hand: "right", finger: null, chordGroupId: null, voice: "melody" },
      { id: "n2", note: 62, startBeat: 1, durationBeats: 1, hand: "right", finger: null, chordGroupId: null, voice: "melody" },
    ],
  };

  it("pairs raw events and scores a perfect take", () => {
    const result = scoreRawMidiEvents({
      exercise,
      rawEvents: [on(60, 0), off(60, 500), on(62, 500), off(62, 1000)],
    });
    expect(result.score).toBe(100);
    expect(result.mistakes).toEqual([]);
  });

  it("forwards custom durationTolerancePercent override", () => {
    // 350ms vs 500ms target = -30% error: fails 10% exercise tolerance, passes 35% override
    const rawEvents = [on(60, 0), off(60, 350), on(62, 500), off(62, 850)];
    const strict = scoreRawMidiEvents({ exercise, rawEvents });
    const relaxed = scoreRawMidiEvents({ exercise, rawEvents, durationTolerancePercent: 35 });

    expect(strict.mistakes.some((m) => m.issue === "held-too-short")).toBe(true);
    expect(relaxed.mistakes).toEqual([]);
    expect(relaxed.score).toBe(100);
  });
});
