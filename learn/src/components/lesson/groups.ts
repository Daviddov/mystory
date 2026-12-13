/**
 * Turning a bag of grouped words into stages, and reading stages back out as
 * groups. Pure: no React, no I/O, no imports from data or vocab.
 *
 * WHY A PLANNER AT ALL. The word-group module decides which group a word
 * belongs to — that is a judgement about meaning and it is not this folder's
 * business. How many stages a group of nineteen words becomes IS this folder's
 * business, because it is a property of the screen: a stage is what fits in one
 * sitting. So the module supplies `group -> words` and this supplies the
 * stages.
 *
 * THE SIZE RULE. Stages are 7-8 words (STAGE_MIN_WORDS..STAGE_MAX_WORDS). The
 * arithmetic that follows from that is the only thing worth reading here: for
 * `n` words the planner takes `ceil(n / STAGE_MAX_WORDS)` stages and spreads
 * the words evenly across them, rather than filling stages to 8 and leaving a
 * remainder. 9 words becomes 5+4, not 8+1, because a stage of one word is not a
 * stage. Below STAGE_MIN_WORDS a group is a single short stage and says so by
 * being short — padding it from another group would break the grouping, which
 * is the whole point of the grouping.
 */
import { STAGE_MAX_WORDS, WORD_GROUPS } from "./types";
import type { Lesson, LessonStage, LessonWord, WordGroupId } from "./types";

/** Words of one meaning group, as the word-group module hands them over. */
export interface WordGroupInput {
  group: WordGroupId;
  words: readonly LessonWord[];
  /** Overrides the group's own label for every stage it produces. Rare. */
  title?: string;
}

/** How many stages `count` words become, at 7-8 to a stage. */
export function stageCountFor(count: number): number {
  if (count <= 0) return 0;
  return Math.ceil(count / STAGE_MAX_WORDS);
}

/**
 * Even chunks of `words` across `stages` stages: the earlier stages get the
 * extra word, so sizes only ever fall by one along the way.
 */
function evenChunks<T>(words: readonly T[], stages: number): T[][] {
  const out: T[][] = [];
  const base = Math.floor(words.length / stages);
  const extra = words.length % stages;
  let cursor = 0;
  for (let i = 0; i < stages; i += 1) {
    const size = base + (i < extra ? 1 : 0);
    out.push(words.slice(cursor, cursor + size));
    cursor += size;
  }
  return out.filter((chunk) => chunk.length > 0);
}

/**
 * The stages of a lesson, in teaching order.
 *
 * Groups are emitted in `WORD_GROUPS` order — pronouns, then the joining words,
 * then question words, then family, then verbs, then anything left — and not in
 * the order the caller happened to pass them, so two callers produce the same
 * lesson. A group passed twice is merged; an empty group is dropped.
 *
 * Stage ids are `<group>-<n>`, stable as long as the group's word order is.
 */
export function planStages(groups: readonly WordGroupInput[]): LessonStage[] {
  const merged = new Map<WordGroupId, { words: LessonWord[]; title?: string }>();
  for (const input of groups) {
    const entry = merged.get(input.group) ?? { words: [], title: input.title };
    entry.words.push(...input.words);
    if (input.title && !entry.title) entry.title = input.title;
    merged.set(input.group, entry);
  }

  const stages: LessonStage[] = [];
  for (const group of WORD_GROUPS) {
    const entry = merged.get(group);
    if (!entry || entry.words.length === 0) continue;
    const chunks = evenChunks(entry.words, stageCountFor(entry.words.length));
    chunks.forEach((words, index) => {
      stages.push({
        id: `${group}-${index + 1}`,
        group,
        title: entry.title,
        words,
      });
    });
  }
  return stages;
}

/** One meaning group as the screens show it: its stages, in order. */
export interface StageGroup {
  group: WordGroupId;
  /** The group's own stages, in teaching order. */
  stages: LessonStage[];
}

/**
 * The lesson's stages regrouped by meaning, keeping the lesson's order.
 *
 * Used for the `1/3` counter: a stage's position is its position in its GROUP,
 * not in the lesson, because "stage 1 of 3" is a statement about one idea's
 * worth of words.
 */
export function stageGroups(stages: readonly LessonStage[]): StageGroup[] {
  const out: StageGroup[] = [];
  const byGroup = new Map<WordGroupId, StageGroup>();
  for (const stage of stages) {
    let entry = byGroup.get(stage.group);
    if (!entry) {
      entry = { group: stage.group, stages: [] };
      byGroup.set(stage.group, entry);
      out.push(entry);
    }
    entry.stages.push(stage);
  }
  return out;
}

/** Where a stage sits inside its group, 1-based, and how many there are. */
export interface StagePosition {
  index: number;
  total: number;
}

export function stagePositions(
  stages: readonly LessonStage[],
): ReadonlyMap<string, StagePosition> {
  const positions = new Map<string, StagePosition>();
  for (const { stages: own } of stageGroups(stages)) {
    own.forEach((stage, index) => {
      positions.set(stage.id, { index: index + 1, total: own.length });
    });
  }
  return positions;
}

export function findStage(lesson: Lesson, stageId: string): LessonStage | null {
  return lesson.stages.find((stage) => stage.id === stageId) ?? null;
}

/** Every word of the lesson, in teaching order. */
export function lessonWords(lesson: Lesson): LessonWord[] {
  return lesson.stages.flatMap((stage) => stage.words);
}
