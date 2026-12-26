import type { Lesson, MidiExercise } from "@keyboard-sensei/shared-types";
import { chainLessons } from "./authoring/helpers.js";
import { estimateLessonMinutes } from "./authoring/build.js";
import { COURSE_LESSON_TIERS, validateCourseTiers, withCourseTier } from "./tiers.js";
import { guitarChordsLessons, guitarExercises, guitarFoundationsLessons } from "./guitar/guitar.js";
import { buildGuitarAdvancedLessons, guitarAdvancedExercises } from "./guitar/guitar-advanced.js";
import { violinLessons, violinExercises } from "./violin/violin.js";
import { violinTier34Exercises, violinTier34Lessons } from "./violin/violin-tier34.js";

export type CourseInstrument = "guitar" | "violin";

/** A finished, self-consistent course: lessons in display order with unlock chains, tiers and time estimates applied. */
export interface Course {
  instrument: CourseInstrument;
  lessons: Lesson[];
  exercises: MidiExercise[];
}

const byTier = (sequence: Lesson[]): Lesson[] => [...sequence].sort((a, b) => COURSE_LESSON_TIERS[a.id]!.tier - COURSE_LESSON_TIERS[b.id]!.tier);

const lastId = (path: Lesson[]): string => {
  const last = path[path.length - 1];
  if (!last) throw new Error("course-content: an instrument path is empty");
  return last.id;
};

function finish(instrument: CourseInstrument, paths: Lesson[], exercises: MidiExercise[]): Course {
  const exerciseById = new Map(exercises.map((exercise) => [exercise.exerciseId, exercise]));
  const lessons = paths.map(withCourseTier).map((lesson) => ({ ...lesson, estimatedMinutes: estimateLessonMinutes(lesson, exerciseById) }));
  validateCourseTiers(lessons);
  return { instrument, lessons, exercises };
}

/** Guitar: two independent paths (foundations; chords and rhythm), each continuing into tiers 3-4. Nothing requires a piano lesson. */
export function buildGuitarCourse(): Course {
  const foundationsBase = chainLessons(byTier(guitarFoundationsLessons));
  const chordsBase = chainLessons(byTier(guitarChordsLessons), ["guitar-open-string-rhythm"]);
  const advanced = buildGuitarAdvancedLessons({ foundations: [lastId(foundationsBase)], chordsRhythm: [lastId(chordsBase)] });
  const foundations = [...foundationsBase, ...advanced.filter((lesson) => lesson.path === "guitar-foundations")];
  const chords = [...chordsBase, ...advanced.filter((lesson) => lesson.path === "guitar-chords-rhythm")];
  return finish("guitar", [...foundations, ...chords], [...guitarExercises, ...guitarAdvancedExercises]);
}

/** Violin: opens immediately; the technique path (tiers 3-4) follows the last foundations lesson. */
export function buildViolinCourse(): Course {
  const foundations = chainLessons(byTier(violinLessons));
  const technique = violinTier34Lessons([lastId(foundations)]);
  return finish("violin", [...foundations, ...technique], [...violinExercises, ...violinTier34Exercises]);
}
