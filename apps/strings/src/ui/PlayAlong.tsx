import { useEffect, useMemo, useRef, useState } from "react";
import { NoteTracker, noteName } from "@keyboard-sensei/audio-analysis";
import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { openMic, MicError, type MicSession } from "../audio/mic";
import { playMelody } from "../audio/melody";
import { gradeAttempt, practisedSeconds, toleranceFor, type AttemptResult } from "../logic/grade";
import { boardMarks, exerciseStaff } from "../logic/notation";
import { centsFromTarget, needlePosition } from "../logic/pitch";
import { newId, recordingsSupported, saveRecording } from "../storage/recordings";
import type { Settings } from "../storage/store";
import { t, type MessageKey } from "../i18n";
import { Fingerboard } from "./Fingerboard";
import { offsetText } from "./offset";
import { Staff } from "./Staff";

type Phase = "idle" | "starting" | "count" | "play" | "done";
const TEMPOS = [60, 80, 100];
/** Quiet time before the count-in, and listening time after the last note, seconds. */
const LEAD_S = 0.4;
const TAIL_S = 0.7;

export function PlayAlong({ exercise: written, title, settings, onFinished, onListened }: {
  exercise: MidiExercise;
  title: string;
  settings: Settings;
  onFinished: (score: number) => void;
  onListened: (seconds: number) => void;
}) {
  const { a4 } = settings;
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [tempo, setTempo] = useState(100);
  const [hearing, setHearing] = useState(false);
  const needle = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const cents = useRef<number | null>(null);
  const clock = useRef<(() => number) | null>(null);
  const session = useRef<MicSession | null>(null);
  const melody = useRef<(() => void) | null>(null);
  const timers = useRef<number[]>([]);
  const run = useRef(0);

  const exercise = useMemo(() => ({ ...written, tempoBpm: Math.round((written.tempoBpm * tempo) / 100) }), [written, tempo]);
  const staff = useMemo(() => exerciseStaff(written), [written]);
  const marks = useMemo(() => boardMarks(written), [written]);
  const names = useMemo(() => Object.fromEntries(written.expected.map((n) => [n.id, noteName(n.note, (written.keySignature?.fifths ?? 0) < 0)])), [written]);
  const states = useMemo(() => {
    const s: Record<string, string> = {};
    for (const r of result?.notes ?? []) s[r.expectedId] = r.verdict;
    if (current) s[current] = "current";
    return s;
  }, [result, current]);

  const beatsPerBar = exercise.beatsPerBar ?? 4;
  const spb = 60 / exercise.tempoBpm;

  function release() {
    run.current++;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    session.current?.stop();
    session.current = null;
    melody.current?.();
    melody.current = null;
    clock.current = null;
    cents.current = null;
  }
  function reset() {
    release();
    setHearing(false);
    setCurrent(null);
    setPhase("idle");
  }
  useEffect(() => release, []);

  // One animation loop writes the needle and the beat dots; React does not re-render per audio frame.
  const busy = phase === "count" || phase === "play" || hearing;
  useEffect(() => {
    if (!busy) return;
    let raf = 0;
    const tick = () => {
      if (needle.current) {
        const c = cents.current;
        needle.current.style.transform = `translateX(${(c === null ? 0 : needlePosition(c)) * 50}%)`;
        needle.current.style.opacity = c === null ? "0.35" : "1";
      }
      const beat = clock.current ? Math.floor(clock.current()) : -1;
      dots.current?.childNodes.forEach((d, i) => {
        (d as HTMLElement).dataset.on = String(beat >= 0 && beat % beatsPerBar === i);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [busy, beatsPerBar]);

  const after = (seconds: number, fn: () => void) => timers.current.push(window.setTimeout(fn, seconds * 1000));
  const lastBeat = Math.max(...exercise.expected.map((n) => n.startBeat + n.durationBeats));

  function hear() {
    release();
    setResult(null);
    setError(null);
    setPhase("idle");
    const player = playMelody(exercise, a4);
    melody.current = player.stop;
    clock.current = () => player.elapsed() / spb;
    setHearing(true);
    for (const n of exercise.expected) after(player.leadS + n.startBeat * spb, () => setCurrent(n.id));
    after(player.leadS + lastBeat * spb + 0.3, reset);
  }

  async function start() {
    release();
    setHearing(false);
    setError(null);
    setResult(null);
    setCurrent(null);
    setPhase("starting");
    const id = run.current;
    const tracker = new NoteTracker({ profile: "violin", a4 });
    let startS = Infinity;
    let shown: string | null = null;
    let latencyS = 0;
    let s: MicSession;
    try {
      s = await openMic(
        {
          onFrame(f) {
            if (f.time < startS) return;
            tracker.push(f);
            const beat = (f.time - startS - latencyS) / spb - beatsPerBar;
            const exp = exercise.expected.find((n) => beat >= n.startBeat && beat < n.startBeat + n.durationBeats);
            if (exp && exp.id !== shown) setCurrent((shown = exp.id));
            cents.current = exp && !f.gated && f.frequency ? centsFromTarget(f.frequency, exp.note, a4) : null;
          },
        },
        { profile: "violin", deviceId: settings.micId || undefined, gateDb: settings.gateDb ?? undefined },
      );
    } catch (e) {
      if (id !== run.current) return;
      setPhase("idle");
      setError(t(e instanceof MicError ? (`mic.${e.kind}` as "mic.failed") : "mic.failed"));
      return;
    }
    if (id !== run.current) return s.stop();
    session.current = s;

    let recorder: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    if (settings.recordPractice && recordingsSupported()) {
      try {
        recorder = new MediaRecorder(s.stream);
        recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        recorder.start();
      } catch {
        recorder = null;
      }
    }

    const t0 = s.now() + LEAD_S;
    startS = t0;
    latencyS = (settings.latencyMs ?? s.estimatedLatencyMs()) / 1000;
    clock.current = () => (s.now() - t0) / spb;
    const totalBeats = beatsPerBar + lastBeat;
    const clicks = settings.metronome ? Math.ceil(totalBeats) : beatsPerBar;
    for (let i = 0; i < clicks; i++) s.click(t0 + i * spb, i % beatsPerBar === 0);
    setPhase("count");
    setCurrent(exercise.expected[0]!.id);
    after(LEAD_S + beatsPerBar * spb, () => setPhase("play"));
    after(LEAD_S + totalBeats * spb + TAIL_S, () => {
      tracker.finish();
      const played = tracker.notes.map((n) => ({ startS: n.startS, endS: n.endS, frequency: n.frequency }));
      const res = gradeAttempt(exercise, played, {
        offsetS: t0 + beatsPerBar * spb,
        latencyMs: latencyS * 1000,
        toleranceCents: toleranceFor(exercise),
        timingToleranceMs: Math.max(exercise.timingToleranceMs ?? 150, 120),
        a4,
      });
      const rec = recorder;
      if (rec && rec.state !== "inactive") {
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
          void saveRecording({
            id: newId(), exerciseId: exercise.exerciseId, title, createdAt: new Date().toISOString(),
            durationS: Math.round(totalBeats * spb), score: res.score, mimeType: blob.type, bytes: blob.size, blob,
          }).catch(() => undefined);
        };
        rec.stop();
      }
      release();
      setCurrent(null);
      setResult(res);
      setPhase("done");
      const seconds = practisedSeconds(res, totalBeats * spb);
      if (seconds) {
        onListened(seconds);
        onFinished(res.score);
      }
    });
  }

  const running = busy || phase === "starting";
  return (
    <div className="stack">
      <div className="split">
        <p className="sub">{t("play.info", { bpm: exercise.tempoBpm, cents: toleranceFor(exercise) })}</p>
        <div className="strings" role="group" aria-label="BPM">
          {TEMPOS.map((p) => (
            <button key={p} className="chip small" aria-pressed={tempo === p} disabled={running} onClick={() => setTempo(p)}>{p}%</button>
          ))}
        </div>
      </div>
      <Staff data={staff} states={states} label={`${t("play.notes")}: ${written.expected.map((n) => names[n.id]).join(", ")}`} />
      <Fingerboard marks={Object.values(marks)} current={current ? marks[current] : null} label={t("board.title")} />

      {running && (
        <div className="meter live" data-state="live">
          <div className="beats" ref={dots} aria-hidden="true">{Array.from({ length: beatsPerBar }, (_, i) => <span key={i} />)}</div>
          {!hearing && <div className="meter-track" dir="ltr" aria-hidden="true"><div className="meter-zone" /><div className="meter-needle" ref={needle} /></div>}
          <div className="meter-read"><strong>{phase === "count" || phase === "starting" ? `${t("play.countIn", { n: beatsPerBar })}${current ? ` · ${names[current]}` : ""}` : current ? names[current] : t("play.listening")}</strong></div>
          <button className="primary" onClick={reset}>{t("tuner.stop")}</button>
        </div>
      )}
      {error && <p role="alert" className="error">{error}</p>}

      {!running && (
        <div className="actions">
          <button className="primary" onClick={start}>{phase === "done" ? t("play.again") : t("play.start")}</button>
          <button className="secondary" onClick={hear}>{t("play.listen")}</button>
        </div>
      )}

      {result && (
        <div className="result" role="status">
          <h3>{t("play.score", { n: result.score })}</h3>
          <p className="sub">{t("play.summary", { cents: Math.round(result.meanAbsCents), ms: Math.round(result.meanAbsTimingMs) })}</p>
          <ol className="result-list">
            {result.notes.map((r) => (
              <li key={r.expectedId} data-verdict={r.verdict}>
                <strong>{names[r.expectedId]}</strong> {t(`verdict.${r.verdict}` as MessageKey)}
                {(r.verdict === "sharp" || r.verdict === "flat") && <> · {offsetText(r.cents!, toleranceFor(exercise))}</>}
                {r.timingMs !== null && Math.abs(r.timingMs) > 120 && <> · {t(r.timingMs < 0 ? "timing.early" : "timing.late", { n: Math.round(Math.abs(r.timingMs)) })}</>}
                {r.lengthRatio !== null && r.lengthRatio < 0.5 && <> · {t("length.short")}</>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
