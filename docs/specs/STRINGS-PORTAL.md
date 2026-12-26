# Strings Portal: violin app

Status: draft, 2026-12-06. Working name "Strings Portal" (one constant, `apps/strings/src/config/app.ts`, so it can change). Violin first; viola, cello and possibly guitar later.

Decision: violin leaves the piano app (which becomes MIDI Portal) and becomes its own app in `apps/strings`.

## 1. Audience

Beginner to intermediate violinists who practise alone with a phone, tablet or PC microphone. No teacher in the room, no sensors, no special hardware. They need to know three things quickly: is my string in tune, is my finger in the right place, and is my rhythm steady.

## 2. Core loop

1. **Tune.** Open the app, tune G D A E against the string targets.
2. **Warm up.** Short open-string and scale drills.
3. **Lesson.** Read the explanation, see the fingerboard and the notation.
4. **Play along.** Play the exercise. The app listens and shows live intonation (cents) and rhythm for each note.
5. **Progress.** Results, best scores, practice time and streak.

Each step is one tap from the previous one. The home screen always offers "Continue" at the right step.

## 3. Features

| Feature | Detail |
|---|---|
| Violin tuner | Chromatic. Shows the nearest string target (G3, D4, A4, E5), a needle and a numeric offset in cents, "settled" indicator, adjustable reference pitch (default A4 = 440 Hz, 430-450). Can lock a string. |
| Intonation meter | Per-note offset in cents, colour plus text plus arrow (never colour alone). Tolerance tightens by tier (40, 30, 25 cents) as authored in the course. |
| Bowing / rhythm feedback | Onset timing against the beat (early/late in ms), note length against the written value. Bowing marks from the course are shown as hints, not graded. |
| Course | Existing violin content, tiers 1-5 (first steps to the second finger pattern, rhythm and bowing, and the technique tiers). All lessons are open, so a returning player can start anywhere; the app marks the next unfinished one. A lesson is done when every exercise reaches its pass mark (70). |
| Practice timer and streaks | An attempt counts only when at least a third of its notes were heard. A day counts for the streak at 5 minutes by default; the goal is a setting (1-120 minutes). |
| Recordings of your own practice | Optional, off by default. Stored on the device only (IndexedDB), listed with date and lesson, deletable one by one or all at once. Never uploaded. |
| Settings | Reference pitch, microphone choice and calibration, language, text size, reduced motion, theme. |

## 4. Privacy

Microphone audio is processed on the device only and is never uploaded. Only derived numbers (frequency, level, onset time) leave the audio thread. Recordings, progress and settings live in local storage. No account is needed. No analytics in the first version.

## 5. Platforms

- **Web** (PWA, installable, works offline after first load).
- **Capacitor 8** for Android and iOS tablets and phones (same web build, microphone permission via the system dialog).
- **Offline Windows package** built the same way as the piano app's (`docs/windows.md`).

The build must run without a server: the course ships inside the app as a generated JSON file.

## 6. Accessibility

- Every interactive element is reachable and operable by keyboard and screen reader, with visible focus.
- Intonation is always shown three ways: position, text ("12 cents sharp") and arrow. Colour is never the only carrier.
- Live regions announce tuner state on change only (not every frame); a "speak offsets" option can be turned on.
- Touch targets are at least 44 px. Text scales to 200% without loss.
- `prefers-reduced-motion` turns motion into instant state changes; the needle still updates.
- Contrast meets WCAG AA in light and dark themes.
- Left-to-right and right-to-left layouts (logical CSS properties throughout).

## 7. Languages

Top 20 by speakers, same set as the piano app: English, Mandarin Chinese, Hindi, Spanish, French, Arabic, Bengali, Portuguese, Russian, Urdu, Indonesian, German, Japanese, Swahili, Marathi, Telugu, Turkish, Tamil, Vietnamese, Korean. Strings live in `apps/strings/src/i18n/locales/<code>.json` (codes: en zh hi es fr ar bn pt ru ur id de ja sw mr te tr ta vi ko), keyed, with `en.json` as the source and fallback for any missing key. The language follows the device unless chosen in Settings; Arabic and Urdu switch the page to right-to-left. `pnpm locales` checks every locale file for missing, empty or unknown keys and for changed `{placeholders}`. Course text (lesson titles and explanations) is still English and is a separate translation pass.

## 8. Interface quality

- 60 fps target: the meter is drawn from a single `requestAnimationFrame` loop reading the latest analysis frame; React does not re-render per audio frame.
- One easing curve for all motion (`cubic-bezier(0.22, 1, 0.36, 1)`), one set of durations.
- Motion is interruptible: transitions are CSS transitions or springs that can retarget mid-flight; nothing blocks input.
- Placeholders (skeletons) until data arrives, with reserved space so layout does not jump.
- Optimistic, instant feedback on every tap (under 100 ms).

## 9. Architecture

```
apps/strings
  scripts/export-course.ts   builds src/data/violin-course.json from the existing content (read-only)
  src/config/app.ts          APP_NAME and other single-source constants
  src/audio/                 mic capture, analysis frame source (uses @keyboard-sensei/audio-analysis)
  src/logic/                 pure logic with unit tests: pitch, intonation, rhythm, streaks, string matching
  src/ui/                    shell, tuner, play-along, progress
  src/i18n/                  keyed strings
  src/storage/               progress and settings
```

Shared code: until the shared packages land (see `docs/specs/SHARED-PACKAGES.md` on `midi/portal`), the app imports `@keyboard-sensei/audio-analysis` and the course types from their current locations, read-only. The course content is exported by a script from the current API content module. When the shared course-format and audio packages exist, the imports switch to them; the script is the only place that touches the old location.

## 10. First release scope

In: shell, tuner, intonation play-along over the course, progress, practice timer and streak. Out (later): recordings playback UI polish, viola/cello, guitar, cloud sync, teacher sharing.

## 11. Adapters to swap when the shared packages land

| Adapter | Location | Replace with |
|---|---|---|
| Course export (lessons and exercises as JSON) | `scripts/export-course.ts` | The shared course-content format package. |
| Audio analysis (pitch, note tracking) | imports of `@keyboard-sensei/audio-analysis` via aliases in `vite.config.ts`, `vitest.config.ts`, `tsconfig.json` | The shared audio package. Aliases point at `packages/*/src`. |
| Microphone capture | `src/audio/mic.ts` (inline worklet that forwards blocks to the analyser) | The shared mic pipeline. |
| Tuner and string matching | `src/logic/pitch.ts` | The shared tuner module. |

## 12. Decisions and open questions

Decided (2026-12-06): tiers are shown to learners as 1-5 (internal ids stay 0-4); the streak goal is configurable in Settings, default 5 minutes (recommended: short enough to keep a habit, long enough to mean real playing).

Decided (2026-12-26): the name is Strings Portal and the app id is `com.mindthaapp.strings`. Suggested store title: "Strings Portal: Learn Violin".

Still open:

- Check that the name is free in the Google Play and Microsoft Store apps before publishing.

## 13. Status (2026-12-22)

Built and checked in a desktop browser with synthesised violin audio fed in as the microphone:

- Tuner with string lock and adjustable A4.
- Full lessons: text, staff notation (finger numbers, bowings, slurs, positions), fingerboard, play-along exercises and quizzes.
- Play-along: count-in, visual beat, live meter, 60/80/100% tempo, "Hear it first", per-note pitch, timing and length feedback. The click stops after the count-in unless turned on, because the microphone hears it from a speaker.
- Microphone check: sets the noise gate, checks the playing level and measures the delay from its own clicks; the delay can also be typed in.
- Progress, streak, optional on-device recordings, settings (microphone, A4, language, theme, motion).
- 20 interface languages, complete (`pnpm locales --strict`).
- Offline after one visit: the build writes the full file list into the cache worker.

Not done:

- Tests on real phones, tablets and violins, including the click-delay measurement.
- Android, iOS and Windows packages: after the web version has been tried with a real violin.
- Translation of the course text. It is shown in English and marked as English for screen readers.
- Native-speaker review of the interface translations.
- "Speak offsets" option and text-size setting from sections 3 and 6.
