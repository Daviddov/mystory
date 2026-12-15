/**
 * WHERE A FINISHED MODE LEADS. Pure — no I/O, no React — so the page loads the
 * facts and this decides, and the decision is testable without a database.
 *
 * THE HOLE THIS CLOSES. The last stage of a mode offered one control: "back to
 * the lesson". Finish all five modes and the lesson offered nothing at all —
 * the tree closed on itself and the learner's reward for finishing was a dead
 * end. There was no link from a lesson to a book, to the next lesson or to a
 * game anywhere in the product.
 *
 * THE ORDER, and the argument for it. One primary step, the rest offered
 * quietly beneath it:
 *
 *  1. ANOTHER MODE OF THIS LESSON, when one is unfinished. The learner is
 *     inside this lesson and its words are the words they have just been
 *     shown; the cheapest real progress available is the part of it they have
 *     not done. `unfinishedModes` is the lesson's own counter (see
 *     ./progress), not a second record of what is done.
 *  2. THE NEXT LESSON, and ONLY when every mode of this one is complete.
 *     Offering it while a mode is unfinished would quietly recommend
 *     abandoning the lesson; offering nothing when the course has more to
 *     teach is the dead end this file exists to end.
 *  3. A BOOK — a real page of the corpus that uses this lesson's words, the
 *     same page the lesson screen's books section offers, from the same query
 *     (./stories), so the two cannot disagree.
 *  4. A GAME, when a board can be built from the words this learner knows.
 *
 * Steps 3 and 4 are offered BESIDE 1 and 2 rather than instead of them: a book
 * is worth reaching for whether or not the lesson is finished.
 *
 * NOTHING IS EVER INVENTED. Every step comes from a fact the caller loaded: a
 * mode that is genuinely unfinished, a lesson that genuinely exists, a page
 * that genuinely matched, a board that could genuinely be built. With none of
 * them the result is the lessons index — still a way out, and still true.
 */
import type { StoryPage } from "@learn/lib/stories/types";
import { LESSON_ROOT, lessonHref, modeHref } from "./routes";
import { bookHref } from "./stories";
import type { FlowStep } from "./flow";
import type { Lesson, LessonModeId } from "./types";

/** The lesson after this one in the course, as a menu row knows it. */
export interface NextLesson {
  slug: string;
  number: number;
  title: string;
}

/** Everything the caller had to load for a decision to be possible. */
export interface NextFacts {
  /** From `unfinishedModes(lesson, record)`. Empty means the lesson is done. */
  unfinished: readonly LessonModeId[];
  /** Absent on the last lesson of the course. */
  nextLesson?: NextLesson;
  /** The best matched page, already filtered to a published illustration. */
  book?: StoryPage;
  /**
   * Where a game built from this lesson's words lives, when one can be built.
   * A string rather than a flag because the games section owns its own URLs;
   * this file never spells one.
   */
  gameHref?: string;
  /**
   * The next step of the lesson path after this mode (./flow). When present
   * it is THE next step: a lesson is a path, not five equal modes.
   */
  flowNext?: FlowStep;
  /** Every step of the lesson path is done. Overrides `unfinished` when set. */
  lessonDone?: boolean;
}

export type LessonNext =
  | { kind: "mode"; href: string; mode: LessonModeId }
  | { kind: "step"; href: string; step: FlowStep }
  | { kind: "lesson"; href: string; lesson: NextLesson }
  | { kind: "book"; href: string; book: StoryPage }
  | { kind: "game"; href: string }
  | { kind: "lessons"; href: string };

/**
 * The steps on offer at the end of `mode`, best first. Never empty.
 *
 * The current mode is skipped as a candidate even when its counter is short:
 * the learner has just reached the end of it, and sending them back into it is
 * the loop this screen is here to break. The lesson is still not called
 * finished in that case, so no next lesson is offered either — `lessonIsDone`
 * says which of the two it was.
 */
export function nextSteps(lesson: Lesson, mode: LessonModeId, facts: NextFacts): LessonNext[] {
  const steps: LessonNext[] = [];

  const another = facts.unfinished.find((candidate) => candidate !== mode);
  if (facts.flowNext) {
    steps.push({ kind: "step", step: facts.flowNext, href: facts.flowNext.href });
  } else if (another) {
    steps.push({ kind: "mode", mode: another, href: modeHref(lesson.slug, another) });
  } else if (lessonIsDone(facts) && facts.nextLesson) {
    steps.push({
      kind: "lesson",
      lesson: facts.nextLesson,
      href: lessonHref(facts.nextLesson.slug),
    });
  }

  if (facts.book) steps.push({ kind: "book", book: facts.book, href: bookHref(facts.book) });
  if (facts.gameHref) steps.push({ kind: "game", href: facts.gameHref });

  if (steps.length === 0) steps.push({ kind: "lessons", href: LESSON_ROOT });
  return steps;
}

/** Every one of the five modes complete, by the lesson's own counters. */
export function lessonIsDone(facts: Pick<NextFacts, "unfinished" | "lessonDone">): boolean {
  return facts.lessonDone ?? facts.unfinished.length === 0;
}
