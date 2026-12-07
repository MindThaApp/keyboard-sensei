import { useCallback, useEffect, useState } from "react";
import { Tuner } from "./Tuner";
import { Learn } from "./Learn";
import { ProgressView } from "./ProgressView";
import { APP_NAME } from "../config/app";
import { dayKey } from "../logic/streak";
import { loadProgress, loadSettings, saveProgress, saveSettings, withAttempt, withPractice } from "../storage/store";
import { resolveLanguage, setLanguage, t, type MessageKey } from "../i18n";
import { useOnlineStatus } from "../offline/network";

type Tab = "tune" | "learn" | "progress";
const TABS: Tab[] = ["tune", "learn", "progress"];
const ICON: Record<Tab, string> = { tune: "♪", learn: "☰", progress: "★" };

export function App() {
  const [tab, setTab] = useState<Tab>("tune");
  const [progress, setProgress] = useState(loadProgress);
  const [settings, setSettings] = useState(loadSettings);
  const online = useOnlineStatus();
  const [, setLangVersion] = useState(0);
  useEffect(() => {
    let live = true;
    void setLanguage(resolveLanguage(settings.language, navigator.languages ?? [navigator.language])).then(() => live && setLangVersion((v) => v + 1));
    return () => { live = false; };
  }, [settings.language]);
  useEffect(() => saveProgress(progress), [progress]);
  useEffect(() => {
    saveSettings(settings);
    document.documentElement.dataset.motion = settings.reducedMotion ? "reduce" : "auto";
    const dark = settings.theme === "system" ? undefined : settings.theme;
    if (dark) document.documentElement.dataset.theme = dark;
    else delete document.documentElement.dataset.theme;
  }, [settings]);

  const onScore = useCallback((id: string, score: number) => setProgress((p) => withAttempt(p, id, score)), []);
  const onListened = useCallback((s: number) => setProgress((p) => withPractice(p, dayKey(new Date()), s)), []);

  return (
    <div className="app">
      <header className="top">
        <span className="brand">{APP_NAME}</span>
        {!online && (
          <span className="offline-pill" role="status" aria-live="polite">
            {t("offline.banner")}
          </span>
        )}
      </header>
      <main id="main" key={tab} className="page">
        {tab === "tune" && <Tuner a4={settings.a4} onA4={(a4) => setSettings((s) => ({ ...s, a4 }))} />}
        {tab === "learn" && <Learn progress={progress} a4={settings.a4} record={settings.recordPractice} onScore={onScore} onListened={onListened} />}
        {tab === "progress" && <ProgressView progress={progress} streakMinutes={settings.streakMinutes} onStreakMinutes={(streakMinutes) => setSettings((s) => ({ ...s, streakMinutes }))} reducedMotion={settings.reducedMotion} onReducedMotion={(reducedMotion) => setSettings((s) => ({ ...s, reducedMotion }))} recordPractice={settings.recordPractice} onRecordPractice={(recordPractice) => setSettings((s) => ({ ...s, recordPractice }))} language={settings.language} onLanguage={(language) => setSettings((s) => ({ ...s, language }))} />}
      </main>
      <nav className="tabs" aria-label={t("nav.main")}>
        {TABS.map((id) => (
          <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <span aria-hidden="true">{ICON[id]}</span>
            {t(`nav.${id}` as MessageKey)}
          </button>
        ))}
      </nav>
    </div>
  );
}
