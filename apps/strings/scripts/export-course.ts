/**
 * Writes src/data/violin-course.json from the existing violin content (read-only).
 * This is the only file that reaches into the old content location. When the shared
 * course-format package lands, switch the two imports below to it.
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lessons, exercises } from "../../api/src/content.ts";

const here = dirname(fileURLToPath(import.meta.url));
const violinLessons = lessons.filter((l) => l.instrument === "violin");
const ids = new Set(violinLessons.flatMap((l) => l.sections.filter((s) => s.type === "midi-exercise").map((s) => (s as { exerciseId: string }).exerciseId)));
const violinExercises = exercises.filter((e) => ids.has(e.exerciseId));
const out = resolve(here, "../src/data/violin-course.json");
writeFileSync(out, JSON.stringify({ lessons: violinLessons.map((l, i) => ({ ...l, order: i })), exercises: violinExercises }));
console.log(`${violinLessons.length} lessons, ${violinExercises.length} exercises`);
