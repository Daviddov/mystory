/**
 * The learner for the pages under /games, with their word states.
 *
 * The session itself lives in `src/lib/data/session.ts` and is not duplicated:
 * this is only the pair of reads every game screen in this section needs. The
 * learn module has its own equivalent, which also computes `knownLemmas` for
 * coverage — the games do not rank books, so they do not pay for that.
 */
import "server-only";
import { getCurrentLearner, getWordStates, syncPublishedBooks } from "@learn/lib/data";
import { isLanguageCode, type LanguageCode } from "@learn/lib/lang";
import { DEFAULT_UI_LANGUAGE } from "@learn/components/lesson/labels";
import type { Learner, WordState } from "@learn/lib/types";

export interface GamesLearner {
  learner: Learner;
  states: WordState[];
  /**
   * The language every screen in this section speaks, narrowed once.
   *
   * `Learner.uiLanguage` is `BookLanguage` and the components speak
   * `LanguageCode` — the same three values declared in two files, as
   * src/lib/types.ts explains. Narrowing it here keeps five pages from each
   * doing it slightly differently.
   */
  ui: LanguageCode;
}

/** Null when there is no usable learner; callers redirect to the chooser. */
export async function loadGamesLearner(): Promise<GamesLearner | null> {
  const [learner] = await Promise.all([getCurrentLearner(), syncPublishedBooks()]);
  if (!learner) return null;
  return {
    learner,
    states: await getWordStates(learner.id),
    ui: isLanguageCode(learner.uiLanguage) ? learner.uiLanguage : DEFAULT_UI_LANGUAGE,
  };
}
