"use server";

/** Persists a finished review session. */
import { getCurrentLearner, putWordStates } from "@learn/lib/data";
import { MAX_STRENGTH } from "@learn/lib/types";
import type { WordState } from "@learn/lib/types";

/**
 * Stores the graded words. The grading itself happened in `review()`; this only
 * writes, and it clamps `strength` because `learner_words.strength` is checked
 * `between 0 and 9` and one out-of-range row would reject the whole statement.
 */
export async function saveReview(graded: WordState[]): Promise<void> {
  const learner = await getCurrentLearner();
  if (!learner || graded.length === 0) return;
  await putWordStates(
    learner.id,
    graded.map((state) => ({
      ...state,
      strength: Math.min(Math.max(Math.round(state.strength), 0), MAX_STRENGTH),
    })),
  );
}
