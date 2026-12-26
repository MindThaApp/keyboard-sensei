import { describe, expect, it } from "vitest";
import {
  B_KNOTS, fitInharmonicity, HIGHEST_PIANO_MIDI, inharmonicityAt, LOWEST_PIANO_MIDI, TYPICAL_INHARMONICITY,
  TYPICAL_LOG10_B, type InharmonicityModel,
} from "./index.js";

describe("inharmonicityAt", () => {
  it("matches the typical knot values at A0, E2, A4, and C8", () => {
    expect(B_KNOTS).toEqual([LOWEST_PIANO_MIDI, 40, 69, HIGHEST_PIANO_MIDI]);
    expect(TYPICAL_INHARMONICITY.sampleCount).toBe(0);
    B_KNOTS.forEach((midi, i) => {
      expect(Math.log10(inharmonicityAt(TYPICAL_INHARMONICITY, midi))).toBeCloseTo(TYPICAL_LOG10_B[i], 9);
    });
  });

  it("interpolates linearly in log10(B) between knots", () => {
    const midBass = (B_KNOTS[0] + B_KNOTS[1]) / 2;
    expect(Math.log10(inharmonicityAt(TYPICAL_INHARMONICITY, midBass))).toBeCloseTo(
      (TYPICAL_LOG10_B[0] + TYPICAL_LOG10_B[1]) / 2,
      9,
    );
    const midTenor = (B_KNOTS[1] + B_KNOTS[2]) / 2;
    expect(Math.log10(inharmonicityAt(TYPICAL_INHARMONICITY, midTenor))).toBeCloseTo(
      (TYPICAL_LOG10_B[1] + TYPICAL_LOG10_B[2]) / 2,
      9,
    );
    const quarterTreble = B_KNOTS[2] + (B_KNOTS[3] - B_KNOTS[2]) * 0.25;
    expect(Math.log10(inharmonicityAt(TYPICAL_INHARMONICITY, quarterTreble))).toBeCloseTo(
      TYPICAL_LOG10_B[2] * 0.75 + TYPICAL_LOG10_B[3] * 0.25,
      9,
    );
  });

  it("clamps notes below A0 and above C8 to the outer knots", () => {
    expect(inharmonicityAt(TYPICAL_INHARMONICITY, 10)).toBeCloseTo(
      inharmonicityAt(TYPICAL_INHARMONICITY, LOWEST_PIANO_MIDI),
      12,
    );
    expect(inharmonicityAt(TYPICAL_INHARMONICITY, 120)).toBeCloseTo(
      inharmonicityAt(TYPICAL_INHARMONICITY, HIGHEST_PIANO_MIDI),
      12,
    );
  });

  it("is continuous across interior knots", () => {
    for (const knot of [B_KNOTS[1], B_KNOTS[2]]) {
      const below = inharmonicityAt(TYPICAL_INHARMONICITY, knot - 1e-4);
      const at = inharmonicityAt(TYPICAL_INHARMONICITY, knot);
      const above = inharmonicityAt(TYPICAL_INHARMONICITY, knot + 1e-4);
      expect(Math.abs(below - at) / at).toBeLessThan(1e-3);
      expect(Math.abs(above - at) / at).toBeLessThan(1e-3);
    }
  });
});

describe("fitInharmonicity", () => {
  it("falls back to the typical piano when given no samples", () => {
    const model = fitInharmonicity([]);
    expect(model.sampleCount).toBe(0);
    expect(model.log10BAtKnots).toEqual([...TYPICAL_LOG10_B]);
  });

  it("ignores non-positive and non-finite B values", () => {
    const model = fitInharmonicity([
      { midi: 21, inharmonicityB: 0 },
      { midi: 40, inharmonicityB: -1e-4 },
      { midi: 69, inharmonicityB: Number.NaN },
      { midi: 108, inharmonicityB: Number.POSITIVE_INFINITY },
    ]);
    expect(model.sampleCount).toBe(0);
    expect(model.log10BAtKnots).toEqual([...TYPICAL_LOG10_B]);
  });

  it("counts only usable samples when mixed with invalid ones", () => {
    const model = fitInharmonicity([
      { midi: 40, inharmonicityB: -1e-4 },
      { midi: 69, inharmonicityB: 10 ** -3.1 },
      { midi: 81, inharmonicityB: Number.NaN },
    ]);
    expect(model.sampleCount).toBe(1);
    expect(model.log10BAtKnots[2]).toBeGreaterThan(TYPICAL_LOG10_B[2]);
  });

  it("recovers exact knot values when sampled at all knots with zero prior", () => {
    const targetLog10 = [-3.1, -3.6, -2.9, -1.5];
    const samples = B_KNOTS.map((midi, i) => ({ midi, inharmonicityB: 10 ** targetLog10[i] }));
    const model = fitInharmonicity(samples, 0);
    expect(model.sampleCount).toBe(4);
    targetLog10.forEach((v, i) => expect(model.log10BAtKnots[i]).toBeCloseTo(v, 9));
  });

  it("recovers a known piecewise-linear model from interior samples", () => {
    const truth: InharmonicityModel = { log10BAtKnots: [-3.2, -3.7, -3.0, -1.6], sampleCount: 4 };
    const midis = [21, 30, 40, 52, 60, 69, 80, 92, 108];
    const samples = midis.map((midi) => ({ midi, inharmonicityB: inharmonicityAt(truth, midi) }));
    const fitted = fitInharmonicity(samples, 0);
    expect(fitted.sampleCount).toBe(midis.length);
    for (let m = LOWEST_PIANO_MIDI; m <= HIGHEST_PIANO_MIDI; m++) {
      expect(Math.log10(inharmonicityAt(fitted, m))).toBeCloseTo(Math.log10(inharmonicityAt(truth, m)), 9);
    }
  });

  it("pulls fitted knots closer to the typical piano as priorWeight increases", () => {
    const samples = [{ midi: 69, inharmonicityB: 10 ** -2.5 }];
    const weakPrior = fitInharmonicity(samples, 0.01);
    const strongPrior = fitInharmonicity(samples, 1.0);
    const distWeak = Math.abs(weakPrior.log10BAtKnots[2] - TYPICAL_LOG10_B[2]);
    const distStrong = Math.abs(strongPrior.log10BAtKnots[2] - TYPICAL_LOG10_B[2]);
    expect(distStrong).toBeLessThan(distWeak);
  });

  it("stays well-behaved across all 88 keys when only one register is measured", () => {
    const samples = [
      { midi: 65, inharmonicityB: 10 ** -3.2 },
      { midi: 69, inharmonicityB: 10 ** -3.1 },
      { midi: 73, inharmonicityB: 10 ** -3.0 },
    ];
    const model = fitInharmonicity(samples);
    expect(model.sampleCount).toBe(3);
    for (let m = LOWEST_PIANO_MIDI; m <= HIGHEST_PIANO_MIDI; m++) {
      const b = inharmonicityAt(model, m);
      expect(Number.isFinite(b)).toBe(true);
      expect(b).toBeGreaterThan(0);
    }
    // Unmeasured bass knot stays at the typical prior.
    expect(model.log10BAtKnots[0]).toBeCloseTo(TYPICAL_LOG10_B[0], 6);
  });
});
