import { describe, expect, it } from "vitest";
import { describeCents, needlePosition, readString, tuneState, centsFromTarget } from "./pitch";

describe("readString", () => {
  it("picks the nearest string and reports cents", () => {
    const r = readString(441, 440)!;
    expect(r.string.name).toBe("A");
    expect(r.cents).toBeCloseTo(3.93, 1);
  });
  it("finds the G string around 195 Hz and flat E near 650 Hz", () => {
    expect(readString(195.998)!.string.name).toBe("G");
    const e = readString(650)!;
    expect(e.string.name).toBe("E");
    expect(e.cents).toBeLessThan(-20);
  });
  it("respects a locked string and a different reference pitch", () => {
    const r = readString(293.66, 440, "A")!;
    expect(r.string.name).toBe("A");
    expect(r.cents).toBeLessThan(-600);
    expect(readString(442, 442)!.cents).toBeCloseTo(0, 5);
  });
  it("returns null without a pitch", () => {
    expect(readString(null)).toBeNull();
    expect(readString(0)).toBeNull();
  });
});

describe("display helpers", () => {
  it("classifies tune state with a ±5 cent window", () => {
    expect(tuneState(4.9)).toBe("in-tune");
    expect(tuneState(-5)).toBe("in-tune");
    expect(tuneState(6)).toBe("sharp");
    expect(tuneState(-12)).toBe("flat");
  });
  it("clamps the needle", () => {
    expect(needlePosition(25)).toBe(0.5);
    expect(needlePosition(-80)).toBe(-1);
  });
  it("describes offsets in words", () => {
    expect(describeCents(0)).toBe("In tune");
    expect(describeCents(12.4)).toBe("12 cents sharp");
    expect(describeCents(-5.6)).toBe("6 cents flat");
  });
  it("centsFromTarget is signed", () => {
    expect(centsFromTarget(440 * 2 ** (10 / 1200), 69)).toBeCloseTo(10, 6);
  });
});
