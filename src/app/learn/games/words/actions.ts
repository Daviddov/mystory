"use server";

/**
 * Persisting what a matching board showed about the learner's words.
 *
 * The games screen tells the learner that "the games feed the same review
 * dates as the practice", and until now that was true of the cloze game and
 * false of this one: a learner could match six words correctly and leave no
 * trace in `learner_words` at all. A claim the product makes about itself has
 * to be kept by the code.
 *
 * The limits are the cloze action's, for the same reasons:
 *
 *  1. Only a lemma the learner ALREADY has a row for is touched. A game does
 *     not invent vocabulary rows.
 *  2. `review()` does the grading. Nothing here computes a strength or a due
 *     date; the ladder lives in src/lib/knowledge/review.ts, and it only moves
 *     a word up when its interval has elapsed.
 *  3. One result per lemma per round, first answer wins.
 *
 * What is different here is what counts as evidence. A matching board can be
 * solved partly by elimination, so `WordMatch` reports a pair as correct only
 * when it was placed at the first attempt, and leaves the LAST pair out
 * entirely — by then it can only go one way, and crediting it would be
 * crediting the shape of the board rather than the learner.
 */
import { getCurrentLearner, getWordStates, putWordStates } from "@learn/lib/data";
import { review } from "@learn/lib/knowledge";
import type { WordState } from "@learn/lib/types";
import type { WordMatchResult } from "@learn/components/games/types";

export async function saveWordRound(results: WordMatchResult[]): Promise<void> {
  const learner = await getCurrentLearner();
  if (!learner || results.length === 0) return;

  const states = new Map((await getWordStates(learner.id)).map((state) => [state.lemma, state]));

  const graded = new Map<string, WordState>();
  for (const result of results) {
    if (graded.has(result.lemma)) continue;
    const state = states.get(result.lemma);
    // No row, no guess: a word this learner has never been taught is not
    // created by having appeared on a board.
    if (!state) continue;
    graded.set(result.lemma, review(state, result.correct));
  }

  if (graded.size > 0) await putWordStates(learner.id, [...graded.values()]);
}
