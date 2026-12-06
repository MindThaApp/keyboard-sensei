import { describe, expect, it } from "vitest";
import { EMPTY_PROGRESS, loadProgress, saveProgress, withAttempt, withPractice } from "./store";

describe("progress store", () => {
  it("keeps the best score and adds practice time", () => {
    let p = withAttempt(EMPTY_PROGRESS, "x", 60);
    p = withAttempt(p, "x", 40);
    p = withPractice(withPractice(p, "2026-12-06", 100), "2026-12-06", 50);
    expect(p.best.x).toBe(60);
    expect(p.practice["2026-12-06"]).toBe(150);
  });
  it("round-trips through local storage", () => {
    saveProgress(withAttempt(EMPTY_PROGRESS, "y", 80));
    expect(loadProgress().best.y).toBe(80);
  });
});
