import { useCallback, useEffect, useState, type ReactNode } from "react";
import { listMics } from "../audio/mic";
import type { Settings } from "../storage/store";
import { LANGUAGES, t } from "../i18n";
import { MicCheck } from "./MicCheck";

/** Keeps what is being typed; a value is used once it is a number, clamped to its range, when the field is left. */
function NumberField({ label, value, min, max, placeholder, onChange }: {
  label: string; value: number | null; min: number; max: number; placeholder?: string; onChange: (v: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  useEffect(() => setText(value === null ? "" : String(value)), [value]);
  const commit = () => {
    const n = text.trim() === "" ? NaN : Math.round(Number(text));
    if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
    else if (placeholder) onChange(null);
    if (!Number.isFinite(n) && !placeholder) setText(String(value ?? ""));
  };
  return (
    <label className="field">
      {label}
      <input type="number" inputMode="numeric" min={min} max={max} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
    </label>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function SettingsView({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const [mics, setMics] = useState<{ id: string; label: string }[]>([]);
  const refresh = useCallback(() => void listMics().then(setMics), []);
  useEffect(refresh, [refresh]);

  return (
    <section className="stack" aria-labelledby="set-h">
      <h1 id="set-h">{t("nav.settings")}</h1>
      <MicCheck micId={settings.micId} onDone={(r) => { onChange(r); refresh(); }} />
      {mics.length > 0 && (
        <label className="field">
          {t("settings.mic")}
          <select value={mics.some((m) => m.id === settings.micId) ? settings.micId : ""} onChange={(e) => onChange({ micId: e.target.value, gateDb: null, latencyMs: null })}>
            <option value="">{t("settings.micDefault")}</option>
            {mics.filter((m) => m.id !== "default").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
      )}
      <NumberField label={t("setup.latency")} value={settings.latencyMs} min={0} max={600} placeholder={t("tuner.auto")} onChange={(latencyMs) => onChange({ latencyMs })} />
      <NumberField label={t("tuner.reference")} value={settings.a4} min={430} max={450} onChange={(a4) => a4 !== null && onChange({ a4 })} />
      <Check checked={settings.metronome} onChange={(metronome) => onChange({ metronome })}>{t("play.metronome")}</Check>
      <Check checked={settings.recordPractice} onChange={(recordPractice) => onChange({ recordPractice })}>{t("rec.toggle")} <span className="sub">{t("rec.privacy")}</span></Check>
      <NumberField label={t("progress.streakGoal")} value={settings.streakMinutes} min={1} max={120} onChange={(streakMinutes) => streakMinutes !== null && onChange({ streakMinutes })} />
      <label className="field">
        {t("settings.language")}
        <select value={settings.language} onChange={(e) => onChange({ language: e.target.value })}>
          <option value="auto">{t("settings.languageAuto")}</option>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </label>
      <label className="field">
        {t("settings.theme")}
        <select value={settings.theme} onChange={(e) => onChange({ theme: e.target.value as Settings["theme"] })}>
          <option value="system">{t("tuner.auto")}</option>
          <option value="light">{t("theme.light")}</option>
          <option value="dark">{t("theme.dark")}</option>
        </select>
      </label>
      <Check checked={settings.reducedMotion} onChange={(reducedMotion) => onChange({ reducedMotion })}>{t("settings.reducedMotion")}</Check>
      <p className="sub">{t("tuner.privacy")}</p>
    </section>
  );
}
