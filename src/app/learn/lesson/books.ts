import "server-only";

/**
 * THE SEAM between a lesson and the library. One file, so the lesson screen
 * and the end of a mode ask src/lib/stories the same question in the same way.
 *
 * WHAT IT DOES NOT DO: it does not rank, score, filter by hand or pad. The
 * ranking is `lessonPages`'s and the query is the one
 * `src/components/lesson/stories.ts` argues for (published AND illustrated,
 * because the rows render the picture and `/media/*` serves nothing else).
 * This file only knows three things the module cannot know:
 *
 *  1. A LESSON SLUG IS A THEME ID. `src/lib/lessons` sets `Lesson.slug` to the
 *     theme it was built from ("one lesson per theme"), and `isWordGroupId` is
 *     where that is checked rather than asserted — an unknown slug yields no
 *     books instead of a crash.
 *  2. THE LANGUAGE IS THE LESSON'S OWN `targetLanguage`, never the learner's
 *     stored preference and never the language the books are written in. The
 *     lesson states what it teaches and the pages have to be in that language
 *     or the offer is a Hebrew page to someone learning Arabic — which is
 *     exactly the bug src/app/games/material.ts was carrying.
 *  3. A MISSING ARTIFACT IS NOT A CRASH, AND NOT AN EMPTY CORPUS EITHER.
 *     `storiesFile` throws when a language's index has not been built. A
 *     lesson screen that cannot ask the library should still render the
 *     lesson, so the failure is logged and reported as `unknown` — "we could
 *     not read the list", which is what the learner is told — rather than
 *     500ing on a side feature or claiming the library holds nothing.
 */
import { readingBooks } from "@learn/lib/lessons/story";
import type { BookEvidence } from "@learn/lib/lessons/anchor";
import { lessonHasPages, lessonPages } from "@learn/lib/stories";
import type { StoryPage } from "@learn/lib/stories/types";
import {
  LESSON_BOOKS,
  LESSON_BOOK_QUERY,
  bestPagePerBook,
} from "@learn/components/lesson/stories";
import type { LessonBookOffer } from "@learn/components/lesson/stories";
import { isWordGroupId } from "@learn/components/lesson/types";
import type { Lesson, WordGroupId } from "@learn/components/lesson/types";

/** The theme a lesson is, or undefined when its slug is not one. */
export function lessonTheme(lesson: Pick<Lesson, "slug">): WordGroupId | undefined {
  return isWordGroupId(lesson.slug) ? lesson.slug : undefined;
}

/**
 * What this lesson has to offer, as one of the four facts
 * `LessonBookOffer` sets out — so the screen can say which of them it is
 * instead of rendering the same empty box for all four.
 *
 * THE SECOND QUESTION IS ASKED ONLY WHEN THE FIRST COMES BACK EMPTY, and it is
 * asked with `lessonHasPages`, which answers a yes or a no without loading a
 * page: did the corpus use these words anywhere at all? "Nothing uses these
 * words" and "they are used, on pages we cannot show you" are different
 * sentences, and the learner is owed the true one.
 */
export function lessonBookOffer(lesson: Lesson, max: number = LESSON_BOOKS): LessonBookOffer {
  const theme = lessonTheme(lesson);
  // Not a theme of the course: there are no books because there is no lesson,
  // which is "none" and not a failure to read anything.
  if (!theme) return { kind: "none" };
  try {
    const pages = bestPagePerBook(
      lessonPages(lesson.targetLanguage, theme, LESSON_BOOK_QUERY),
      max,
    );
    if (pages.length > 0) return { kind: "books", pages };
    // Unfiltered on purpose: the question here is whether the words appear in
    // the corpus at all, not whether we could render the page they appear on.
    return lessonHasPages(lesson.targetLanguage, theme)
      ? { kind: "unservable" }
      : { kind: "none" };
  } catch (error) {
    console.error("[lesson] could not read the story-page index", error);
    return { kind: "unknown" };
  }
}

/**
 * Just the pages, for a caller that only wants the best one (the end of a
 * mode offers a book or it does not, and has no sentence to say about why).
 */
export function lessonBooks(lesson: Lesson, max: number = LESSON_BOOKS): StoryPage[] {
  const offer = lessonBookOffer(lesson, max);
  return offer.kind === "books" ? offer.pages : [];
}

// --------------------------------------------------------------------------
// The reading step: whole books, not single pages
// --------------------------------------------------------------------------


/** How many books the reading step offers. */
export const READING_BOOKS = 6;

/**
 * The library books for the reading step: whole books that use at least two
 * of the lesson's words, simplest and richest first, never the lesson's own
 * opening story (that one was step 1).
 */
export function lessonReading(lesson: Lesson, max: number = READING_BOOKS): BookEvidence[] {
  const theme = lessonTheme(lesson);
  if (!theme) return [];
  const targets = lesson.stages.flatMap((stage) => stage.words.map((word) => word.target));
  try {
    return readingBooks(lesson.targetLanguage, theme, targets, lesson.story?.bookId, max);
  } catch (error) {
    console.error("[lesson] could not rank the reading books", error);
    return [];
  }
}
