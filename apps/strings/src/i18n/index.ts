import { APP_NAME } from "../config/app";

/** English is the source and the fallback; other languages are added as locale files with the same keys. */
export const en = {
  "app.name": APP_NAME,
  "nav.tune": "Tune",
  "nav.learn": "Learn",
  "nav.progress": "Progress",
  "tuner.title": "Violin tuner",
  "tuner.start": "Start listening",
  "tuner.stop": "Stop",
  "tuner.hint": "Play an open string. The app picks the nearest one.",
  "tuner.auto": "Auto",
  "tuner.reference": "Reference A4 (Hz)",
  "tuner.privacy": "Sound is analysed on this device and never leaves it.",
  "learn.title": "Course",
  "learn.tier": "Tier {n}",
  "learn.exercises": "{n} exercises",
  "learn.back": "Back",
  "play.start": "Play along",
  "play.countIn": "Count-in: {n}",
  "play.listening": "Listening",
  "play.again": "Try again",
  "play.score": "Score {n}",
  "progress.title": "Progress",
  "progress.streak": "Day streak",
  "progress.today": "Today",
  "progress.minutes": "{n} min",
  "progress.streakGoal": "Minutes a day for the streak",
  "progress.longest": "Longest streak",
  "progress.completed": "Exercises with a score",
  "mic.denied": "Microphone access is blocked. Allow it in your browser or device settings, then try again.",
  "mic.not-found": "No microphone was found.",
  "mic.unsupported": "This browser cannot listen to the microphone.",
  "mic.failed": "The microphone could not be started.",
} as const;
export type MessageKey = keyof typeof en;

export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}
