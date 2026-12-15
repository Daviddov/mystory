/**
 * THE LESSON PATH: story → words → games → reading → quiz.
 *
 * A lesson used to be five parallel modes and a list of books at the bottom.
 * Learning is easier when it is a path with one obvious next step, and when
 * the words are met in a story before they are drilled. So a lesson is now
 * five steps in a fixed order:
 *
 *   1. story    the lesson's opening story (a library book or a written one),
 *               whose words lead the lesson's word list;
 *   2. words    meeting each word with its picture, sound and meaning — the
 *               "learn" mode;
 *   3. games    recognising the words among others — the "practice" mode,
 *               plus the word games of /learn/games;
 *   4. reading  more library stories that use the same words;
 *   5. quiz     the same questions without help — the "test" mode.
 *
 * The "words" list and "speak" modes stay as extras beside the path: useful,
 * but not steps a learner has to pass through.
 *
 * Pure: it reads a lesson, its record and a few facts, and decides.
 */
import { isComplete, modeProgress } from "./progress";
import { modeHref, lessonHref } from "./routes";
import type { Lesson, LessonModeId, LessonProgressRecord, ModeProgress } from "./types";

export const FLOW_STEPS = ["story", "words", "games", "reading", "quiz"] as const;
export type FlowStepId = (typeof FLOW_STEPS)[number];

/** The modes that are steps of the path, and which step each one is. */
export const FLOW_MODES: Readonly<Partial<Record<LessonModeId, FlowStepId>>> = {
  learn: "words",
  practice: "games",
  test: "quiz",
};

/** The modes beside the path. */
export const EXTRA_MODES: readonly LessonModeId[] = ["words", "speak"];

export type FlowState = "done" | "next" | "todo";

export interface FlowStep {
  id: FlowStepId;
  state: FlowState;
  href: string;
  /** For the three steps that are modes: their own counter. */
  progress?: ModeProgress;
}

/** What the path needs that the lesson and its record do not carry. */
export interface FlowFacts {
  /** The learner opened the lesson's story from the lesson. */
  storyRead: boolean;
  /** The learner opened one of the reading step's books from the lesson. */
  readingRead: boolean;
  /** How many books the reading step has to offer. Zero skips the step. */
  readingBooks: number;
}

export function storyHref(slug: string): string {
  return `${lessonHref(slug)}/story`;
}

export function readingHref(slug: string): string {
  return `${lessonHref(slug)}/books`;
}

/** A library book opened from a lesson: the reader marks the lesson's words. */
export function lessonReadHref(
  bookSlug: string,
  lessonSlug: string,
  step: "story" | "reading",
): string {
  return `/learn/read/${encodeURIComponent(bookSlug)}?lesson=${encodeURIComponent(lessonSlug)}&step=${step}`;
}

function modeOf(step: FlowStepId): LessonModeId | undefined {
  for (const [mode, id] of Object.entries(FLOW_MODES)) {
    if (id === step) return mode as LessonModeId;
  }
  return undefined;
}

/**
 * The lesson's steps, in order, each with its state. Exactly one step is
 * "next" until every step is done. A lesson with no story has no story step,
 * and a lesson whose words no other book uses has no reading step: a path
 * never sends a learner to an empty screen.
 */
export function lessonFlow(
  lesson: Lesson,
  record: LessonProgressRecord | undefined,
  facts: FlowFacts,
): FlowStep[] {
  const steps: Omit<FlowStep, "state">[] = [];
  for (const id of FLOW_STEPS) {
    if (id === "story") {
      if (lesson.story) steps.push({ id, href: storyHref(lesson.slug) });
      continue;
    }
    if (id === "reading") {
      if (facts.readingBooks > 0) steps.push({ id, href: readingHref(lesson.slug) });
      continue;
    }
    const mode = modeOf(id);
    if (!mode) continue;
    steps.push({
      id,
      href: modeHref(lesson.slug, mode),
      progress: modeProgress(lesson, mode, record),
    });
  }

  let nextGiven = false;
  return steps.map((step) => {
    const done = stepIsDone(step, facts);
    if (done) return { ...step, state: "done" as const };
    if (nextGiven) return { ...step, state: "todo" as const };
    nextGiven = true;
    return { ...step, state: "next" as const };
  });
}

function stepIsDone(step: Omit<FlowStep, "state">, facts: FlowFacts): boolean {
  if (step.id === "story") return facts.storyRead;
  if (step.id === "reading") return facts.readingRead;
  return step.progress ? isComplete(step.progress) : false;
}

/** The step the learner should do now, or undefined when the path is done. */
export function nextFlowStep(flow: readonly FlowStep[]): FlowStep | undefined {
  return flow.find((step) => step.state === "next");
}

/**
 * Where to go after finishing `current`: the first unfinished step AFTER it,
 * else the first unfinished step anywhere, else nothing (the lesson is done).
 * Going forward first is what makes it a path: finishing the games leads to
 * the reading even if the story was skipped.
 */
export function stepAfter(flow: readonly FlowStep[], current: FlowStepId): FlowStep | undefined {
  const at = flow.findIndex((step) => step.id === current);
  const ahead = flow.slice(at + 1).find((step) => step.state !== "done");
  return ahead ?? flow.find((step) => step.state !== "done" && step.id !== current);
}

export function flowIsDone(flow: readonly FlowStep[]): boolean {
  return flow.every((step) => step.state === "done");
}
