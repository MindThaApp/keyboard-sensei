import { describe, expect, it } from "vitest";
import {
  adviseForPitchLevel, deviationAt, MAX_OVERPULL_CENTS, OVERPULL_FRACTION, overpullCents, PITCH_RAISE_THRESHOLD_CENTS,
  pitchLevelCents, PROFESSIONAL_ONLY_CENTS,
} from "./index.js";

describe("adviseForPitchLevel", () => {
  it("classifies exact threshold boundaries and surrounding values", () => {
    expect(adviseForPitchLevel(PROFESSIONAL_ONLY_CENTS - 0.1)).toBe("professional");
    expect(adviseForPitchLevel(PROFESSIONAL_ONLY_CENTS)).toBe("professional");
    expect(adviseForPitchLevel(PROFESSIONAL_ONLY_CENTS + 0.1)).toBe("pitch-raise");
    expect(adviseForPitchLevel(PITCH_RAISE_THRESHOLD_CENTS - 0.1)).toBe("pitch-raise");
    expect(adviseForPitchLevel(PITCH_RAISE_THRESHOLD_CENTS)).toBe("pitch-raise");
    expect(adviseForPitchLevel(PITCH_RAISE_THRESHOLD_CENTS + 0.1)).toBe("fine-tune");
    expect(adviseForPitchLevel(0)).toBe("fine-tune");
    expect(adviseForPitchLevel(18)).toBe("fine-tune");
  });
});

describe("overpullCents", () => {
  it("returns 0 when a note is on pitch or sharp in any register", () => {
    for (const midi of [21, 39, 40, 69, 96, 97, 108]) {
      expect(overpullCents(0, midi)).toBe(0);
      expect(overpullCents(0.5, midi)).toBe(0);
      expect(overpullCents(25, midi)).toBe(0);
    }
  });

  it("applies full overpull fraction in the middle register (MIDI 40..96)", () => {
    expect(overpullCents(-16, 40)).toBeCloseTo(16 * OVERPULL_FRACTION, 9);
    expect(overpullCents(-24, 69)).toBeCloseTo(24 * OVERPULL_FRACTION, 9);
    expect(overpullCents(-16, 96)).toBeCloseTo(16 * OVERPULL_FRACTION, 9);
  });

  it("halves the overpull factor in the bass (<40) and top octave (>96)", () => {
    expect(overpullCents(-16, 21)).toBeCloseTo(16 * OVERPULL_FRACTION * 0.5, 9);
    expect(overpullCents(-16, 39)).toBeCloseTo(16 * OVERPULL_FRACTION * 0.5, 9);
    expect(overpullCents(-16, 97)).toBeCloseTo(16 * OVERPULL_FRACTION * 0.5, 9);
    expect(overpullCents(-16, 108)).toBeCloseTo(16 * OVERPULL_FRACTION * 0.5, 9);
  });

  it("caps overpull at MAX_OVERPULL_CENTS across all registers", () => {
    expect(overpullCents(-40, 60)).toBeCloseTo(MAX_OVERPULL_CENTS, 9);
    expect(overpullCents(-120, 60)).toBe(MAX_OVERPULL_CENTS);
    expect(overpullCents(-80, 30)).toBeCloseTo(MAX_OVERPULL_CENTS, 9);
    expect(overpullCents(-200, 30)).toBe(MAX_OVERPULL_CENTS);
    expect(overpullCents(-200, 104)).toBe(MAX_OVERPULL_CENTS);
  });
});

describe("pitchLevelCents", () => {
  it("returns 0 for an empty list and the value itself for a single item", () => {
    expect(pitchLevelCents([])).toBe(0);
    expect(pitchLevelCents([-32.5])).toBe(-32.5);
  });

  it("computes the median for odd and even counts regardless of input order", () => {
    expect(pitchLevelCents([-10, -40, -25])).toBe(-25);
    expect(pitchLevelCents([-40, -10, -30, -20])).toBe(-25);
  });

  it("stays robust against severe outliers without mutating input", () => {
    const input = [-30, 120, -29, -31, -28];
    const snapshot = [...input];
    expect(pitchLevelCents(input)).toBe(-29);
    expect(input).toEqual(snapshot);
  });
});

describe("deviationAt", () => {
  it("returns 0 when no deviations are measured", () => {
    expect(deviationAt([], 69)).toBe(0);
  });

  it("returns the single measured value everywhere when only one point exists", () => {
    const single = [{ midi: 69, cents: -18 }];
    expect(deviationAt(single, 21)).toBe(-18);
    expect(deviationAt(single, 69)).toBe(-18);
    expect(deviationAt(single, 108)).toBe(-18);
  });

  it("interpolates linearly between unsorted measured points and extrapolates flat at ends", () => {
    const measured = [
      { midi: 81, cents: -10 },
      { midi: 33, cents: -50 },
      { midi: 57, cents: -26 },
    ];
    expect(deviationAt(measured, 21)).toBe(-50);
    expect(deviationAt(measured, 33)).toBe(-50);
    expect(deviationAt(measured, 45)).toBeCloseTo(-38, 9);
    expect(deviationAt(measured, 57)).toBe(-26);
    expect(deviationAt(measured, 69)).toBeCloseTo(-18, 9);
    expect(deviationAt(measured, 81)).toBe(-10);
    expect(deviationAt(measured, 108)).toBe(-10);
  });

  it("handles duplicate MIDI notes without NaN and does not mutate input", () => {
    const measured = [
      { midi: 69, cents: -20 },
      { midi: 45, cents: -40 },
      { midi: 69, cents: -22 },
    ];
    const snapshot = measured.map((entry) => ({ ...entry }));
    const at69 = deviationAt(measured, 69);
    expect(Number.isFinite(at69)).toBe(true);
    expect(deviationAt(measured, 57)).toBeCloseTo(-30, 9);
    expect(measured).toEqual(snapshot);
  });
});
