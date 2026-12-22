import { useState } from "react";
import type { QuizQuestion } from "@keyboard-sensei/shared-types";
import { t } from "../i18n";

export type AnswerableQuestion = QuizQuestion & { correctIndex: number };

export function Quiz({ questions }: { questions: AnswerableQuestion[] }) {
  const [picked, setPicked] = useState<Record<string, number>>({});
  return (
    <section className="card stack">
      <h2>{t("quiz.title")}</h2>
      {questions.map((q) => {
        const answer = picked[q.id];
        const right = answer === q.correctIndex;
        return (
          <fieldset key={q.id} className="quiz">
            <legend lang="en" dir="ltr">{q.prompt}</legend>
            <div className="strings" lang="en" dir="ltr">
              {q.options.map((o, i) => (
                <button key={i} className="chip" aria-pressed={answer === i} onClick={() => setPicked((p) => ({ ...p, [q.id]: i }))}>{o}</button>
              ))}
            </div>
            <div role="status">
              {answer !== undefined && (
                <p className={right ? "good" : "warn"}>
                  <strong>{right ? `✓ ${t("quiz.correct")}` : `✗ ${t("quiz.wrong")}`}</strong>
                  {right && q.explanation && <span lang="en" dir="ltr"> {q.explanation}</span>}
                </p>
              )}
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}
