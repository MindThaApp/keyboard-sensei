import { useState } from "react";
import type { MidiExercise } from "@keyboard-sensei/shared-types";
import { lessonExercises, lessonsByTier, type CourseLesson } from "../data/course";
import { PlayAlong } from "./PlayAlong";
import type { Progress } from "../storage/store";
import { t } from "../i18n";

const tiers = lessonsByTier();

export function Learn({ progress, a4, record, onScore, onListened }: {
  progress: Progress;
  record: boolean;
  a4: number;
  onScore: (exerciseId: string, score: number) => void;
  onListened: (seconds: number) => void;
}) {
  const [lesson, setLesson] = useState<CourseLesson | null>(null);
  const [exercise, setExercise] = useState<MidiExercise | null>(null);

  if (lesson) {
    const exercises = lessonExercises(lesson);
    const current = exercise ?? exercises[0] ?? null;
    return (
      <section className="stack" aria-labelledby="lesson-h">
        <button className="link" onClick={() => { setLesson(null); setExercise(null); }}>← {t("learn.back")}</button>
        <h1 id="lesson-h">{lesson.title}</h1>
        <ul className="plain">{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
        {lesson.sections.filter((s) => s.type === "markdown" || s.type === "theory-card").slice(0, 3).map((s, i) => (
          <article key={i} className="card">
            <h2>{(s as { title: string }).title}</h2>
            <p className="prose">{(s as { body: string }).body}</p>
          </article>
        ))}
        {exercises.length > 0 && (
          <div className="stack">
            <div className="strings" role="tablist" aria-label={t("learn.exercisesTab")}>
              {exercises.map((e, i) => (
                <button key={e.exerciseId} role="tab" aria-selected={current?.exerciseId === e.exerciseId} className="chip" onClick={() => setExercise(e)}>
                  {i + 1}{progress.best[e.exerciseId] !== undefined ? ` · ${progress.best[e.exerciseId]}` : ""}
                </button>
              ))}
            </div>
            {current && <PlayAlong exercise={current} title={lesson.title} record={record} a4={a4} onFinished={(s) => onScore(current.exerciseId, s)} onListened={onListened} />}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="stack" aria-labelledby="learn-h">
      <h1 id="learn-h">{t("learn.title")}</h1>
      {tiers.map(({ tier, lessons }) => (
        <div key={tier} className="stack tight">
          <h2 className="tier">{t("learn.tier", { n: tier + 1 })}</h2>
          {lessons.map((l) => {
            const ex = lessonExercises(l);
            const done = ex.filter((e) => progress.best[e.exerciseId] !== undefined).length;
            return (
              <button key={l.id} className="row" onClick={() => setLesson(l)}>
                <span>{l.title}</span>
                <span className="sub">{t("learn.exercises", { n: ex.length })}{done ? ` · ${done}/${ex.length}` : ""}</span>
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}
