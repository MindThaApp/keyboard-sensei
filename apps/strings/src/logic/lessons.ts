import type { CourseLesson } from "../data/course";
import { lessonExercises } from "../data/course";

/** A lesson is done when every exercise has reached the lesson's pass mark. */
export function lessonDone(lesson: CourseLesson, best: Record<string, number>): boolean {
  const pass = lesson.unlockCriteria?.minScore ?? 70;
  const exercises = lessonExercises(lesson);
  return exercises.length > 0 && exercises.every((e) => (best[e.exerciseId] ?? -1) >= pass);
}

/** The first lesson that is not done yet, in course order; null when the course is finished. */
export function nextLesson(lessons: readonly CourseLesson[], best: Record<string, number>): CourseLesson | null {
  return lessons.find((l) => !lessonDone(l, best)) ?? null;
}
