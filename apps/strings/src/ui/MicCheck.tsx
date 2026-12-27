import { useEffect, useRef, useState } from "react";
import { assessLevel, measureClickLatency, measureNoiseFloor } from "@keyboard-sensei/audio-analysis";
import { openMic, MicError, type MicSession } from "../audio/mic";
import { t, type MessageKey } from "../i18n";

const QUIET_S = 2;
const PLAY_S = 4;
const CLICKS = 6;
const CLICK_GAP_S = 0.5;

const wait = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));

/** Three short steps: room noise (sets the gate), playing level, and how late the app hears its own clicks. */
export function MicCheck({ micId, onDone }: { micId: string; onDone: (r: { gateDb: number; latencyMs: number | null }) => void }) {
  const [step, setStep] = useState<MessageKey | null>(null);
  const [notes, setNotes] = useState<MessageKey[]>([]);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<MicSession | null>(null);
  const run = useRef(0);
  const stop = () => { run.current++; session.current?.stop(); session.current = null; };
  useEffect(() => stop, []);

  async function check() {
    stop();
    const id = run.current;
    setNotes([]);
    setError(null);
    setStep("setup.quiet");
    const levels: number[] = [];
    const peaks: number[] = [];
    let sink: "levels" | "peaks" | "samples" | null = null;
    const blocks: Float32Array[] = [];
    let firstS = 0;
    try {
      const s = await openMic(
        {
          onFrame(f) {
            if (sink === "levels") levels.push(f.levelDb);
            else if (sink === "peaks") peaks.push(f.peak);
          },
          onSamples(b, at) {
            if (sink !== "samples") return;
            if (!blocks.length) firstS = at;
            blocks.push(b);
          },
        },
        { profile: "violin", deviceId: micId || undefined },
      );
      if (id !== run.current) return s.stop();
      session.current = s;
      await wait(0.4);
      sink = "levels";
      await wait(QUIET_S);
      if (id !== run.current) return;
      const { gateDb } = measureNoiseFloor(levels);

      sink = "peaks";
      setStep("setup.play");
      await wait(PLAY_S);
      if (id !== run.current) return;
      const { status } = assessLevel(peaks, gateDb);

      sink = "samples";
      setStep("setup.clicks");
      const t0 = s.now() + 0.8;
      const times = Array.from({ length: CLICKS }, (_, i) => t0 + i * CLICK_GAP_S);
      times.forEach((at) => s.click(at, false));
      await wait(0.8 + CLICKS * CLICK_GAP_S + 0.5);
      if (id !== run.current) return;
      sink = null;
      const all = new Float32Array(blocks.reduce((a, b) => a + b.length, 0));
      let at = 0;
      for (const b of blocks) { all.set(b, at); at += b.length; }
      const heard = measureClickLatency(all, s.sampleRate, times.map((x) => x - firstS));
      // Scattered arrivals mean something other than the clicks was heard.
      const latencyMs = heard.roundTripMs !== null && heard.spreadMs < 40 ? Math.round(heard.roundTripMs) : null;

      stop();
      setStep(null);
      setNotes([
        status === "good" ? "setup.good" : status === "too-loud" || status === "clipping" ? "setup.tooLoud" : "setup.tooQuiet",
        ...(latencyMs === null ? (["setup.notHeard"] as const) : []),
      ]);
      onDone({ gateDb: Math.round(gateDb), latencyMs });
    } catch (e) {
      if (id !== run.current) return;
      stop();
      setStep(null);
      setError(t(e instanceof MicError ? (`mic.${e.kind}` as "mic.failed") : "mic.failed"));
    }
  }

  return (
    <div className="card stack">
      <h2>{t("setup.title")}</h2>
      <div role="status">
        {step && <p><strong>{t(step)}</strong></p>}
        {notes.map((n) => <p key={n}>{t(n)}</p>)}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="secondary" onClick={step ? () => { stop(); setStep(null); } : check}>{step ? t("tuner.stop") : t("setup.start")}</button>
    </div>
  );
}
