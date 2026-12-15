import "server-only";

/**
 * THE FACTS BEHIND "what next", loaded once at the end of a mode.
 *
 * `nextSteps` in src/components/lesson/next.ts decides; this gathers what it
 * decides from, and every one of the four is a fact rather than a guess:
 *
 *  - WHICH MODES ARE UNFINISHED: the lesson's own counters
 *    (`unfinishedModes`), so the end of a stage cannot disagree with the mode
 *    grid the learner just came from. No second record of "done".
 *  - THE NEXT LESSON: the content source's own listing, in its own teaching
 *    order. The next lesson is the next one by NUMBER and not the next one
 *    with unlearned words: the course's order is a person's judgement about
 *    teaching (src/lib/groups/themes.ts) and re-sorting it here would quietly
 *    replace it.
 *  - A BOOK: ./books, which is the same query and the same ranking the books
 *    section on the lesson screen uses, so the page offered here is the page
 *    offered there.
 *  - A GAME: only when a board can really be built from the words this learner
 *    KNOWS, judged by the games section's own builder and floor
 *    (src/app/games/entry.ts) without touching the library.
 *
 * COST. Three in-memory lookups and no database query: `listLessons` reads the
 * word-group artifacts the lesson itself was built from, `lessonBooks` reads
 * the story index, and the board is a map lookup per word. The page calls this
 * ONLY on the last stage of a mode — anywhere else the next step is simply the
 * next stage and none of this is needed.
 */
import { lessonGameHref, lessonWordBoard } from "@/app/learn/games/entry";
import { knownLemmasIn, unfinishedModes } from "@learn/components/lesson/progress";
import type { NextFacts, NextLesson } from "@learn/components/lesson/next";
import type { Lesson, LessonProgressRecord } from "@learn/components/lesson/types";
import { lessonSource } from "./content";
import type { LessonRequest } from "./content";
import { lessonBooks } from "./books";
import { FLOW_MODES, flowIsDone, stepAfter } from "@learn/components/lesson/flow";
import type { LessonModeId } from "@learn/components/lesson/types";
import { loadFlow } from "./flow";

/** The lesson after this one in teaching order, when the course has one. */
async function nextLessonAfter(
  lesson: Lesson,
  request: LessonRequest,
): Promise<NextLesson | undefined> {
  const source = lessonSource();
  if (!source) return undefined;
  const outlines = await source.listLessons(request);
  const after = outlines
    .filter((outline) => outline.number > lesson.number)
    .sort((a, b) => a.number - b.number)[0];
  return after ? { slug: after.slug, number: after.number, title: after.title } : undefined;
}

export async function loadNextFacts(
  lesson: Lesson,
  request: LessonRequest,
  record?: LessonProgressRecord,
  mode?: LessonModeId,
): Promise<NextFacts> {
  // The lesson is a path (see @learn/components/lesson/flow): its next step
  // decides what comes after this mode, and the lesson is done when the path
  // is, whatever the two extra modes say.
  const flow = loadFlow(request.learnerId, lesson, record);
  const current = mode ? FLOW_MODES[mode] : undefined;
  const flowNext = current
    ? stepAfter(flow, current)
    : flow.find((step) => step.state !== "done");
  const lessonDone = flowIsDone(flow);
  const unfinished = lessonDone
    ? []
    : unfinishedModes(lesson, record).filter((candidate) => candidate in FLOW_MODES);
  // Asked only when there is nothing left of this lesson: `listLessons` builds
  // every lesson of the language, and a learner with a mode still open is not
  // being sent to the next lesson whatever it turns out to be.
  const next = lessonDone ? await nextLessonAfter(lesson, request) : undefined;
  const book = lessonBooks(lesson, 1)[0];
  // The meanings are written in the language the learner reads the app in,
  // which is what the board shows on the answer side.
  const board = lessonWordBoard(
    knownLemmasIn(lesson),
    lesson.targetLanguage,
    lesson.uiLanguage,
  );

  return {
    unfinished,
    ...(next ? { nextLesson: next } : {}),
    ...(book ? { book } : {}),
    ...(board ? { gameHref: lessonGameHref(lesson.slug) } : {}),
    ...(flowNext ? { flowNext } : {}),
    lessonDone,
  };
}
