import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { VIOLIN_OPEN_STRING, printedMarks, type ViolinStringName } from "@keyboard-sensei/music-theory/violin";

export interface ViolinMark {
  finger?: number;
  string?: string;
  position?: number;
  bow?: "down" | "up";
  slur?: "start" | "end";
}
export interface StaffNote {
  ids?: string[];
  keys: string[];
  /** VexFlow duration: "q", "hd", "8", "qr" (rest) ... */
  duration: string;
  violin?: ViolinMark;
}
export interface StaffData {
  timeSignature: string;
  keySignature?: string;
  measures: { notes: StaffNote[] }[];
}
export interface BoardMark {
  string: ViolinStringName;
  finger: number;
  /** Semitones above the open string. */
  offset: number;
}

const CODES: [number, string][] = [[4, "w"], [3, "hd"], [2, "h"], [1.5, "qd"], [1, "q"], [0.75, "8d"], [0.5, "8"], [0.25, "16"]];
const SHARP = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
const FLAT = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"];
const MAJOR = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];

export const staffKey = (midi: number, flats = false): string => `${(flats ? FLAT : SHARP)[midi % 12]}/${Math.floor(midi / 12) - 1}`;

/** Splits a length in quarter notes into printable values, longest first. */
function codes(quarters: number): string[] {
  const out: string[] = [];
  let left = quarters;
  while (left > 1e-6) {
    const hit = CODES.find(([v]) => v <= left + 1e-6);
    if (!hit) break;
    out.push(hit[1]);
    left -= hit[0];
  }
  return out;
}

const hintsOf = (exercise: MidiExercise) => (exercise.techniqueHints ?? {}) as Record<string, ViolinMark | undefined>;

/** One treble staff for an exercise, with rests filled in. A beat is one `beatUnit` note, so 6/8 counts in eighths. */
export function exerciseStaff(exercise: MidiExercise): StaffData {
  const perBar = exercise.beatsPerBar ?? 4;
  const unit = exercise.beatUnit ?? 4;
  const quarters = (beats: number) => (beats * 4) / unit;
  const fifths = exercise.keySignature?.fifths ?? 0;
  const notes = [...exercise.expected].sort((a, b) => a.startBeat - b.startBeat);
  const hints = hintsOf(exercise);
  const marks = printedMarks(notes.map((n) => hints[n.id]) as Parameters<typeof printedMarks>[0]) as (ViolinMark | undefined)[];
  // One bow stroke per slur: only its first note shows the direction.
  let slurred = false;
  for (const m of marks) {
    if (!m) continue;
    if (slurred) delete m.bow;
    if (m.slur) slurred = m.slur === "start";
  }
  const end = Math.max(...notes.map((n) => n.startBeat + n.durationBeats));
  const measures: StaffData["measures"] = Array.from({ length: Math.ceil(end / perBar - 1e-6) }, () => ({ notes: [] }));
  let cursor = 0;
  const restUntil = (to: number) => {
    while (to - cursor > 1e-6) {
      const bar = Math.floor(cursor / perBar + 1e-6);
      const stop = Math.min(to, (bar + 1) * perBar);
      for (const c of codes(quarters(stop - cursor))) measures[bar]!.notes.push({ keys: ["b/4"], duration: `${c}r` });
      cursor = stop;
    }
  };
  notes.forEach((n, i) => {
    restUntil(n.startBeat);
    const bar = Math.floor(n.startBeat / perBar + 1e-6);
    measures[bar]!.notes.push({
      ids: [n.id],
      keys: [staffKey(n.note, fifths < 0)],
      duration: codes(quarters(n.durationBeats))[0] ?? "q",
      ...(marks[i] ? { violin: marks[i] } : {}),
    });
    cursor = n.startBeat + n.durationBeats;
  });
  restUntil(measures.length * perBar);
  return { timeSignature: `${perBar}/${unit}`, ...(fifths ? { keySignature: MAJOR[fifths + 7] } : {}), measures };
}

/** Where each note of an exercise is stopped on the fingerboard, by note id. */
export function boardMarks(exercise: MidiExercise): Record<string, BoardMark> {
  const hints = hintsOf(exercise);
  const out: Record<string, BoardMark> = {};
  for (const n of exercise.expected) {
    const h = hints[n.id];
    if (!h?.string || h.finger === undefined) continue;
    const string = h.string as ViolinStringName;
    out[n.id] = { string, finger: h.finger, offset: n.note - VIOLIN_OPEN_STRING[string] };
  }
  return out;
}

export const markKey = (m: BoardMark): string => `${m.string}-${m.offset}-${m.finger}`;

export function uniqueMarks(marks: readonly BoardMark[]): BoardMark[] {
  return [...new Map(marks.map((m) => [markKey(m), m])).values()];
}
