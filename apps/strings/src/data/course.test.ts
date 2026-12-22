import { describe, expect, it } from "vitest";
import { course, exerciseById, lessonExercises, lessonsByTier } from "./course";

describe("violin course data", () => {
  it("loads non-empty lessons and exercises", () => {
    expect(course.lessons.length).toBeGreaterThan(0);
    expect(course.exercises.length).toBeGreaterThan(0);
  });
  it("looks up exercises by id and returns undefined for unknown ids", () => {
    const first = course.exercises[0]!;
    expect(exerciseById(first.exerciseId)).toBe(first);
    expect(exerciseById("non-existent-exercise-id")).toBeUndefined();
  });
  it("resolves every midi-exercise section referenced by a lesson", () => {
    let totalRefs = 0;
    for (const lesson of course.lessons) {
      const expectedCount = lesson.sections.filter((s) => s.type === "midi-exercise").length;
      const resolved = lessonExercises(lesson);
      expect(resolved).toHaveLength(expectedCount);
      totalRefs += resolved.length;
    }
    expect(totalRefs).toBeGreaterThan(0);
  });
  it("groups lessons by tier in ascending order without dropping any lesson", () => {
    const groups = lessonsByTier();
    expect(groups.length).toBeGreaterThan(0);
    for (let i = 1; i < groups.length; i++) {
      expect(groups[i]!.tier).toBeGreaterThan(groups[i - 1]!.tier);
    }
    const groupedCount = groups.reduce((acc, g) => acc + g.lessons.length, 0);
    expect(groupedCount).toBe(course.lessons.length);
  });
  it("ships exercises with valid tempo and expected notes", () => {
    for (const ex of course.exercises) {
      expect(ex.tempoBpm).toBeGreaterThan(0);
      expect(ex.expected.length).toBeGreaterThan(0);
    }
  });
});
