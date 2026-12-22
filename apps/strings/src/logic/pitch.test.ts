import { describe, expect, it } from "vitest";
import { VIOLIN_STRINGS, describeCents, needlePosition, readString, tuneState, centsFromTarget } from "./pitch";

describe("VIOLIN_STRINGS", () => {
  it("lists G3, D4, A4, E5 in ascending perfect fifths", () => {
    expect(VIOLIN_STRINGS.map((s) => s.name)).toEqual(["G", "D", "A", "E"]);
    expect(VIOLIN_STRINGS.map((s) => s.midi)).toEqual([55, 62, 69, 76]);
  });
});

describe("readString", () => {
  it("picks the nearest string and reports cents", () => {
    const r = readString(441, 440)!;
    expect(r.string.name).toBe("A");
    expect(r.cents).toBeCloseTo(3.93, 1);
    expect(r.targetHz).toBeCloseTo(440, 5);
  });
  it("finds all four open strings accurately", () => {
    expect(readString(195.998)!.string.name).toBe("G");
    const d = readString(293.665)!;
    expect(d.string.name).toBe("D");
    expect(Math.abs(d.cents)).toBeLessThan(0.1);
    expect(readString(440)!.string.name).toBe("A");
    const e = readString(650)!;
    expect(e.string.name).toBe("E");
    expect(e.cents).toBeLessThan(-20);
  });
  it("respects a locked string and a different reference pitch", () => {
    const r = readString(293.66, 440, "A")!;
    expect(r.string.name).toBe("A");
    expect(r.cents).toBeLessThan(-600);
    const ref442 = readString(442, 442)!;
    expect(ref442.cents).toBeCloseTo(0, 5);
    expect(ref442.targetHz).toBeCloseTo(442, 5);
  });
  it("returns null without a usable pitch", () => {
    expect(readString(null)).toBeNull();
    expect(readString(0)).toBeNull();
    expect(readString(-220)).toBeNull();
    expect(readString(Number.NaN)).toBeNull();
  });
  it("locks any of the four violin strings regardless of input frequency", () => {
    for (const s of VIOLIN_STRINGS) {
      const r = readString(440, 440, s.name)!;
      expect(r.string.name).toBe(s.name);
      expect(r.string.midi).toBe(s.midi);
    }
  });
  it("picks the nearest open string across the violin register", () => {
    // 240 Hz is closer to G3 (196 Hz) or D4 (293.66 Hz)? In pitch space: log2(240/196)=0.292 oct, log2(293.66/240)=0.291 oct -> D4
    expect(readString(240)!.string.name).toBe("D");
    expect(readString(239)!.string.name).toBe("G");
  });
});

describe("display helpers", () => {
  it("classifies tune state with a ±5 cent window and custom windows", () => {
    expect(tuneState(0)).toBe("in-tune");
    expect(tuneState(4.9)).toBe("in-tune");
    expect(tuneState(5)).toBe("in-tune");
    expect(tuneState(-5)).toBe("in-tune");
    expect(tuneState(6)).toBe("sharp");
    expect(tuneState(-12)).toBe("flat");
    expect(tuneState(8, 10)).toBe("in-tune");
    expect(tuneState(-10.1, 10)).toBe("flat");
  });
  it("clamps the needle to [-1, 1]", () => {
    expect(needlePosition(0)).toBe(0);
    expect(needlePosition(25)).toBe(0.5);
    expect(needlePosition(-25)).toBe(-0.5);
    expect(needlePosition(50)).toBe(1);
    expect(needlePosition(95)).toBe(1);
    expect(needlePosition(-80)).toBe(-1);
  });
  it("describes offsets in words including singular and custom windows", () => {
    expect(describeCents(0)).toBe("In tune");
    expect(describeCents(4.9)).toBe("In tune");
    expect(describeCents(12.4)).toBe("12 cents sharp");
    expect(describeCents(-5.6)).toBe("6 cents flat");
    expect(describeCents(1, 0)).toBe("1 cent sharp");
    expect(describeCents(-1, 0)).toBe("1 cent flat");
    expect(describeCents(9, 10)).toBe("In tune");
  });
  it("centsFromTarget is signed and respects reference pitch", () => {
    expect(centsFromTarget(440, 69)).toBeCloseTo(0, 6);
    expect(centsFromTarget(440 * 2 ** (10 / 1200), 69)).toBeCloseTo(10, 6);
    expect(centsFromTarget(440 * 2 ** (-25 / 1200), 69)).toBeCloseTo(-25, 6);
    expect(centsFromTarget(442, 69, 442)).toBeCloseTo(0, 6);
  });
});
