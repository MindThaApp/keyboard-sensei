import { STORAGE_PREFIX, STREAK_MINUTES } from "../config/app";
import type { PracticeLog } from "../logic/streak";

export interface Progress {
  /** Best score per exercise id. */
  best: Record<string, number>;
  /** Lessons finished (every exercise attempted at least once). */
  completed: string[];
  practice: PracticeLog;
}
export interface Settings {
  a4: number;
  theme: "system" | "light" | "dark";
  reducedMotion: boolean;
  /** "auto" follows the device language. */
  language: string;
  /** Keep a recording of each play-along attempt on this device. Off by default. */
  recordPractice: boolean;
  /** Listened minutes that make a day count for the streak. */
  streakMinutes: number;
  /** Keep the click going after the count-in. Off by default: from a speaker it is heard by the microphone. */
  metronome: boolean;
  /** Chosen microphone, "" for the system default. */
  micId: string;
  /** Noise gate from the microphone check, dBFS; null until checked. */
  gateDb: number | null;
  /** Measured or typed-in delay between a beat and the note arriving, ms; null = estimate it. */
  latencyMs: number | null;
}

export const DEFAULT_SETTINGS: Settings = { a4: 440, theme: "system", reducedMotion: false, language: "auto", recordPractice: false, streakMinutes: STREAK_MINUTES, metronome: false, micId: "", gateDb: null, latencyMs: null };
export const EMPTY_PROGRESS: Progress = { best: {}, completed: [], practice: {} };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}:${key}`);
    return raw ? { ...fallback, ...(JSON.parse(raw) as object) } : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}:${key}`, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode, full): the app still works for this session */
  }
}

export const loadProgress = (): Progress => read("progress", EMPTY_PROGRESS);
export const saveProgress = (p: Progress): void => write("progress", p);
export const loadSettings = (): Settings => read("settings", DEFAULT_SETTINGS);
export const saveSettings = (s: Settings): void => write("settings", s);

/** Pure update: records an attempt's score. */
export function withAttempt(p: Progress, exerciseId: string, score: number): Progress {
  return { ...p, best: { ...p.best, [exerciseId]: Math.max(p.best[exerciseId] ?? 0, score) } };
}
/** Pure update: adds listened seconds to a day. */
export function withPractice(p: Progress, day: string, seconds: number): Progress {
  return { ...p, practice: { ...p.practice, [day]: (p.practice[day] ?? 0) + seconds } };
}
