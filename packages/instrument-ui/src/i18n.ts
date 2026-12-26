export type Translator = (key: string, params?: Record<string, string | number>) => string;

/** English text for every key the components use; also the fallback when no translator is registered. */
export const INSTRUMENT_UI_STRINGS_EN: Record<string, string> = {
  "guitar.chordDiagram": "{name} chord diagram: {strings}",
  "guitar.chordDiagrams": "Chord diagrams",
  "guitar.fretboard": "Guitar fretboard",
  "guitar.staffAndTab": "Guitar staff and tab",
  "guitar.stringFret": "string {n} fret {fret}",
  "guitar.stringMuted": "string {n} muted",
  "guitar.stringOpen": "string {n} open",
  "guitar.tab": "Guitar tab",
  "violin.fingerboard": "Violin fingerboard",
};

let translator: Translator | null = null;

/** Register the host app's translation function (call once at startup). */
export function setTranslator(fn: Translator | null): void {
  translator = fn;
}

function fill(template: string, params?: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (params && name in params ? String(params[name]) : match));
}

export function t(key: string, params?: Record<string, string | number>): string {
  if (translator) return translator(key, params);
  return fill(INSTRUMENT_UI_STRINGS_EN[key] ?? key, params);
}
