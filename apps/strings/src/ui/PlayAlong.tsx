import { useEffect, useRef, useState } from "react";
import { NoteTracker, noteName } from "@keyboard-sensei/audio-analysis";
import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { openMic, MicError, type MicSession } from "../audio/mic";
import { gradeAttempt, toleranceFor, type AttemptResult, type NoteVerdict } from "../logic/grade";
import { centsFromTarget, describeCents, needlePosition } from "../logic/pitch";
import { t } from "../i18n";

const VERDICT_TEXT: Record<NoteVerdict, string> = { good: "In tune", flat: "Flat", sharp: "Sharp", "wrong-note": "Wrong note", missed: "Missed" };

type Phase = "idle" | "count" | "play" | "done";

export function PlayAlong({ exercise, a4, onFinished, onListened }: {
  exercise: MidiExercise;
  a4: number;
  onFinished: (score: number) => void;
  onListened: (seconds: number) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [target, setTarget] = useState<string>("");
  const needle = useRef<HTMLDivElement>(null);
  const cents = useRef<number | null>(null);
  const session = useRef<MicSession | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => cleanup(), []);
  useEffect(() => { cleanup(); setPhase("idle"); setResult(null); }, [exercise.exerciseId]);

  useEffect(() => {
    if (phase !== "play" && phase !== "count") return;
    let raf = 0;
    const tick = () => {
      if (needle.current) {
        const c = cents.current;
        needle.current.style.transform = `translateX(${(c === null ? 0 : needlePosition(c)) * 50}%)`;
        needle.current.style.opacity = c === null ? "0.35" : "1";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  function cleanup() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    session.current?.stop();
    session.current = null;
  }

  async function start() {
    setError(null);
    setResult(null);
    const spb = 60 / exercise.tempoBpm;
    const beatsPerBar = exercise.beatsPerBar ?? 4;
    const tracker = new NoteTracker({ profile: "violin", a4 });
    const frames = { latest: null as number | null, time: 0 };
    let t0 = 0;
    try {
      session.current = await openMic(
        {
          onFrame(f) {
            tracker.push(f);
            frames.latest = f.gated ? null : f.frequency;
            frames.time = f.time;
            const beat = (f.time - t0) / spb - beatsPerBar;
            const exp = exercise.expected.find((n) => beat >= n.startBeat - 0.25 && beat < n.startBeat + n.durationBeats);
            if (exp) setTarget((prev) => (prev === noteName(exp.note) ? prev : noteName(exp.note)));
            cents.current = exp && frames.latest ? centsFromTarget(frames.latest, exp.note, a4) : null;
          },
        },
        "violin",
      );
    } catch (e) {
      setError(t(e instanceof MicError ? (`mic.${e.kind}` as "mic.failed") : "mic.failed"));
      return;
    }
    const s = session.current!;
    t0 = s.now() + 0.4;
    const lastBeat = Math.max(...exercise.expected.map((n) => n.startBeat + n.durationBeats));
    const totalBeats = beatsPerBar + lastBeat;
    for (let i = 0; i < Math.ceil(totalBeats); i++) s.click(t0 + i * spb, i % beatsPerBar === 0);
    setPhase("count");
    timers.current.push(window.setTimeout(() => setPhase("play"), (0.4 + beatsPerBar * spb) * 1000));
    timers.current.push(
      window.setTimeout(() => {
        tracker.finish();
        const played = tracker.notes.map((n) => ({ startS: n.startS, endS: n.endS, frequency: n.frequency }));
        const res = gradeAttempt(exercise, played, {
          offsetS: t0 + beatsPerBar * spb,
          toleranceCents: toleranceFor(exercise),
          timingToleranceMs: Math.max(exercise.timingToleranceMs ?? 150, 120),
          a4,
        });
        onListened(Math.round(totalBeats * spb));
        cleanup();
        cents.current = null;
        setResult(res);
        setPhase("done");
        onFinished(res.score);
      }, (0.4 + totalBeats * spb + 0.6) * 1000),
    );
  }

  const busy = phase === "count" || phase === "play";
  return (
    <div className="stack">
      <p className="sub">{exercise.tempoBpm} BPM · ±{toleranceFor(exercise)} cents</p>
      <div className="notes" aria-label="Notes to play">
        {exercise.expected.map((n, i) => {
          const r = result?.notes[i];
          return (
            <span key={n.id} className="note" data-verdict={r?.verdict ?? "none"}>
              {noteName(n.note)}
              {r && <span className="sr-only"> {VERDICT_TEXT[r.verdict]}</span>}
            </span>
          );
        })}
      </div>
      {busy && (
        <div className="meter" data-state="live">
          <div className="meter-track" aria-hidden="true"><div className="meter-zone" /><div className="meter-needle" ref={needle} /></div>
          <div className="meter-read" aria-live="off"><strong>{phase === "count" ? t("play.countIn", { n: "…" }) : target || t("play.listening")}</strong></div>
        </div>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      {result && (
        <div className="result" role="status">
          <h3>{t("play.score", { n: result.score })}</h3>
          <p className="sub">Average {Math.round(result.meanAbsCents)} cents off · timing {Math.round(result.meanAbsTimingMs)} ms</p>
          <ol className="result-list">
            {result.notes.map((r, i) => (
              <li key={r.expectedId} data-verdict={r.verdict}>
                <strong>{noteName(exercise.expected[i]!.note)}</strong> {VERDICT_TEXT[r.verdict]}
                {r.cents !== null && r.verdict !== "wrong-note" && <> · {describeCents(r.cents, toleranceFor(exercise))}</>}
                {r.timingMs !== null && Math.abs(r.timingMs) > 120 && <> · {r.timingMs < 0 ? "early" : "late"} {Math.round(Math.abs(r.timingMs))} ms</>}
              </li>
            ))}
          </ol>
        </div>
      )}
      <button className="primary" disabled={busy} onClick={start}>{phase === "done" ? t("play.again") : t("play.start")}</button>
    </div>
  );
}
