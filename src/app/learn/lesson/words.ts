import "server-only";

/**
 * ONE LESSON'S WORDS FOR A SCREEN OUTSIDE /lesson.
 *
 * /games/words serves a round built from one lesson's words, so it has to be
 * able to turn a lesson slug into lemmas. It asks here rather than reaching
 * into `@learn/lib/lessons` itself: which words a lesson holds and which of them
 * this learner knows are the lesson shell's questions, and `applyStrengths`
 * plus `knownLemmasIn` are the one place either is answered.
 *
 * IT TAKES THE LEARNER AND THE STATES IT IS GIVEN, and queries nothing. The
 * games section has already read both by the time it needs this
 * (src/app/games/learner.ts), and `getWordStates` is not request-cached, so
 * loading them again here would be a second query for data the caller is
 * holding.
 */
import { applyStrengths, knownLemmasIn } from "@learn/components/lesson/progress";
import type { Lesson } from "@learn/components/lesson/types";
import type { Learner, WordState } from "@learn/lib/types";
import { lessonRequestFor, lessonSource } from "./content";

export interface LessonWordSet {
  lesson: Lesson;
  /** The lemmas of the lesson this learner knows, in teaching order. */
  known: string[];
}

/**
 * The lesson, stamped with this learner's strengths, and its known lemmas.
 *
 * Null when there is no content module or no such lesson — the caller then
 * behaves exactly as it would with no lesson named, which is how a stale or
 * hand-typed link degrades instead of erroring.
 */
export async function lessonWordSet(
  slug: string,
  learner: Learner,
  states: readonly WordState[],
): Promise<LessonWordSet | null> {
  const source = lessonSource();
  if (!source) return null;
  const raw = await source.getLesson(slug, lessonRequestFor(learner));
  if (!raw) return null;
  const lesson = applyStrengths(raw, states);
  return { lesson, known: knownLemmasIn(lesson) };
}
