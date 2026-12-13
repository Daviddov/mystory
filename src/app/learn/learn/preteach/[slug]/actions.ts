"use server";

import { redirect } from "next/navigation";
import { getBook, getWordStates, markBookStarted, putWordStates } from "@learn/lib/data";
import { KNOWN_THRESHOLD } from "@learn/lib/types";
import type { Lemma, WordState } from "@learn/lib/types";
import { currentLearnerId } from "@learn/lib/data";

/** A pre-taught word comes back the next day; recall is what makes it stick. */
const FIRST_REVIEW_DAYS = 1;

/**
 * Records the lesson and opens the book.
 *
 * Strength is raised to `KNOWN_THRESHOLD` (2 = "pre-taught") and no higher: the
 * learner has seen the word, not recalled it. `review()` is what moves it up
 * from here, and only `review()` — nothing in this module invents a strength.
 *
 * Only the touched words are sent to `putWordStates`; see the module report for
 * the ambiguity in that function's name.
 */
export async function finishPreTeach(slug: string, lemmas: Lemma[]): Promise<void> {
  const learnerId = await currentLearnerId();
  if (!learnerId) return redirect("/learn/learn/language");

  const book = await getBook(slug);
  if (!book) return redirect("/learn/learn");

  const clean = lemmas.filter(
    (lemma) => typeof lemma === "string" && lemma.length > 0 && lemma.length <= 40,
  );

  if (clean.length > 0) {
    const now = new Date();
    const nowIso = now.toISOString();
    const dueAt = new Date(now.getTime() + FIRST_REVIEW_DAYS * 86_400_000).toISOString();

    const existing = new Map<Lemma, WordState>(
      (await getWordStates(learnerId)).map((state): [Lemma, WordState] => [state.lemma, state]),
    );

    const touched: WordState[] = clean.map((lemma) => {
      const prior = existing.get(lemma);
      return {
        lemma,
        strength: Math.max(prior?.strength ?? 0, KNOWN_THRESHOLD),
        dueAt,
        seenAt: nowIso,
      };
    });

    await putWordStates(learnerId, touched);
  }

  await markBookStarted(learnerId, book.id);
  redirect(`/learn/read/${slug}`);
}
