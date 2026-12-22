import type { LessonSection } from "@keyboard-sensei/shared-types";
import { exerciseById, lessonExercises, lessonsByTier, type CourseLesson } from "../data/course";
import { lessonDone, nextLesson } from "../logic/lessons";
import type { BoardMark, StaffData } from "../logic/notation";
import type { Progress, Settings } from "../storage/store";
import { t } from "../i18n";
import { Fingerboard } from "./Fingerboard";
import { PlayAlong } from "./PlayAlong";
import { Prose } from "./Prose";
import { Quiz, type AnswerableQuestion } from "./Quiz";
import { Staff } from "./Staff";

const tiers = lessonsByTier();
const ordered = tiers.flatMap((g) => g.lessons);

interface Shared {
  progress: Progress;
  settings: Settings;
  onScore: (exerciseId: string, score: number) => void;
  onListened: (seconds: number) => void;
}

/** The course text is written in English, so it is marked as such whatever the interface language is. */
function Section({ section, lesson, progress, settings, onScore, onListened }: Shared & { section: LessonSection; lesson: CourseLesson }) {
  if (section.type === "quiz") {
    const questions = section.questions.filter((q): q is AnswerableQuestion => q.correctIndex !== undefined);
    return questions.length ? <Quiz questions={questions} /> : null;
  }
  if (section.type === "midi-exercise") {
    const exercise = exerciseById(section.exerciseId);
    if (!exercise) return null;
    const best = progress.best[exercise.exerciseId];
    return (
      <article className="card stack">
        <header lang="en" dir="ltr">
          <h2>{section.title}</h2>
          {section.instructions && <Prose text={section.instructions} />}
        </header>
        {best !== undefined && <p className="sub">{t("play.score", { n: best })}</p>}
        <PlayAlong exercise={exercise} title={section.title} settings={settings} onFinished={(s) => onScore(exercise.exerciseId, s)} onListened={onListened} />
      </article>
    );
  }
  if (section.type === "notation") {
    const data = section.vexflowData as unknown as Partial<StaffData> & { fingerboard?: { marks: BoardMark[] } };
    return (
      <article className="card stack" lang="en" dir="ltr">
        <h2>{section.title}</h2>
        {data.fingerboard && <Fingerboard marks={data.fingerboard.marks} label={section.title ?? ""} />}
        {data.measures && <Staff data={data as StaffData} label={section.title ?? ""} />}
      </article>
    );
  }
  return (
    <article className="card" lang="en" dir="ltr">
      <h2>{section.title}</h2>
      <Prose text={section.body} />
    </article>
  );
}

export function LessonView({ lesson, onOpen, ...shared }: Shared & { lesson: CourseLesson; onOpen: (id: string | null) => void }) {
  const next = ordered[ordered.indexOf(lesson) + 1];
  return (
    <section className="stack" aria-labelledby="lesson-h">
      <button className="link" onClick={() => onOpen(null)}><span className="flip" aria-hidden="true">←</span> {t("learn.back")}</button>
      <div lang="en" dir="ltr">
        <h1 id="lesson-h">{lesson.title}</h1>
        <ul className="plain">{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
      </div>
      {lesson.sections.map((s, i) => <Section key={i} section={s} lesson={lesson} {...shared} />)}
      {next && (
        <button className="row" onClick={() => onOpen(next.id)}>
          <span className="sub">{t("home.next")}</span>
          <span lang="en" dir="auto">{next.title}</span>
        </button>
      )}
    </section>
  );
}

export function Learn({ progress, onOpen }: { progress: Progress; onOpen: (id: string) => void }) {
  const upNext = nextLesson(ordered, progress.best);
  return (
    <section className="stack" aria-labelledby="learn-h">
      <h1 id="learn-h">{t("learn.title")}</h1>
      {tiers.map(({ tier, lessons }) => (
        <div key={tier} className="stack tight">
          <h2 className="tier">{t("learn.tier", { n: tier + 1 })}</h2>
          {lessons.map((l) => {
            const ex = lessonExercises(l);
            const tried = ex.filter((e) => progress.best[e.exerciseId] !== undefined).length;
            const done = lessonDone(l, progress.best);
            return (
              <button key={l.id} className="row" data-next={l === upNext} onClick={() => onOpen(l.id)}>
                <span lang="en" dir="auto">{l.title}</span>
                <span className="sub">
                  {done ? <span className="good">✓ {t("learn.done")}</span> : t("learn.exercises", { n: ex.length })}
                  {!done && tried > 0 && ` · ${tried}/${ex.length}`}
                  {l === upNext && ` · ${t("home.next")}`}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}

/** Shown under the tuner: a short warm-up, then the lesson to go on with. */
export function UpNext({ progress, warmedUp, onOpen }: { progress: Progress; warmedUp: boolean; onOpen: (id: string) => void }) {
  const next = nextLesson(ordered, progress.best);
  const warmup = ordered[0]!;
  return (
    <div className="stack tight">
      {!warmedUp && next !== warmup && (
        <button className="row" onClick={() => onOpen(warmup.id)}>
          <span className="sub">{t("home.warmup")}</span>
          <span lang="en" dir="auto">{warmup.title}</span>
        </button>
      )}
      {next && (
        <button className="row" data-next="true" onClick={() => onOpen(next.id)}>
          <span className="sub">{t("home.next")}</span>
          <span lang="en" dir="auto">{next.title}</span>
        </button>
      )}
    </div>
  );
}
