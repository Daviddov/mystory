/**
 * Which stages of which lesson this learner has finished, per mode.
 *
 * WHY THIS IS IN MEMORY AND NOT IN A TABLE. `src/components/lesson/types.ts`
 * explains the gap: `learner_words` holds a strength per lemma, which honestly
 * answers "does this learner know this word" — and that is all the `learn` and
 * `words` counters need. It cannot answer "did they finish the test", because a
 * passed test and a word learned from a book are the same row. There is no
 * table for the other three, and `supabase/migrations` does not add one.
 *
 * So this is a process-lifetime store and it says so loudly:
 *
 *   WHAT IS LOST ON RESTART. The `practice`, `test` and `speak` counters and
 *   the resume point. What SURVIVES is everything the learner actually learned
 *   — word strengths and due dates live in `learner_words` (or, with no
 *   database, in the local store beside this one), and the `learn` and `words`
 *   counters are derived from them. A restart loses the bookkeeping, never the
 *   vocabulary.
 *
 * It is deliberately not a cookie. The record is `mode -> stageId -> count`
 * over 19 lessons, which outgrows four kilobytes quickly, and a cookie that
 * silently truncates would make the counters wrong rather than absent.
 */
import "server-only";
import type {
  LessonModeId,
  LessonProgressRecord,
  ResumePoint,
  StageResult,
} from "@learn/components/lesson/types";

interface Entry {
  stages: Map<LessonModeId, Map<string, number>>;
  resume?: ResumePoint;
}

/**
 * Memoized on globalThis so a dev-server hot reload does not hand the learner
 * a fresh empty record mid-lesson — the same reason src/lib/data/supabase.ts
 * caches its client there.
 */
const globalRef = globalThis as typeof globalThis & {
  __mystoryLearnStageProgress?: Map<string, Entry>;
  __mystoryLearnLastLesson?: Map<string, LastStage>;
};

function store(): Map<string, Entry> {
  globalRef.__mystoryLearnStageProgress ??= new Map<string, Entry>();
  return globalRef.__mystoryLearnStageProgress;
}

/** The lesson this learner was last working in, and where inside it. */
export interface LastStage {
  slug: string;
  resume: ResumePoint;
}

function lastStore(): Map<string, LastStage> {
  globalRef.__mystoryLearnLastLesson ??= new Map<string, LastStage>();
  return globalRef.__mystoryLearnLastLesson;
}

/**
 * Where this learner was last working, across all lessons, or undefined when
 * they have not finished a stage yet.
 *
 * The lesson index needs this and could not get it: a record is stored per
 * (learner, lesson), so "continue where you left off" could only be offered
 * once the learner was already inside a lesson. It is the same in-memory
 * store and it is lost on a restart in the same way — which is why the index
 * falls back to the first unfinished lesson rather than to nothing.
 */
export function lastStage(learnerId: string): LastStage | undefined {
  return learnerId ? lastStore().get(learnerId) : undefined;
}

function keyOf(learnerId: string, slug: string): string {
  return `${learnerId}\u0000${slug}`;
}

/**
 * Records one finished stage. `done` is a COUNT of items finished inside the
 * stage, never a ratio: the total comes from the stage's own word count, so a
 * stage that later gains a word does not make an old count look complete.
 */
export function recordStage(learnerId: string, slug: string, result: StageResult): void {
  if (!learnerId || !slug) return;
  const key = keyOf(learnerId, slug);
  const held = store().get(key) ?? { stages: new Map<LessonModeId, Map<string, number>>() };
  const byStage = held.stages.get(result.mode) ?? new Map<string, number>();
  const done = result.met.length + result.recalled.length + result.missed.length;
  byStage.set(result.stageId, Math.max(byStage.get(result.stageId) ?? 0, done));
  held.stages.set(result.mode, byStage);
  held.resume = { mode: result.mode, stageId: result.stageId };
  store().set(key, held);
  lastStore().set(learnerId, { slug, resume: held.resume });
}

/** What the shell's progress functions take as their input. */
export function stageRecord(learnerId: string, slug: string): LessonProgressRecord | undefined {
  const held = store().get(keyOf(learnerId, slug));
  if (!held) return undefined;
  const stages: LessonProgressRecord["stages"] = {};
  for (const [mode, byStage] of held.stages) {
    stages[mode] = Object.fromEntries(byStage);
  }
  return held.resume ? { stages, resume: held.resume } : { stages };
}

// --------------------------------------------------------------------------
// The two steps of a lesson that are not modes: its story and its reading
// --------------------------------------------------------------------------

/**
 * A lesson is story → words → games → reading → quiz. Three of those are the
 * modes above; the story and the reading are books, opened from the lesson,
 * and are kept here, in the same process-lifetime store and for the same
 * reason (the stage record says what a restart loses). The book itself is
 * also marked started in `learner_books`, which does survive a restart.
 */
export type LessonStepId = "story" | "reading";

const stepRef = globalThis as typeof globalThis & {
  __mystoryLearnLessonSteps?: Map<string, Set<LessonStepId>>;
};

function stepStore(): Map<string, Set<LessonStepId>> {
  stepRef.__mystoryLearnLessonSteps ??= new Map<string, Set<LessonStepId>>();
  return stepRef.__mystoryLearnLessonSteps;
}

export function recordStep(learnerId: string, slug: string, step: LessonStepId): void {
  if (!learnerId || !slug) return;
  const key = keyOf(learnerId, slug);
  const held = stepStore().get(key) ?? new Set<LessonStepId>();
  held.add(step);
  stepStore().set(key, held);
}

export function stepsDone(learnerId: string, slug: string): LessonStepId[] {
  return [...(stepStore().get(keyOf(learnerId, slug)) ?? [])];
}
