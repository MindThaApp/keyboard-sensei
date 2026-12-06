import { describe, expect, it } from "vitest";
import { currentStreak, longestStreak } from "./streak";

const log = { "2026-12-03": 400, "2026-12-04": 300, "2026-12-05": 900, "2026-12-01": 600, "2026-12-02": 100 };
describe("streaks", () => {
  it("counts back from today when today qualifies", () => {
    expect(currentStreak({ ...log, "2026-12-06": 300 }, new Date(2026, 11, 6), 300)).toBe(4);
  });
  it("keeps yesterday's streak alive until today is over", () => {
    expect(currentStreak(log, new Date(2026, 11, 6), 300)).toBe(3);
  });
  it("is zero after a missed day", () => {
    expect(currentStreak(log, new Date(2026, 11, 8), 300)).toBe(0);
  });
  it("finds the longest run", () => {
    expect(longestStreak(log, 300)).toBe(3);
  });
});
