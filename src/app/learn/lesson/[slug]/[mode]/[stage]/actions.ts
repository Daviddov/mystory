"use server";

/**
 * Persisting a finished stage.
 *
 * THE DISTINCTION THIS FILE EXISTS TO KEEP. A `StageResult` arrives with three
 * lists, and they are not interchangeable:
 *
 *   met       the learner was SHOWN the word. Strength rises to
 *             `KNOWN_THRESHOLD` (2 = "pre-taught") and no higher, exactly as
 *             `finishPreTeach` does, because seeing a word is not recalling it.
 *             Coverage rising on exposure is deliberate; what keeps it honest is
 *             that a failed review drops the word straight back below the
 *             threshold.
 *   recalled   the learner answered correctly. `review(state, true)`.
 *   missed     the learner answered wrongly. `review(state, false)`, which
 *              drops the word below the threshold outright.
 *
 * `review()` is the only thing that moves a word up a rung. Nothing here
 * invents a strength or a due date, and nothing here shortens an interval to
 * make the review queue feel busier — `src/lib/knowledge/review.ts` explains at
 * length why that would be the wrong instinct.
 *
 * Strength is clamped before writing: `learner_words.strength` is checked
 * `between 0 and 9` and one out-of-range row rejects the whole statement.
 *
 * Only the stage's own words are sent to `putWordStates`. That function's name
 * does not say whether it upserts the given rows or replaces the learner's
 * whole set (gap 11 in docs/ARCHITECTURE.md); passing only what was touched is
 * correct under either reading of "upsert" and is what pre-teach does too.
 */
import { currentLearnerId, getWordStates, putWordStates } from "@learn/lib/data";
import { recordStage } from "@learn/lib/lessons/progress";
import { review } from "@learn/lib/knowledge";
import { KNOWN_THRESHOLD, MAX_LEMMA_LENGTH, MAX_STRENGTH } from "@learn/lib/types";
import type { Lemma, WordState } from "@learn/lib/types";
import type { StageResult } from "@learn/components/lesson/types";

/** A word met for the first time comes back tomorrow; recall is what sticks. */
const FIRST_REVIEW_DAYS = 1;

function usable(lemma: unknown): lemma is Lemma {
  return typeof lemma === "string" && lemma.length > 0 && lemma.length <= MAX_LEMMA_LENGTH;
}

function clamp(strength: number): number {
  return Math.min(Math.max(Math.round(strength), 0), MAX_STRENGTH);
}

export async function finishStage(slug: string, result: StageResult): Promise<void> {
  const learnerId = await currentLearnerId();
  if (!learnerId) return;

  const met = result.met.filter(usable);
  const recalled = result.recalled.filter(usable);
  const missed = result.missed.filter(usable);
  if (met.length === 0 && recalled.length === 0 && missed.length === 0) return;

  const now = new Date();
  const nowIso = now.toISOString();
  const metDueAt = new Date(now.getTime() + FIRST_REVIEW_DAYS * 86_400_000).toISOString();

  const existing = new Map<Lemma, WordState>(
    (await getWordStates(learnerId)).map((state): [Lemma, WordState] => [state.lemma, state]),
  );

  const prior = (lemma: Lemma): WordState =>
    existing.get(lemma) ?? { lemma, strength: 0, dueAt: nowIso, seenAt: nowIso };

  // One row per lemma, even if a lemma somehow appears in two lists: an answer
  // outranks an exposure, and a miss outranks a correct answer, because the
  // honest reading of "right once and wrong once" is that it is not yet known.
  const touched = new Map<Lemma, WordState>();

  for (const lemma of met) {
    const before = prior(lemma);
    touched.set(lemma, {
      lemma,
      strength: clamp(Math.max(before.strength, KNOWN_THRESHOLD)),
      dueAt: metDueAt,
      seenAt: nowIso,
    });
  }
  for (const lemma of recalled) {
    const graded = review(prior(lemma), true, now);
    touched.set(lemma, { ...graded, strength: clamp(graded.strength) });
  }
  for (const lemma of missed) {
    const graded = review(prior(lemma), false, now);
    touched.set(lemma, { ...graded, strength: clamp(graded.strength) });
  }

  await putWordStates(learnerId, [...touched.values()]);

  // The three modes word strength cannot speak for — practice, test, speak —
  // plus the resume point. `src/lib/lessons/progress.ts` says what that store
  // is and exactly what a restart loses.
  recordStage(learnerId, slug, result);
}
