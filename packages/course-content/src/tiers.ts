import type { Lesson, SkillChip, TierId } from "@keyboard-sensei/shared-types";
import { GUITAR_LESSON_TIERS } from "./guitar/guitar-tiers.js";
import { VIOLIN_LESSON_TIERS } from "./violin/violin.js";
import { guitarAdvancedLessons } from "./guitar/guitar-advanced.js";
import { violinTier34Lessons } from "./violin/violin-tier34.js";

export interface TierAssignment {
  tier: TierId;
  skills: SkillChip[];
}

const at = (tier: TierId, skills: SkillChip[]): TierAssignment => ({ tier, skills });

/** Tier and skill chips for every lesson in this package, keyed by the permanent lesson id. */
export const COURSE_LESSON_TIERS: Record<string, TierAssignment> = {
  ...(Object.fromEntries(Object.entries(VIOLIN_LESSON_TIERS).map(([id, a]) => [id, at(a.tier as TierId, [...a.skills] as SkillChip[])])) as Record<string, TierAssignment>),
  ...GUITAR_LESSON_TIERS,
  ...Object.fromEntries([...guitarAdvancedLessons, ...violinTier34Lessons()].map((lesson) => [lesson.id, at(lesson.tier, [...lesson.skills])])),
};

export function withCourseTier(lesson: Lesson): Lesson {
  const assignment = COURSE_LESSON_TIERS[lesson.id];
  if (!assignment) throw new Error(`Lesson ${lesson.id} has no tier assignment (course-content/tiers.ts)`);
  return { ...lesson, tier: assignment.tier, skills: assignment.skills };
}

/** Every lesson has a valid tier and skills, and nothing waits on a later tier. Checks only ids inside `lessons`. */
export function validateCourseTiers(lessons: readonly Lesson[]): void {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  for (const lesson of lessons) {
    if (!Number.isInteger(lesson.tier) || lesson.tier < 0 || lesson.tier > 7) throw new Error(`Lesson ${lesson.id} has an invalid tier`);
    if (lesson.skills.length === 0) throw new Error(`Lesson ${lesson.id} has no skills`);
    for (const requiredId of lesson.unlockCriteria.requiresLessonIds) {
      const required = byId.get(requiredId);
      if (!required) throw new Error(`Lesson ${lesson.id} requires unknown lesson ${requiredId}`);
      if (required.tier > lesson.tier) throw new Error(`Lesson ${lesson.id} (tier ${lesson.tier}) requires ${requiredId} from a later tier (${required.tier})`);
    }
  }
}
