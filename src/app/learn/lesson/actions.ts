"use server";

import { currentLearnerId, markBookStarted } from "@learn/lib/data";
import { recordStep, type LessonStepId } from "@learn/lib/lessons/progress";
import { isWordGroupId } from "@learn/components/lesson/types";

/**
 * The learner opened a step of the lesson path that is a story: the lesson's
 * own story, or a book of its reading step. Records the step, and marks the
 * library book started in `learner_books` so the shelf and the counters see
 * it. Called once when the story screen or the reader mounts.
 */
export async function markLessonStep(
  slug: string,
  step: LessonStepId,
  bookId?: string,
): Promise<void> {
  if (!isWordGroupId(slug) || (step !== "story" && step !== "reading")) return;
  const learnerId = await currentLearnerId();
  if (!learnerId) return;
  recordStep(learnerId, slug, step);
  if (bookId) {
    try {
      await markBookStarted(learnerId, bookId);
    } catch (error) {
      console.error("[lesson] could not mark the book started", error);
    }
  }
}
