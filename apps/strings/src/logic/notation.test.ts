import { describe, expect, it } from "vitest";
import { course } from "../data/course";
import { boardMarks, exerciseStaff, staffKey, uniqueMarks } from "./notation";

const LENGTH: Record<string, number> = { w: 4, hd: 3, h: 2, qd: 1.5, q: 1, "8d": 0.75, "8": 0.5, "16": 0.25 };

describe("notation", () => {
  it("spells notes with sharps or flats", () => {
    expect(staffKey(55)).toBe("g/3");
    expect(staffKey(70)).toBe("a#/4");
    expect(staffKey(70, true)).toBe("bb/4");
  });
  it("fills every bar of every exercise exactly and prints each note once", () => {
    for (const ex of course.exercises) {
      const staff = exerciseStaff(ex);
      const [beats, unit] = staff.timeSignature.split("/").map(Number) as [number, number];
      for (const m of staff.measures) {
        const sum = m.notes.reduce((a, n) => a + LENGTH[n.duration.replace("r", "")]!, 0);
        expect(sum, ex.exerciseId).toBeCloseTo((beats * 4) / unit, 6);
      }
      expect(staff.measures.flatMap((m) => m.notes.flatMap((n) => n.ids ?? [])).sort()).toEqual(ex.expected.map((n) => n.id).sort());
    }
  });
  it("shows one bow direction per slur", () => {
    let slurs = 0;
    for (const ex of course.exercises) {
      let inside = false;
      for (const n of exerciseStaff(ex).measures.flatMap((m) => m.notes)) {
        if (inside) expect(n.violin?.bow, ex.exerciseId).toBeUndefined();
        if (n.violin?.slur === "start") { inside = true; slurs++; }
        if (n.violin?.slur === "end") inside = false;
      }
    }
    expect(slurs).toBeGreaterThan(0);
  });
  it("places every hinted note at or above its open string", () => {
    for (const ex of course.exercises) {
      for (const m of Object.values(boardMarks(ex))) {
        expect(m.offset, ex.exerciseId).toBeGreaterThanOrEqual(0);
        if (m.finger === 0) expect(m.offset, ex.exerciseId).toBe(0);
      }
    }
  });
  it("removes duplicate marks", () => {
    const m = { string: "A", finger: 1, offset: 2 } as const;
    expect(uniqueMarks([m, { ...m }, { ...m, finger: 2, offset: 4 }])).toHaveLength(2);
  });
});
