import { useEffect, useRef, useState } from "react";
import { median } from "@keyboard-sensei/audio-analysis";
import { openMic, MicError, type MicSession } from "../audio/mic";
import { offsetText } from "./offset";
import { VIOLIN_STRINGS, needlePosition, readString, tuneState, type StringReading, type ViolinString } from "../logic/pitch";
import { t } from "../i18n";

const STATE_KEY = { "in-tune": "tuner.inTune", sharp: "tuner.sharp", flat: "tuner.flat" } as const;
const arrow = (s: "in-tune" | "sharp" | "flat") => (s === "in-tune" ? "●" : s === "sharp" ? `▼ ${t("tuner.lower")}` : `▲ ${t("tuner.raise")}`);

export function Tuner({ a4, micId, gateDb }: { a4: number; micId: string; gateDb: number | null }) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState<ViolinString["name"] | null>(null);
  const [reading, setReading] = useState<StringReading | null>(null);
  const needle = useRef<HTMLDivElement>(null);
  const live = useRef({ cents: 0, has: false });
  const session = useRef<MicSession | null>(null);
  /** Bumped on stop and unmount, so a microphone that opens late is closed again. */
  const run = useRef(0);
  const recent = useRef<number[]>([]);
  const settings = useRef({ a4, locked });
  settings.current = { a4, locked };

  // Needle: one rAF loop writes a transform; React is not re-rendered per audio frame.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (needle.current) {
        const { cents, has } = live.current;
        needle.current.style.transform = `translateX(${(has ? needlePosition(cents) : 0) * 50}%)`;
        needle.current.style.opacity = has ? "1" : "0.35";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Text/state updates at ~8 Hz.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const r = recent.current;
      const f = r.length >= 3 ? median(r) : null;
      const next = readString(f, settings.current.a4, settings.current.locked);
      live.current = { cents: next?.cents ?? 0, has: !!next };
      setReading((prev) => (prev?.string.name === next?.string.name && Math.round(prev?.cents ?? 99) === Math.round(next?.cents ?? 98) ? prev : next));
    }, 120);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => () => { run.current++; session.current?.stop(); }, []);

  async function start() {
    setError(null);
    const id = ++run.current;
    try {
      const opened = await openMic(
        {
          onFrame(f) {
            if (f.gated || f.frequency === null) {
              recent.current = [];
              return;
            }
            recent.current = [...recent.current.slice(-4), f.frequency];
          },
        },
        { profile: "tuner", deviceId: micId || undefined, gateDb: gateDb ?? undefined },
      );
      if (id !== run.current) return opened.stop();
      session.current = opened;
      setRunning(true);
    } catch (e) {
      setError(t(e instanceof MicError ? (`mic.${e.kind}` as "mic.failed") : "mic.failed"));
    }
  }
  function stop() {
    run.current++;
    session.current?.stop();
    session.current = null;
    recent.current = [];
    live.current = { cents: 0, has: false };
    setRunning(false);
    setReading(null);
  }

  const state = reading ? tuneState(reading.cents) : null;
  return (
    <section aria-labelledby="tuner-h" className="stack">
      <h1 id="tuner-h">{t("tuner.title")}</h1>
      <div className="strings" role="group" aria-label={t("tuner.strings")}>
        <button className="chip" aria-pressed={locked === null} onClick={() => setLocked(null)}>{t("tuner.auto")}</button>
        {VIOLIN_STRINGS.map((s) => (
          <button key={s.name} className="chip" aria-pressed={locked === s.name} data-active={reading?.string.name === s.name} onClick={() => setLocked(s.name)}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="meter" data-state={state ?? "idle"}>
        <div className="meter-scale" dir="ltr" aria-hidden="true">
          <span>−50</span><span>0</span><span>+50</span>
        </div>
        <div className="meter-track" dir="ltr" aria-hidden="true">
          <div className="meter-zone" />
          <div className="meter-needle" ref={needle} />
        </div>
        <div className="meter-read" aria-live="polite" aria-atomic="true">
          {reading && state ? (
            <>
              <strong>{reading.string.name}</strong> <span>{t(STATE_KEY[state])}</span>
              <div className="sub">{offsetText(reading.cents)} · {arrow(state)}</div>
            </>
          ) : (
            <span className="sub">{running ? t("tuner.hint") : " "}</span>
          )}
        </div>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" onClick={running ? stop : start}>{running ? t("tuner.stop") : t("tuner.start")}</button>
      <p className="sub">A4 = {a4} Hz · {t("tuner.privacy")}</p>
    </section>
  );
}
