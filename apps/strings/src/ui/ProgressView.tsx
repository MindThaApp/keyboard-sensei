import type { Progress } from "../storage/store";
import { currentStreak, dayKey, longestStreak } from "../logic/streak";
import { LANGUAGES, t } from "../i18n";
import { Recordings } from "./Recordings";

export function ProgressView({ progress, streakMinutes, onStreakMinutes, language, onLanguage, recordPractice, onRecordPractice, reducedMotion, onReducedMotion }: {
  reducedMotion: boolean;
  onReducedMotion: (on: boolean) => void;
  recordPractice: boolean;
  onRecordPractice: (on: boolean) => void; progress: Progress; streakMinutes: number; onStreakMinutes: (m: number) => void; language: string; onLanguage: (code: string) => void }) {
  const min = streakMinutes * 60;
  const today = new Date();
  const todaySec = progress.practice[dayKey(today)] ?? 0;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - i));
    return { key: dayKey(d), label: d.toLocaleDateString(undefined, { weekday: "narrow" }), sec: progress.practice[dayKey(d)] ?? 0 };
  });
  const top = Math.max(min, ...days.map((d) => d.sec));
  return (
    <section className="stack" aria-labelledby="prog-h">
      <h1 id="prog-h">{t("progress.title")}</h1>
      <div className="stats">
        <div className="stat"><strong>{currentStreak(progress.practice, today, min)}</strong><span>{t("progress.streak")}</span></div>
        <div className="stat"><strong>{t("progress.minutes", { n: Math.floor(todaySec / 60) })}</strong><span>{t("progress.today")}</span></div>
        <div className="stat"><strong>{longestStreak(progress.practice, min)}</strong><span>{t("progress.longest")}</span></div>
        <div className="stat"><strong>{Object.keys(progress.best).length}</strong><span>{t("progress.completed")}</span></div>
      </div>
      <div className="bars" role="img" aria-label={days.map((d) => `${d.label} ${Math.floor(d.sec / 60)} min`).join(", ")}>
        {days.map((d) => (
          <div key={d.key} className="bar-col">
            <div className="bar" data-met={d.sec >= min} style={{ height: `${Math.max(4, (d.sec / top) * 100)}%` }} />
            <span>{d.label}</span>
          </div>
        ))}
      </div>
      <label className="field">
        {t("progress.streakGoal")}
        <input type="number" min={1} max={120} value={streakMinutes} onChange={(e) => onStreakMinutes(Math.min(120, Math.max(1, Math.round(Number(e.target.value)) || 5)))} />
      </label>
      <label className="check">
        <input type="checkbox" checked={recordPractice} onChange={(e) => onRecordPractice(e.target.checked)} />
        <span>{t("rec.toggle")}<span className="sub"> {t("rec.privacy")}</span></span>
      </label>
      <label className="check">
        <input type="checkbox" checked={reducedMotion} onChange={(e) => onReducedMotion(e.target.checked)} />
        <span>{t("settings.reducedMotion")}</span>
      </label>
      <Recordings />
      <label className="field">
        {t("settings.language")}
        <select value={language} onChange={(e) => onLanguage(e.target.value)}>
          <option value="auto">{t("settings.languageAuto")}</option>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </label>
    </section>
  );
}
