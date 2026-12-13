"use server";

/**
 * Persisting what a cloze round showed about the learner's words.
 *
 * A cloze item IS retrieval practice, so an answer is real evidence and is fed
 * into the same schedule the review screen uses — the product's measured
 * outcome is words moved from unknown to known, and a game that leaves no
 * trace in `learner_words` does not move that number.
 *
 * Three limits, all of them deliberate:
 *
 *  1. Only a lemma the learner ALREADY has a row for is touched. A game does
 *     not invent vocabulary rows: `ClozeItem.lemma` is set only on an exact
 *     match (see src/components/games/cloze.ts), because the normalizer is
 *     heuristic and Hebrew-only, and scheduling the wrong lemma is worse than
 *     scheduling none.
 *  2. `review()` does the grading. Nothing here computes a strength or a due
 *     date; the ladder lives in src/lib/knowledge/review.ts.
 *  3. One result per lemma per round, first answer wins — re-asking a word in
 *     the same session is what that module's header tells us not to reward.
 */
import { getCurrentLearner, getWordStates, putWordStates } from "@learn/lib/data";
import { review } from "@learn/lib/knowledge";
import { MAX_STRENGTH } from "@learn/lib/types";
import type { WordState } from "@learn/lib/types";
import type { ClozeResult } from "@learn/components/games/types";

export async function saveClozeRound(results: ClozeResult[]): Promise<void> {
  const learner = await getCurrentLearner();
  if (!learner || results.length === 0) return;

  const states = new Map((await getWordStates(learner.id)).map((state) => [state.lemma, state]));

  const graded = new Map<string, WordState>();
  for (const result of results) {
    if (graded.has(result.lemma)) continue;
    const state = states.get(result.lemma);
    // No row, no guess: a word this learner has never been taught is not
    // created by having appeared in a game.
    if (!state) continue;
    graded.set(result.lemma, review(state, result.correct));
  }
  if (graded.size === 0) return;

  await putWordStates(
    learner.id,
    [...graded.values()].map((state) => ({
      ...state,
      strength: Math.min(Math.max(Math.round(state.strength), 0), MAX_STRENGTH),
    })),
  );
}
