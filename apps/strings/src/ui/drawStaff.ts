import { Accidental, Annotation, Articulation, Beam, Curve, Dot, Formatter, Renderer, Stave, StaveNote, Voice } from "vexflow";
import type { StaffData, StaffNote } from "../logic/notation";

const BASE_HEIGHT = 154;
const MIN_NOTE = 36;
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII"];
const NUMERAL: Record<string, string> = { E: "I", A: "II", D: "III", G: "IV" };

function toStaveNote(n: StaffNote, id: string): StaveNote {
  const note = new StaveNote({ keys: n.keys, duration: n.duration, clef: "treble", auto_stem: true });
  if (n.duration.includes("d")) Dot.buildAndAttach([note], { all: true });
  if (n.ids?.[0]) note.setAttribute("id", `${id}-${n.ids[0]}`);
  const v = n.violin;
  if (!v) return note;
  if (v.bow) note.addModifier(new Articulation(v.bow === "down" ? "am" : "a|").setPosition(3), 0);
  const words = [v.position && `${ROMAN[v.position]} pos.`, v.string && NUMERAL[v.string]].filter(Boolean).join(" ");
  // Finger number first, string and position on their own line under it.
  for (const text of [v.finger !== undefined ? String(v.finger) : "", words]) {
    if (!text) continue;
    const a = new Annotation(text).setVerticalJustification(Annotation.VerticalJustify.BOTTOM);
    a.setFont("system-ui, sans-serif", 11);
    note.addModifier(a, 0);
  }
  return note;
}

/** Extra room above each line for notes higher than A5, 5 px per step. */
function headroom(data: StaffData): number {
  const steps = data.measures.flatMap((m) => m.notes.map((n) => Number(n.keys[0]!.split("/")[1]) * 7 + "cdefgab".indexOf(n.keys[0]![0]!)));
  return Math.max(0, Math.max(...steps) - (5 * 7 + 5)) * 5;
}

export function drawStaff(host: HTMLDivElement, data: StaffData, width: number, id: string): void {
  // Fill lines greedily: a bar needs room for its notes, and the first bar of a line for the clef and signatures.
  const need = (i: number) => Math.max(110, data.measures[i]!.notes.reduce((a, n) => a + MIN_NOTE + (n.violin?.position ? 26 : 0), 24));
  const head = data.keySignature ? 96 : 72;
  const lines: number[][] = [];
  let room = 0;
  data.measures.forEach((_, i) => {
    if (!lines.length || room < need(i)) {
      lines.push([]);
      room = width - head;
    }
    lines[lines.length - 1]!.push(i);
    room -= need(i);
  });

  const above = headroom(data);
  const LINE_HEIGHT = BASE_HEIGHT + above;
  const box = document.createElement("div");
  const renderer = new Renderer(box, Renderer.Backends.SVG);
  renderer.resize(width, lines.length * LINE_HEIGHT + 8);
  const ctx = renderer.getContext();
  ctx.setFillStyle("currentColor");
  ctx.setStrokeStyle("currentColor");

  let slurFrom: StaveNote | null = null;
  const ids: string[] = [];
  lines.forEach((bars, row) => {
    const total = bars.reduce((a, i) => a + need(i), 0);
    const full = row < lines.length - 1 || lines.length === 1;
    const scale = Math.min((width - head - 2) / total, full ? 9 : 1.6);
    let x = 1;
    bars.forEach((i, col) => {
      const w = need(i) * scale + (col === 0 ? head : 0);
      const stave = new Stave(x, row * LINE_HEIGHT + 10 + above, w);
      if (col === 0) {
        stave.addClef("treble");
        if (data.keySignature) stave.addKeySignature(data.keySignature);
        if (row === 0) stave.addTimeSignature(data.timeSignature);
      }
      stave.setContext(ctx).draw();
      const src = data.measures[i]!.notes;
      const notes = src.map((n) => toStaveNote(n, id));
      const voice = new Voice({ num_beats: 4, beat_value: 4 }).setStrict(false).addTickables(notes);
      Accidental.applyAccidentals([voice], data.keySignature ?? "C");
      const beams = Beam.generateBeams(notes);
      new Formatter().joinVoices([voice]).format([voice], Math.max(40, stave.getNoteEndX() - stave.getNoteStartX() - 14));
      voice.draw(ctx, stave);
      beams.forEach((b) => b.setContext(ctx).draw());
      src.forEach((n, k) => {
        if (n.ids?.[0]) ids.push(n.ids[0]);
        if (n.violin?.slur === "start") slurFrom = notes[k]!;
        else if (n.violin?.slur === "end" && slurFrom) {
          new Curve(slurFrom, notes[k]!, {}).setContext(ctx).draw();
          slurFrom = null;
        }
      });
      x += w;
    });
  });

  for (const n of ids) {
    const el = box.querySelector<SVGElement>(`[id="vf-${id}-${n}"]`);
    if (el) el.dataset.note = n;
  }
  host.replaceChildren(...box.childNodes);
}
