/**
 * The learner for the pages under /learn, with their word states loaded.
 *
 * The session itself — the cookie, the id, `getCurrentLearner` — lives in
 * `src/lib/data/session.ts`, because the reading view needs exactly the same
 * thing and two copies would eventually disagree. What is left here is only
 * the extra loading that the learn screens want and the reader does not.
 */
import { getCurrentLearner, getKnownLemmas, getWordStates } from "@learn/lib/data";
import { knownLemmas } from "@learn/lib/knowledge";
import type { Learner, Lemma, WordState } from "@learn/lib/types";

export interface LearnerContext {
  learner: Learner;
  states: WordState[];
  known: Set<Lemma>;
}

/**
 * The learner plus their word states, or null when there is no usable learner.
 * Callers redirect to /learn/placement on null.
 */
export async function loadLearner(): Promise<LearnerContext | null> {
  const learner = await getCurrentLearner();
  if (!learner) return null;
  const states = await getWordStates(learner.id);
  return { learner, states, known: knownLemmas(states) };
}

/** The learner and their known words, with no word states loaded. */
export interface ShelfLearnerContext {
  learner: Learner;
  known: Set<Lemma>;
}

/**
 * The learner plus the lemmas they KNOW, for a screen that only needs those.
 *
 * ARCHITECTURE GAP 14. `loadLearner` reads every `learner_words` row with all
 * four columns, which is right for /learn/review and the games: both schedule,
 * so both need `dueAt` and `strength`. The shelf does not. It intersects the
 * known set with each book's lemmas and shows a count, and it never looks at a
 * due date — so this asks the database for the one column, with the threshold
 * applied as a `.gte` rather than in this process. Measured on the real lemma
 * list: 69.4 KB rather than 339.0 KB for a learner placed at the top band.
 *
 * `knownLemmas(states)` and `getKnownLemmas(id)` apply the SAME test, both
 * written against KNOWN_THRESHOLD, so the shelf and the review screen cannot
 * disagree about what this learner knows.
 */
export async function loadShelfLearner(): Promise<ShelfLearnerContext | null> {
  const learner = await getCurrentLearner();
  if (!learner) return null;
  return { learner, known: await getKnownLemmas(learner.id) };
}
