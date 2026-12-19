import "server-only";

/**
 * Loading a lesson for the learner making this request.
 *
 * One place, so the four screens under /lesson cannot disagree about who the
 * learner is, which lesson they asked for or what happens when the content
 * module is not wired in. The session itself comes from
 * `src/lib/data/session.ts` — the cookie, the id validation and
 * `getCurrentLearner` are owned there and are deliberately not re-implemented
 * here, for the reason that file gives.
 *
 * Reading the cookie makes every caller per-request. That is why no page under
 * /lesson sets `dynamic = "force-dynamic"`: it would be redundant and would
 * hide the fact from whoever reads the route next.
 */
import { cache } from "react";
import { getCurrentLearner, getWordStates, listLearnerBooks, syncPublishedBooks } from "@learn/lib/data";
import { lastStage, type LastStage } from "@learn/lib/lessons";
import { KNOWN_THRESHOLD } from "@learn/lib/types";
import type { Learner, WordState } from "@learn/lib/types";
import { applyStrengths } from "@learn/components/lesson/progress";
import type { Lesson, LessonOutline, LessonProgressRecord } from "@learn/components/lesson/types";
import { lessonRequestFor, lessonSource } from "./content";
import type { LessonRequest } from "./content";

export interface LessonLearner {
  learner: Learner;
  /**
   * The learner's word states, or undefined when the store could not answer.
   *
   * Undefined and empty are different facts and the screens treat them
   * differently: an empty list means this learner knows no words yet, and
   * undefined means we do not know, in which case a counter is left blank
   * rather than printed as a zero nobody can stand behind.
   */
  states?: WordState[];
  request: LessonRequest;
}

/**
 * The learner plus their word states, or null when there is no usable one.
 * Wrapped in React `cache()` so a page and its `generateMetadata` share one
 * read of the learner's words per request.
 */
export const lessonLearner = cache(async (): Promise<LessonLearner | null> => {
  const [learner] = await Promise.all([getCurrentLearner(), syncPublishedBooks()]);
  if (!learner) return null;
  const request = lessonRequestFor(learner);
  try {
    return { learner, states: await getWordStates(learner.id), request };
  } catch (error) {
    console.error("[lesson] could not read this learner's words", error);
    return { learner, request };
  }
});

/**
 * "שיעור 1 · אני ואתה" for the browser tab, or undefined when there is no
 * learner or no such lesson (the layout's own title then stands).
 */
export async function lessonTitle(slug: string): Promise<{ number: number; title: string } | undefined> {
  const context = await lessonLearner();
  const source = lessonSource();
  if (!context || !source) return undefined;
  const lesson = await source.getLesson(slug, context.request);
  return lesson ? { number: lesson.number, title: lesson.title } : undefined;
}

export type LessonListResult =
  | { kind: "no-learner" }
  | { kind: "no-source"; request: LessonRequest }
  | {
      kind: "ok";
      request: LessonRequest;
      lessons: LessonOutline[];
      /** Where this learner last stopped, when there is a record of it. */
      last?: LastStage;
    };

/**
 * The lessons, each stamped with how many of its words this learner knows.
 *
 * The count is the same one the lesson screens use — `WordState.strength >=
 * KNOWN_THRESHOLD`, which is "met at least once" — so a card and the lesson
 * behind it cannot disagree. With no word states it is left ABSENT, and the
 * card shows no progress line at all.
 */
export async function loadLessonList(): Promise<LessonListResult> {
  const context = await lessonLearner();
  if (!context) return { kind: "no-learner" };

  const source = lessonSource();
  if (!source) return { kind: "no-source", request: context.request };

  const outlines = await source.listLessons(context.request);
  const known = context.states
    ? new Set(
        context.states
          .filter((state) => state.strength >= KNOWN_THRESHOLD)
          .map((state) => state.lemma),
      )
    : undefined;

  const lessons = outlines.map((outline) =>
    known
      ? { ...outline, wordsKnown: outline.lemmas.filter((lemma) => known.has(lemma)).length }
      : outline,
  );

  const last = lastStage(context.learner.id);
  const stillThere = last && lessons.some((lesson) => lesson.slug === last.slug);

  return {
    kind: "ok",
    request: context.request,
    lessons,
    ...(stillThere && last ? { last } : {}),
  };
}

export type LessonResult =
  | { kind: "no-learner" }
  | { kind: "no-source"; request: LessonRequest }
  | { kind: "missing"; request: LessonRequest }
  | {
      kind: "ok";
      request: LessonRequest;
      lesson: Lesson;
      record?: LessonProgressRecord;
      /** From `learner_books`, and only when the caller asked for it. */
      booksOpened?: number;
    };

/**
 * One lesson, with each word's strength stamped on from `learner_words` and
 * with whatever per-mode progress the source can add.
 *
 * `withBooks` is off by default: only the lesson overview shows the number of
 * books opened, and the other three screens should not pay a query for it.
 */
export async function loadLesson(
  slug: string,
  { withBooks = false }: { withBooks?: boolean } = {},
): Promise<LessonResult> {
  const context = await lessonLearner();
  if (!context) return { kind: "no-learner" };

  const source = lessonSource();
  if (!source) return { kind: "no-source", request: context.request };

  const raw = await source.getLesson(slug, context.request);
  if (!raw) return { kind: "missing", request: context.request };

  // With no word states the lesson is rendered unstamped: every word reads as
  // "we have no record", which is what `LessonWord.strength` being absent
  // means, rather than as "not known".
  const lesson = context.states ? applyStrengths(raw, context.states) : raw;
  const record = source.progressFor
    ? await source.progressFor(slug, context.request)
    : undefined;

  if (!withBooks) return { kind: "ok", request: context.request, lesson, record };

  const books = await listLearnerBooks(context.learner.id);
  return {
    kind: "ok",
    request: context.request,
    lesson,
    record,
    booksOpened: books.length,
  };
}
