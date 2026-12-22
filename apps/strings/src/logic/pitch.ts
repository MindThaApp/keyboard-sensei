import { frequencyToMidi, midiToFrequency } from "@keyboard-sensei/audio-analysis";

export interface ViolinString {
  name: "G" | "D" | "A" | "E";
  midi: number;
}
/** Open strings, low to high: G3 D4 A4 E5. */
export const VIOLIN_STRINGS: readonly ViolinString[] = [
  { name: "G", midi: 55 },
  { name: "D", midi: 62 },
  { name: "A", midi: 69 },
  { name: "E", midi: 76 },
];

/** Signed offset of a frequency from a target note, in cents (positive = sharp). */
export function centsFromTarget(frequency: number, targetMidi: number, a4 = 440): number {
  return (frequencyToMidi(frequency, a4) - targetMidi) * 100;
}

export interface StringReading {
  string: ViolinString;
  cents: number;
  targetHz: number;
}

/** Nearest open string (or the locked one) and the offset from it. Null when there is no usable pitch. */
export function readString(frequency: number | null, a4 = 440, locked: ViolinString["name"] | null = null): StringReading | null {
  if (frequency === null || !(frequency > 0)) return null;
  const exact = frequencyToMidi(frequency, a4);
  let string = VIOLIN_STRINGS.find((s) => s.name === locked);
  if (!string) {
    string = VIOLIN_STRINGS.reduce((best, s) => (Math.abs(exact - s.midi) < Math.abs(exact - best.midi) ? s : best));
  }
  return { string, cents: (exact - string.midi) * 100, targetHz: midiToFrequency(string.midi, a4) };
}

export type TuneState = "in-tune" | "sharp" | "flat";
/** In tune within ±`window` cents (default 5, tight enough for a violin's fifths). */
export function tuneState(cents: number, window = 5): TuneState {
  return Math.abs(cents) <= window ? "in-tune" : cents > 0 ? "sharp" : "flat";
}

/** Needle position, -1 (50 cents flat or more) to +1 (50 cents sharp or more). */
export function needlePosition(cents: number): number {
  return Math.max(-1, Math.min(1, cents / 50));
}

/** Plain-language offset, for text and screen readers: "12 cents sharp". */
export function describeCents(cents: number, window = 5): string {
  const rounded = Math.round(Math.abs(cents));
  if (tuneState(cents, window) === "in-tune") return "In tune";
  return `${rounded} cent${rounded === 1 ? "" : "s"} ${cents > 0 ? "sharp" : "flat"}`;
}
