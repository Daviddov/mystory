import "server-only";

/**
 * The facts the lesson path needs beyond the lesson and its record: has this
 * learner read the story, read a reading book, and how many reading books
 * there are. See `@learn/components/lesson/flow` for the path itself.
 */
import { stepsDone } from "@learn/lib/lessons/progress";
import { lessonFlow, type FlowFacts, type FlowStep } from "@learn/components/lesson/flow";
import type { Lesson, LessonProgressRecord } from "@learn/components/lesson/types";
import { lessonReading } from "./books";

export function flowFacts(learnerId: string, lesson: Lesson): FlowFacts {
  const done = new Set(stepsDone(learnerId, lesson.slug));
  return {
    storyRead: done.has("story"),
    readingRead: done.has("reading"),
    readingBooks: lessonReading(lesson).length,
  };
}

export function loadFlow(
  learnerId: string,
  lesson: Lesson,
  record?: LessonProgressRecord,
): FlowStep[] {
  return lessonFlow(lesson, record, flowFacts(learnerId, lesson));
}

/** The story's words as chips: pointed where the lesson has a pointed form. */
export function storyChips(lesson: Lesson): string[] {
  const wanted = new Set(lesson.story?.words ?? []);
  const out: string[] = [];
  for (const stage of lesson.stages) {
    for (const word of stage.words) {
      if (wanted.has(word.target)) out.push(word.targetMarked ?? word.target);
    }
  }
  return out;
}
