import { useCallback, useEffect, useState } from "react";
import { APP_NAME } from "../config/app";
import { course } from "../data/course";
import { resolveLanguage, setLanguage, t, type MessageKey } from "../i18n";
import { dayKey } from "../logic/streak";
import { loadProgress, loadSettings, saveProgress, saveSettings, withAttempt, withPractice, type Settings } from "../storage/store";
import { Learn, LessonView, UpNext } from "./Learn";
import { ProgressView } from "./ProgressView";
import { SettingsView } from "./SettingsView";
import { Tuner } from "./Tuner";

type Tab = "tune" | "learn" | "progress" | "settings";
const TABS: Tab[] = ["tune", "learn", "progress", "settings"];
const ICON: Record<Tab, string> = {
  tune: "M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm10-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  learn: "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4ZM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6Z",
  progress: "M5 20v-6M12 20V5M19 20v-9",
  settings: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5",
};

export function App() {
  const [tab, setTab] = useState<Tab>("tune");
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [progress, setProgress] = useState(loadProgress);
  const [settings, setSettings] = useState(loadSettings);
  const [, setLangVersion] = useState(0);
  useEffect(() => {
    let live = true;
    void setLanguage(resolveLanguage(settings.language, navigator.languages ?? [navigator.language])).then(() => live && setLangVersion((v) => v + 1));
    return () => { live = false; };
  }, [settings.language]);
  useEffect(() => saveProgress(progress), [progress]);
  useEffect(() => {
    saveSettings(settings);
    const root = document.documentElement;
    root.dataset.motion = settings.reducedMotion ? "reduce" : "auto";
    if (settings.theme === "system") delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }, [settings]);
  useEffect(() => { document.documentElement.scrollTop = 0; }, [tab, lessonId]);

  const onScore = useCallback((id: string, score: number) => setProgress((p) => withAttempt(p, id, score)), []);
  const onListened = useCallback((s: number) => setProgress((p) => withPractice(p, dayKey(new Date()), s)), []);
  const patch = useCallback((p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p })), []);
  const open = useCallback((id: string | null) => { setLessonId(id); setTab("learn"); }, []);
  const lesson = course.lessons.find((l) => l.id === lessonId) ?? null;

  return (
    <div className="app">
      <header className="top"><span className="brand">{APP_NAME}</span></header>
      <main id="main" key={`${tab}:${tab === "learn" ? lessonId : ""}`} className="page">
        {tab === "tune" && (
          <div className="stack">
            <Tuner a4={settings.a4} micId={settings.micId} gateDb={settings.gateDb} />
            <UpNext progress={progress} warmedUp={(progress.practice[dayKey(new Date())] ?? 0) > 0} onOpen={open} />
          </div>
        )}
        {tab === "learn" && (lesson
          ? <LessonView lesson={lesson} progress={progress} settings={settings} onScore={onScore} onListened={onListened} onOpen={open} />
          : <Learn progress={progress} onOpen={open} />)}
        {tab === "progress" && <ProgressView progress={progress} streakMinutes={settings.streakMinutes} />}
        {tab === "settings" && <SettingsView settings={settings} onChange={patch} />}
      </main>
      <nav className="tabs" aria-label={t("nav.main")}>
        {TABS.map((id) => (
          <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => { if (id === "learn" && tab === "learn") setLessonId(null); setTab(id); }}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[id]} /></svg>
            {t(`nav.${id}` as MessageKey)}
          </button>
        ))}
      </nav>
    </div>
  );
}
