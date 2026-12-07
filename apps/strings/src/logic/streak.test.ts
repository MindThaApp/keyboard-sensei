import { describe, expect, it } from "vitest";
import { currentStreak, dayKey, longestStreak } from "./streak";

const log = { "2026-12-03": 400, "2026-12-04": 300, "2026-12-05": 900, "2026-12-01": 600, "2026-12-02": 100 };

describe("dayKey", () => {
  it("pads single-digit months and days", () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 11, 31))).toBe("2026-12-31");
  });
});

describe("streaks", () => {
  it("counts back from today when today qualifies", () => {
    expect(currentStreak({ ...log, "2026-12-06": 300 }, new Date(2026, 11, 6), 300)).toBe(4);
  });
  it("keeps yesterday's streak alive until today is over", () => {
    expect(currentStreak(log, new Date(2026, 11, 6), 300)).toBe(3);
  });
  it("is zero after a missed day or on an empty log", () => {
    expect(currentStreak(log, new Date(2026, 11, 8), 300)).toBe(0);
    expect(currentStreak({}, new Date(2026, 11, 6), 300)).toBe(0);
  });
  it("handles year and leap-year boundaries", () => {
    const yearRollover = { "2025-12-30": 300, "2025-12-31": 300, "2026-01-01": 300 };
    expect(currentStreak(yearRollover, new Date(2026, 0, 1), 300)).toBe(3);
    expect(longestStreak(yearRollover, 300)).toBe(3);

    const leapRollover = { "2024-02-28": 300, "2024-02-29": 300, "2024-03-01": 300 };
    expect(currentStreak(leapRollover, new Date(2024, 2, 1), 300)).toBe(3);
    expect(longestStreak(leapRollover, 300)).toBe(3);
  });
  it("finds the longest run across multiple separated streaks", () => {
    expect(longestStreak(log, 300)).toBe(3);
    const multi = {
      "2026-05-10": 400,
      "2026-05-01": 300,
      "2026-05-02": 300,
      "2026-05-11": 400,
      "2026-05-12": 400,
      "2026-05-13": 400,
      "2026-05-05": 200,
    };
    expect(longestStreak(multi, 300)).toBe(4);
  });
  it("returns 0 when no day reaches the threshold", () => {
    expect(longestStreak({}, 300)).toBe(0);
    expect(longestStreak({ "2026-12-01": 120, "2026-12-02": 299 }, 300)).toBe(0);
  });
});
