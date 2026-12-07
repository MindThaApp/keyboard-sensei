import { describe, expect, it } from "vitest";
import {
  ADVANCED_CONFIG,
  BEGINNER_CONFIG,
  DEFAULT_SCORE_WEIGHTS,
  ELEMENTARY_CONFIG,
  INTERMEDIATE_CONFIG,
  VIOLIN_SCORE_WEIGHTS,
  resolveConfig,
  resolveScoreWeights,
} from "./config.js";

describe("difficulty preset configs", () => {
  it("tighten tolerances monotonically from beginner to advanced", () => {
    const presets = [BEGINNER_CONFIG, ELEMENTARY_CONFIG, INTERMEDIATE_CONFIG, ADVANCED_CONFIG];
    for (let i = 1; i < presets.length; i++) {
      expect(presets[i]!.timingToleranceMs).toBeLessThan(presets[i - 1]!.timingToleranceMs);
      expect(presets[i]!.simultaneityWindowMs).toBeLessThan(presets[i - 1]!.simultaneityWindowMs);
      expect(presets[i]!.durationTolerancePercent).toBeLessThan(presets[i - 1]!.durationTolerancePercent);
    }
  });

  it("keeps all preset tolerances strictly positive", () => {
    for (const preset of [BEGINNER_CONFIG, ELEMENTARY_CONFIG, INTERMEDIATE_CONFIG, ADVANCED_CONFIG]) {
      expect(preset.timingToleranceMs).toBeGreaterThan(0);
      expect(preset.simultaneityWindowMs).toBeGreaterThan(0);
      expect(preset.durationTolerancePercent).toBeGreaterThan(0);
    }
  });
});

describe("resolveConfig", () => {
  it("returns a fresh copy of BEGINNER_CONFIG when called with no overrides", () => {
    const cfg = resolveConfig();
    expect(cfg).toEqual(BEGINNER_CONFIG);
    expect(cfg).not.toBe(BEGINNER_CONFIG);
    cfg.timingToleranceMs = 999;
    expect(BEGINNER_CONFIG.timingToleranceMs).toBe(250);
  });

  it("merges partial overrides without affecting unspecified fields", () => {
    const cfg = resolveConfig({ timingToleranceMs: 120 });
    expect(cfg).toEqual({
      timingToleranceMs: 120,
      simultaneityWindowMs: BEGINNER_CONFIG.simultaneityWindowMs,
      durationTolerancePercent: BEGINNER_CONFIG.durationTolerancePercent,
    });
  });

  it("applies full overrides cleanly", () => {
    const cfg = resolveConfig({
      timingToleranceMs: 50,
      simultaneityWindowMs: 40,
      durationTolerancePercent: 8,
    });
    expect(cfg).toEqual({
      timingToleranceMs: 50,
      simultaneityWindowMs: 40,
      durationTolerancePercent: 8,
    });
  });
});

describe("resolveScoreWeights", () => {
  it("returns normalized default weights without an intonation key", () => {
    const weights = resolveScoreWeights();
    expect(weights.noteAccuracy).toBeCloseTo(DEFAULT_SCORE_WEIGHTS.noteAccuracy, 10);
    expect(weights.timingAccuracy).toBeCloseTo(DEFAULT_SCORE_WEIGHTS.timingAccuracy, 10);
    expect(weights.rhythmAccuracy).toBeCloseTo(DEFAULT_SCORE_WEIGHTS.rhythmAccuracy, 10);
    expect(weights.chordAccuracy).toBeCloseTo(DEFAULT_SCORE_WEIGHTS.chordAccuracy, 10);
    expect("intonation" in weights).toBe(false);
    const sum = weights.noteAccuracy + weights.timingAccuracy + weights.rhythmAccuracy + weights.chordAccuracy;
    expect(sum).toBeCloseTo(1, 10);
  });

  it("normalizes arbitrary positive overrides so they sum to 1", () => {
    const weights = resolveScoreWeights({
      noteAccuracy: 2,
      timingAccuracy: 1,
      rhythmAccuracy: 1,
      chordAccuracy: 0,
    });
    expect(weights).toEqual({
      noteAccuracy: 0.5,
      timingAccuracy: 0.25,
      rhythmAccuracy: 0.25,
      chordAccuracy: 0,
    });
  });

  it("preserves and normalizes the optional intonation weight", () => {
    const weights = resolveScoreWeights(VIOLIN_SCORE_WEIGHTS);
    expect(weights.noteAccuracy).toBeCloseTo(0.35, 10);
    expect(weights.timingAccuracy).toBeCloseTo(0.2, 10);
    expect(weights.rhythmAccuracy).toBeCloseTo(0.15, 10);
    expect(weights.chordAccuracy).toBe(0);
    expect(weights.intonation).toBeCloseTo(0.3, 10);
    const sum =
      weights.noteAccuracy +
      weights.timingAccuracy +
      weights.rhythmAccuracy +
      weights.chordAccuracy +
      (weights.intonation ?? 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it("renormalizes partial overrides when intonation is added to defaults", () => {
    const weights = resolveScoreWeights({ intonation: 1 });
    // Default sum is 1.0, plus intonation 1.0 => total 2.0
    expect(weights.noteAccuracy).toBeCloseTo(0.2, 10);
    expect(weights.timingAccuracy).toBeCloseTo(0.125, 10);
    expect(weights.rhythmAccuracy).toBeCloseTo(0.1, 10);
    expect(weights.chordAccuracy).toBeCloseTo(0.075, 10);
    expect(weights.intonation).toBeCloseTo(0.5, 10);
  });

  it("keeps explicit zero intonation key when provided", () => {
    const weights = resolveScoreWeights({ intonation: 0 });
    expect(weights.intonation).toBe(0);
  });

  it("throws RangeError when total weight is zero or negative", () => {
    expect(() =>
      resolveScoreWeights({
        noteAccuracy: 0,
        timingAccuracy: 0,
        rhythmAccuracy: 0,
        chordAccuracy: 0,
      }),
    ).toThrow(RangeError);

    expect(() =>
      resolveScoreWeights({
        noteAccuracy: -2,
        timingAccuracy: 0.25,
        rhythmAccuracy: 0.2,
        chordAccuracy: 0.15,
      }),
    ).toThrow(RangeError);
  });
});
