import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_PREFIX } from "../config/app";
import {
  DEFAULT_SETTINGS,
  EMPTY_PROGRESS,
  loadProgress,
  loadSettings,
  saveProgress,
  saveSettings,
  withAttempt,
  withPractice,
} from "./store";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("progress store", () => {
  it("keeps the best score and adds practice time without mutating input", () => {
    const start = EMPTY_PROGRESS;
    let p = withAttempt(start, "x", 60);
    p = withAttempt(p, "x", 40);
    p = withAttempt(p, "x", 85);
    p = withPractice(withPractice(p, "2026-12-06", 100), "2026-12-06", 50);
    p = withPractice(p, "2026-12-07", 200);
    expect(p.best.x).toBe(85);
    expect(p.practice["2026-12-06"]).toBe(150);
    expect(p.practice["2026-12-07"]).toBe(200);
    expect(start.best).toEqual({});
    expect(start.practice).toEqual({});
  });
  it("round-trips progress through local storage", () => {
    saveProgress(withAttempt(EMPTY_PROGRESS, "y", 80));
    expect(loadProgress().best.y).toBe(80);
  });
  it("round-trips settings through local storage", () => {
    const custom = { ...DEFAULT_SETTINGS, a4: 442, theme: "dark" as const, reducedMotion: true, language: "de", streakMinutes: 15 };
    saveSettings(custom);
    expect(loadSettings()).toEqual(custom);
  });
  it("preserves unrelated keys when recording attempts and practice", () => {
    const p1 = withAttempt({ best: { a: 70 }, completed: ["lesson-1"], practice: { "2026-12-01": 60 } }, "b", 90);
    expect(p1.best).toEqual({ a: 70, b: 90 });
    expect(p1.completed).toEqual(["lesson-1"]);
    const p2 = withPractice(p1, "2026-12-02", 120);
    expect(p2.best).toEqual({ a: 70, b: 90 });
    expect(p2.practice).toEqual({ "2026-12-01": 60, "2026-12-02": 120 });
  });
  it("merges partial stored values with defaults and survives corrupt JSON", () => {
    localStorage.setItem(`${STORAGE_PREFIX}:settings`, JSON.stringify({ a4: 443 }));
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, a4: 443 });

    localStorage.setItem(`${STORAGE_PREFIX}:progress`, "{not-valid-json");
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
    localStorage.setItem(`${STORAGE_PREFIX}:settings`, "{broken");
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
  it("handles storage exceptions gracefully", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveProgress(EMPTY_PROGRESS)).not.toThrow();
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow();

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
