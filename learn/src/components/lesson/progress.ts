/**
 * The counters. Pure, and deliberately unable to count a day.
 *
 * WHAT EACH `done/total` MEANS. `total` is always a number of WORDS: a mode has
 * one item per word of the lesson, a stage has one per word of the stage. That
 * makes the five counters comparable at a glance, which is the whole reason the
 * learner sees five of them instead of one.
 *
 * WHERE `done` COMES FROM, and the honest part of it. Two of the five modes can
 * be answered from the contract: `learn` and `words` both ask "has this learner
 * met this word", and `WordState.strength >= KNOWN_THRESHOLD` is exactly that —
 * strength 2 is "pre-taught", which is a word met and not yet recalled. So
 * those two counters are derived from `LessonWord.strength` and are true even
 * on a learner's first visit from another device.
 *
 * `practice`, `test` and `speak` cannot be. A passed test and a word learned
 * from a book are the same row in `learner_words`, so word strength cannot tell
 * them apart, and there is no table that can. Those three come from
 * `LessonProgressRecord`, which the shell receives and does not own. With no
 * record they read 0 of n, which is the truth: we do not know that the learner
 * did them.
 *
 * NOT COUNTED, ON PURPOSE: days, logins, sessions, answers per minute, points.
 * See `LearningTally` and docs/ARCHITECTURE.md.
 */
import { KNOWN_THRESHOLD } from "@learn/lib/types";
import type { WordState } from "@learn/lib/types";
import { LESSON_MODES } from "./types";
import type {
  LearningTally,
  Lesson,
  LessonModeId,
  LessonModeProgress,
  LessonProgressRecord,
  LessonStage,
  LessonWord,
  ModeProgress,
  ResumePoint,
} from "./types";

/** The modes whose `done` can be derived from word strength alone. */
const DERIVED_MODES: readonly LessonModeId[] = ["learn", "words"];

export function isKnown(word: LessonWord): boolean {
  return (word.strength ?? 0) >= KNOWN_THRESHOLD;
}

export function knownCount(words: readonly LessonWord[]): number {
  return words.reduce((total, word) => total + (isKnown(word) ? 1 : 0), 0);
}

function recorded(record: LessonProgressRecord | undefined, mode: LessonModeId, stageId: string): number {
  return record?.stages[mode]?.[stageId] ?? 0;
}

function clamp(done: number, total: number): ModeProgress {
  const safe = Number.isFinite(done) ? Math.max(0, Math.trunc(done)) : 0;
  return { done: Math.min(safe, total), total };
}

/** One stage's `done/total` in one mode. */
export function stageProgress(
  stage: LessonStage,
  mode: LessonModeId,
  record?: LessonProgressRecord,
): ModeProgress {
  const total = stage.words.length;
  if (DERIVED_MODES.includes(mode)) {
    // A stage's words may also be recorded as walked through without being
    // known yet, so take whichever is further along: both are things the
    // learner actually did.
    return clamp(Math.max(knownCount(stage.words), recorded(record, mode, stage.id)), total);
  }
  return clamp(recorded(record, mode, stage.id), total);
}

/** One mode's `done/total` across the whole lesson. */
export function modeProgress(
  lesson: Lesson,
  mode: LessonModeId,
  record?: LessonProgressRecord,
): ModeProgress {
  let done = 0;
  let total = 0;
  for (const stage of lesson.stages) {
    const progress = stageProgress(stage, mode, record);
    done += progress.done;
    total += progress.total;
  }
  return { done, total };
}

/** All five counters, in the order the modes are shown. */
export function lessonModeProgress(
  lesson: Lesson,
  record?: LessonProgressRecord,
): LessonModeProgress {
  const out = {} as Record<LessonModeId, ModeProgress>;
  for (const mode of LESSON_MODES) out[mode] = modeProgress(lesson, mode, record);
  return out;
}

export function isComplete(progress: ModeProgress): boolean {
  return progress.total > 0 && progress.done >= progress.total;
}

/**
 * The modes of this lesson that are not finished, in the order they are shown.
 *
 * THE ONE NOTION OF FINISHED, reused. "Finished" here is exactly
 * `isComplete(modeProgress(...))` — the same counter the mode grid prints and
 * the same one the resume point walks — so the end of a stage cannot disagree
 * with the tile the learner just came from. Nothing in this folder keeps a
 * second record of what is done.
 *
 * An empty result means every one of the five is complete, which is the only
 * thing this folder is willing to call a finished lesson.
 */
export function unfinishedModes(
  lesson: Lesson,
  record?: LessonProgressRecord,
): LessonModeId[] {
  return LESSON_MODES.filter((mode) => !isComplete(modeProgress(lesson, mode, record)));
}

/**
 * The lemmas of this lesson the learner already knows, in teaching order.
 *
 * `isKnown` is `strength >= KNOWN_THRESHOLD`, as everywhere else here, so these
 * are the words a game may practise: a board built from them is review and
 * never an introduction to vocabulary nobody taught. A word with no state is
 * left out, because "no record" is not "known".
 */
export function knownLemmasIn(lesson: Lesson): string[] {
  const out: string[] = [];
  for (const stage of lesson.stages) {
    for (const word of stage.words) if (isKnown(word)) out.push(word.lemma);
  }
  return [...new Set(out)];
}

/**
 * Where "המשך" goes.
 *
 * A stored resume point wins, as long as it still points at something that
 * exists — a lesson that lost a stage must not send the learner to a 404. With
 * nothing stored, the first unfinished stage of the first unfinished mode, in
 * mode order: a learner who has not met the words should not be dropped into
 * the test. A finished lesson resumes at its last mode, which is where "you
 * have finished this part" is waiting.
 */
export function resumePoint(lesson: Lesson, record?: LessonProgressRecord): ResumePoint {
  const stored = record?.resume;
  if (stored) {
    const stageExists = !stored.stageId || lesson.stages.some((s) => s.id === stored.stageId);
    if (stageExists) return stored;
  }

  for (const mode of LESSON_MODES) {
    for (const stage of lesson.stages) {
      if (!isComplete(stageProgress(stage, mode, record))) {
        return { mode, stageId: stage.id };
      }
    }
  }

  const last = LESSON_MODES[LESSON_MODES.length - 1];
  const lastStage = lesson.stages[lesson.stages.length - 1];
  return lastStage ? { mode: last, stageId: lastStage.id } : { mode: last };
}

/**
 * The visible progress element.
 *
 * Three counts, all of them learning: words that crossed from unknown to known,
 * stages where every word did, and books the learner has opened. `booksOpened`
 * is passed in from `learner_books` and is left absent rather than zeroed when
 * the caller did not load it.
 */
export function learningTally(
  lesson: Lesson,
  record?: LessonProgressRecord,
  booksOpened?: number,
): LearningTally {
  const words = lesson.stages.flatMap((stage) => stage.words);
  let stagesDone = 0;
  for (const stage of lesson.stages) {
    if (stage.words.length > 0 && knownCount(stage.words) >= stage.words.length) stagesDone += 1;
  }
  const tally: LearningTally = {
    wordsKnown: knownCount(words),
    wordsTotal: words.length,
    stagesDone,
    stagesTotal: lesson.stages.length,
  };
  return booksOpened === undefined ? tally : { ...tally, booksOpened };
}

/**
 * Whether a mode SHOWS marks on the word it is asking about.
 *
 * The teaching modes always do when the word has them — pronouncing the word is
 * the point of the card, which is the same reasoning the pre-teach card gives.
 * The testing modes follow the learner's level instead: recognising the plain
 * spelling is what running text will demand, and a learner past needing marks
 * is measurably slowed down by them (architecture rule 3).
 */
export function marksShownIn(mode: LessonModeId, lesson: Lesson): boolean {
  if (mode === "practice" || mode === "test") return lesson.nikudLevel !== "none";
  return true;
}

/**
 * The same lesson with each word's `strength` filled in from the learner's word
 * states.
 *
 * Kept here, and kept out of the content source, so the word-group module never
 * has to know about `learner_words`: it produces words, the shell stamps what
 * this learner knows onto them. A lemma with no state keeps `strength`
 * undefined, which reads as "no record" rather than as zero.
 */
export function applyStrengths(lesson: Lesson, states: readonly WordState[]): Lesson {
  if (states.length === 0) return lesson;
  const byLemma = new Map<string, number>(states.map((state) => [state.lemma, state.strength]));
  return {
    ...lesson,
    stages: lesson.stages.map((stage) => ({
      ...stage,
      words: stage.words.map((word) => {
        const strength = byLemma.get(word.lemma);
        return strength === undefined ? word : { ...word, strength };
      }),
    })),
  };
}
