import { describe, expect, it } from "vitest";
import { lessonFlow, nextFlowStep, stepAfter, flowIsDone } from "./flow";
import { nextSteps } from "./next";
import type { Lesson, LessonProgressRecord } from "./types";

const words = ["a", "b", "c"].map((target) => ({ id: target, lemma: target, target }));

function lesson(withStory = true): Lesson {
  return {
    slug: "animals",
    number: 11,
    title: "חיות",
    targetLanguage: "ar",
    uiLanguage: "he",
    nikudLevel: "full",
    stages: [{ id: "animals-1", group: "animals", words }],
    ...(withStory
      ? { story: { kind: "book" as const, title: "נח", bookSlug: "noach", words: ["a"] } }
      : {}),
  };
}

const none = { storyRead: false, readingRead: false, readingBooks: 3 };

describe("the lesson path", () => {
  it("is story, words, games, reading, quiz — and starts at the story", () => {
    const flow = lessonFlow(lesson(), undefined, none);
    expect(flow.map((s) => s.id)).toEqual(["story", "words", "games", "reading", "quiz"]);
    expect(nextFlowStep(flow)?.id).toBe("story");
    expect(flow.filter((s) => s.state === "next")).toHaveLength(1);
    expect(flow[0]?.href).toBe("/learn/lesson/animals/story");
    expect(flow[3]?.href).toBe("/learn/lesson/animals/books");
  });

  it("leaves out a story or a reading step that has nothing behind it", () => {
    const flow = lessonFlow(lesson(false), undefined, { ...none, readingBooks: 0 });
    expect(flow.map((s) => s.id)).toEqual(["words", "games", "quiz"]);
  });

  it("moves on to the words once the story is read", () => {
    const flow = lessonFlow(lesson(), undefined, { ...none, storyRead: true });
    expect(flow[0]?.state).toBe("done");
    expect(nextFlowStep(flow)?.id).toBe("words");
  });

  it("after the games comes the reading, even with the story skipped", () => {
    const flow = lessonFlow(lesson(), undefined, none);
    expect(stepAfter(flow, "games")?.id).toBe("reading");
    expect(stepAfter(flow, "quiz")?.id).toBe("story");
  });

  it("is done when every step is", () => {
    const strong = { ...lesson(), stages: [{ id: "animals-1", group: "animals" as const, words: words.map((w) => ({ ...w, strength: 5 })) }] };
    const record: LessonProgressRecord = {
      stages: { practice: { "animals-1": 3 }, test: { "animals-1": 3 } },
    };
    const flow = lessonFlow(strong, record, { storyRead: true, readingRead: true, readingBooks: 2 });
    expect(flow.map((s) => s.state)).toEqual(["done", "done", "done", "done", "done"]);
    expect(flowIsDone(flow)).toBe(true);
    expect(nextFlowStep(flow)).toBeUndefined();
  });
});


describe("the end of a mode", () => {
  it("leads to the next step of the path, not to another mode", () => {
    const flow = lessonFlow(lesson(), undefined, none);
    const after = stepAfter(flow, "games");
    const steps = nextSteps(lesson(), "practice", { unfinished: ["learn", "test"], flowNext: after });
    expect(steps[0]).toMatchObject({ kind: "step", href: "/learn/lesson/animals/books" });
  });
});
