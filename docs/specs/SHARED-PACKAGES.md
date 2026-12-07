# Shared workspace packages

MIDI Portal (apps/web, piano) and the strings app (apps/strings) are built from the same
monorepo. Everything instrument-specific that is not piano lives in workspace packages so
either app can consume it. Packages are TypeScript source (`exports` point at `src/*.ts`),
consumed with `"@keyboard-sensei/<name>": "workspace:*"`; add a `references` entry in your
`tsconfig.json` for each one you import.

## `@keyboard-sensei/course-content` (new)

The guitar and violin courses: lessons, exercises, tiers and unlock chains.

```ts
import { buildGuitarCourse, buildViolinCourse, type Course } from "@keyboard-sensei/course-content";

interface Course {
  instrument: "guitar" | "violin";
  lessons: Lesson[];        // display order; unlock chains, tier, skills and estimatedMinutes already applied
  exercises: MidiExercise[]; // every exerciseId referenced by a lesson section
}
```

- Types (`Lesson`, `LessonSection`, `MidiExercise`, `GuitarHint`, `ViolinHint`, ...) come from
  `@keyboard-sensei/shared-types`; validate with `validateLesson` / `validateMidiExercise` /
  `violinExerciseProblems` from `@keyboard-sensei/lesson-engine`.
- Content format: a lesson is an ordered list of sections (markdown, theory-card, notation,
  midi-exercise, quiz). Ids are permanent database keys: never rename one. Guitar ids start
  `guitar-`, violin ids `violin-`. No course lesson requires a piano lesson.
- Guitar has two paths (`guitar-foundations`, `guitar-chords-rhythm`); violin has
  `violin-foundations` then `violin-technique` (tiers 3-4).
- `COURSE_LESSON_TIERS` and `validateCourseTiers(lessons)` are exported for tests.
- Subpath `@keyboard-sensei/course-content/authoring` exports the lesson-authoring helpers
  (`defineLesson`, `chainLessons`, `midiSection`, `quiz`, `rewards`, `drill`, `midi`, `vexKey`,
  `estimateLessonMinutes`, ...). The piano API uses the same helpers for its own content.
- Builders run synchronously at call time and are cheap (a few ms); call once at startup.
- Serving: the piano API serves only the piano course. Set `COURSE_PACKS="piano,guitar,violin"`
  on an API process that should also serve and seed the string courses (default `piano`).

## `@keyboard-sensei/audio-analysis`

Pitch detection and microphone grading, DOM-free (pure TypeScript, no Web Audio types).

- Root: `FrameAnalyser`, `ANALYSIS_PROFILES` (`piano`, `guitar`, `violin`, `tuner`), YIN/pYIN pitch
  (`yin.ts`, `pyin.ts`), onset detection, `NoteTracker` and the segmenter, calibration helpers,
  and the tuner maths (`tuner.ts`).
- `/chord`: strum and chord detection (`analyseStrums`).
- `/mic` (new home of the former `apps/web/src/audio/mic` engine):
  - `MicProcessorCore`: the per-frame processor that runs inside an AudioWorklet (messages
    `ToMainMessage` / `FromMainMessage`, frames `MicFrame`).
  - `MicNoteSource`: turns `MicNoteFrame`s into `PerformedNote`s for `scoreMidiExercise`
    (from `@keyboard-sensei/midi-engine`); `onPerfClock` maps worklet time to `performance.now()`.
  - `StrumSession`: chord/strum grading. `MicProfileId = "piano" | "guitar" | "violin"`.
- `/testing`: synthetic signal helpers for tests.

The browser glue (getUserMedia, AudioWorklet loader, device calibration store, permission
notice, `useTuner`, `MicSetup`) stays in `apps/web/src/audio/mic` and `components/mic`,
`components/tuner`; the strings app writes its own thin glue against the engine above (or
copies the web glue, which is about 400 lines).

## `@keyboard-sensei/music-theory`

Instrument theory: `guitar` (tunings, `fretToMidi`, chord shapes, barre chords),
`@keyboard-sensei/music-theory/violin` (finger patterns, `fingerboardY`, `printedMarks`) and
general helpers (`midiNoteToName`, chord symbols, tunings). `@keyboard-sensei/shared-types`
holds `GuitarHint` / `ViolinHint` and the lesson types.

## `@keyboard-sensei/instrument-ui` (new, React)

Staff notation (`NotationRenderer`, `NoteData`, `midiToVexKey`; VexFlow, with violin finger/bow marks), fretboard, chord diagram, guitar tab/notation, violin fingerboard and violin notation helpers. The web app re-exports `NotationRenderer` from here.
Text is looked up through a translator the host registers once:

```ts
import { setTranslator } from "@keyboard-sensei/instrument-ui";
setTranslator((key, params) => myI18n.t(key, params));
```

`INSTRUMENT_UI_STRINGS_EN` lists every key the components use with its English text, which is
also the fallback when no translator is registered.

## Other packages the strings app can use unchanged

`@keyboard-sensei/midi-engine` (scoring, adapters), `@keyboard-sensei/lesson-engine`,
`@keyboard-sensei/piano-check` and `piano-tuning` are piano-only and not needed there.

## Rules for changes

Only the MIDI Portal side edits `packages/`. If the strings app needs an API change, ask for
it rather than patching a package in place, so the two apps never diverge.
