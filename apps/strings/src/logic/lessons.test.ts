import { describe, expect, it } from "vitest";
import { course, lessonExercises } from "../data/course";
import { lessonDone, nextLesson } from "./lessons";

const first = course.lessons[0]!;
const passed = (score: number) => Object.fromEntries(lessonExercises(first).map((e) => [e.exerciseId, score]));

describe("lesson progress", () => {
  it("needs the pass mark on every exercise", () => {
    expect(lessonDone(first, {})).toBe(false);
    expect(lessonDone(first, passed(69))).toBe(false);
    expect(lessonDone(first, passed(70))).toBe(true);
  });
  it("continues with the first unfinished lesson", () => {
    expect(nextLesson(course.lessons, {})?.id).toBe(first.id);
    expect(nextLesson(course.lessons, passed(90))?.id).toBe(course.lessons[1]!.id);
    const all = Object.fromEntries(course.exercises.map((e) => [e.exerciseId, 100]));
    expect(nextLesson(course.lessons, all)).toBeNull();
  });
});
