import type { Lesson, MidiExercise } from "@keyboard-sensei/shared-types";
import raw from "./violin-course.json";

export type CourseLesson = Lesson & { order: number };
export const course = raw as unknown as { lessons: CourseLesson[]; exercises: MidiExercise[] };

const byId = new Map(course.exercises.map((e) => [e.exerciseId, e]));
export const exerciseById = (id: string): MidiExercise | undefined => byId.get(id);

export function lessonExercises(lesson: Lesson): MidiExercise[] {
  return lesson.sections
    .filter((s) => s.type === "midi-exercise")
    .map((s) => byId.get((s as { exerciseId: string }).exerciseId))
    .filter((e): e is MidiExercise => !!e);
}

/** Tier -> lessons, tiers ascending. */
export function lessonsByTier(): { tier: number; lessons: CourseLesson[] }[] {
  const map = new Map<number, CourseLesson[]>();
  for (const l of course.lessons) map.set(l.tier, [...(map.get(l.tier) ?? []), l]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([tier, lessons]) => ({ tier, lessons }));
}
