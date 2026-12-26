import { describe, expect, it } from "vitest";
import {
  centsBetween, equalTemperamentHz, HIGHEST_PIANO_MIDI, LOWEST_PIANO_MIDI, partialHz, pitchFromPartial, rms,
  shiftCents, solveLinear,
} from "./index.js";

describe("piano range and equal temperament", () => {
  it("defines the standard 88-key range from A0 to C8", () => {
    expect(LOWEST_PIANO_MIDI).toBe(21);
    expect(HIGHEST_PIANO_MIDI).toBe(108);
    expect(HIGHEST_PIANO_MIDI - LOWEST_PIANO_MIDI + 1).toBe(88);
  });

  it("computes equal-temperament frequencies for standard and custom A4", () => {
    expect(equalTemperamentHz(69)).toBeCloseTo(440, 9);
    expect(equalTemperamentHz(57)).toBeCloseTo(220, 9);
    expect(equalTemperamentHz(81)).toBeCloseTo(880, 9);
    expect(equalTemperamentHz(60)).toBeCloseTo(261.6255653, 5);
    expect(equalTemperamentHz(69, 442)).toBeCloseTo(442, 9);
    expect(equalTemperamentHz(57, 442)).toBeCloseTo(221, 9);
  });
});

describe("centsBetween and shiftCents", () => {
  it("measures zero, octave up, and octave down accurately", () => {
    expect(centsBetween(440, 440)).toBe(0);
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 9);
    expect(centsBetween(220, 440)).toBeCloseTo(-1200, 9);
  });

  it("shifts frequencies by cents and round-trips with centsBetween", () => {
    expect(shiftCents(440, 0)).toBe(440);
    expect(shiftCents(440, 1200)).toBeCloseTo(880, 9);
    expect(shiftCents(440, -1200)).toBeCloseTo(220, 9);
    for (const c of [-53.2, -1.5, 0.25, 17.5, 100]) {
      const shifted = shiftCents(329.63, c);
      expect(centsBetween(shifted, 329.63)).toBeCloseTo(c, 9);
      expect(shiftCents(shifted, -c)).toBeCloseTo(329.63, 9);
    }
  });
});

describe("partialHz and pitchFromPartial", () => {
  it("matches exact harmonic multiples when inharmonicity is zero", () => {
    for (let n = 1; n <= 8; n++) {
      expect(partialHz(110, 0, n)).toBeCloseTo(110 * n, 9);
    }
  });

  it("stretches upper partials sharp of harmonics for stiff strings", () => {
    const b = 5e-4;
    for (let n = 1; n <= 8; n++) {
      const expected = n * 220 * Math.sqrt(1 + b * n * n);
      expect(partialHz(220, b, n)).toBeCloseTo(expected, 9);
      expect(partialHz(220, b, n)).toBeGreaterThan(220 * n);
    }
  });

  it("recovers partial-1 pitch from any partial number", () => {
    for (const b of [0, 1e-4, 5e-4, 3e-3]) {
      const f0 = 261.6256;
      const p1 = partialHz(f0, b, 1);
      for (let n = 1; n <= 10; n++) {
        const pn = partialHz(f0, b, n);
        expect(pitchFromPartial(pn, b, n)).toBeCloseTo(p1, 9);
      }
    }
  });
});

describe("rms", () => {
  it("returns 0 for empty or silent buffers", () => {
    expect(rms([])).toBe(0);
    expect(rms(new Float32Array(0))).toBe(0);
    expect(rms([0, 0, 0, 0])).toBe(0);
  });

  it("computes root-mean-square for arrays and typed arrays", () => {
    expect(rms([3, -3, 3, -3])).toBeCloseTo(3, 9);
    expect(rms([3, 4])).toBeCloseTo(Math.sqrt(12.5), 9);
    expect(rms(new Float32Array([1, -1, 1, -1]))).toBeCloseTo(1, 6);
  });
});

describe("solveLinear", () => {
  it("solves 1x1 and 2x2 systems", () => {
    expect(solveLinear([[4]], [10])).toEqual([2.5]);
    const sol = solveLinear([[2, 1], [1, 3]], [5, 10])!;
    expect(sol[0]).toBeCloseTo(1, 9);
    expect(sol[1]).toBeCloseTo(3, 9);
  });

  it("uses partial pivoting when a diagonal entry is zero", () => {
    const sol = solveLinear([[0, 2], [3, 4]], [6, 17])!;
    expect(sol[0]).toBeCloseTo(5 / 3, 9);
    expect(sol[1]).toBeCloseTo(3, 9);
  });

  it("solves a 4x4 dense system accurately", () => {
    const a = [
      [4, 1, 0, 2],
      [1, 5, 2, 0],
      [0, 2, 6, 1],
      [2, 0, 1, 7],
    ];
    const expected = [1.5, -2, 0.5, 3];
    const b = a.map((row) => row.reduce((sum, v, i) => sum + v * expected[i], 0));
    const sol = solveLinear(a, b)!;
    for (let i = 0; i < expected.length; i++) expect(sol[i]).toBeCloseTo(expected[i], 9);
  });

  it("returns null for singular matrices", () => {
    expect(solveLinear([[0, 0], [1, 2]], [0, 3])).toBeNull();
    expect(solveLinear([[1, 2], [2, 4]], [3, 6])).toBeNull();
    expect(solveLinear([[1, 2, 3], [2, 4, 6], [0, 1, 1]], [1, 2, 3])).toBeNull();
  });

  it("does not mutate input matrix or right-hand side", () => {
    const a = [[0, 2], [3, 4]];
    const b = [6, 17];
    solveLinear(a, b);
    expect(a).toEqual([[0, 2], [3, 4]]);
    expect(b).toEqual([6, 17]);
  });
});
