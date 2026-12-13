import { describe, expect, it } from "vitest";
import { KNOWN_THRESHOLD } from "@learn/lib/types";
import type { StoryPage } from "@learn/lib/stories/types";
import { lessonIsDone, nextSteps } from "./next";
import type { NextFacts } from "./next";
import { knownLemmasIn, unfinishedModes } from "./progress";
import type { Lesson, LessonWord } from "./types";

/**
 * WHAT A LEARNER IS OFFERED WHEN THEY FINISH, which used to be nothing.
 *
 * The rules asserted here are the ones that are easy to break and impossible
 * to see broken:
 *
 *  - the current mode is never offered back to the learner, however short its
 *    counter: that is the loop this screen exists to break;
 *  - the next lesson is offered ONLY when every mode of this one is complete,
 *    so finishing one part never reads as "move on";
 *  - a book and a game are offered BESIDE the primary step, never instead of
 *    it, and only when the caller actually loaded one — nothing here invents a
 *    recommendation;
 *  - with no facts at all there is still a way out. A screen that ends with no
 *    control is the bug, not an acceptable edge case.
 */

function word(lemma: string, strength?: number): LessonWord {
  return {
    id: `ar:${lemma}`,
    lemma,
    target: lemma,
    meaning: lemma,
    ...(strength === undefined ? {} : { strength }),
  };
}

function lesson(over: Partial<Lesson> = {}): Lesson {
  return {
    slug: "animals",
    number: 11,
    title: "חיות",
    targetLanguage: "ar",
    uiLanguage: "he",
    nikudLevel: "full",
    stages: [
      { id: "animals-1", group: "animals", words: [word("qitt", KNOWN_THRESHOLD), word("kalb")] },
    ],
    ...over,
  };
}

function book(): StoryPage {
  return {
    bookId: "b",
    bookSlug: "b",
    bookTitle: "B",
    status: "published",
    published: true,
    pageIndex: 2,
    text: "نص",
    illustrated: true,
    words: [],
    matchCount: 2,
    weightBearingCount: 2,
    score: 8,
  };
}

const ALL_OPEN: NextFacts["unfinished"] = ["learn", "words", "practice", "test", "speak"];

describe("nextSteps", () => {
  it("offers another unfinished mode first, and never the one just finished", () => {
    const steps = nextSteps(lesson(), "learn", { unfinished: ALL_OPEN });
    expect(steps[0]).toEqual({
      kind: "mode",
      mode: "words",
      href: "/learn/lesson/animals/words",
    });
  });

  it("offers the next lesson only once every mode is complete", () => {
    const facts: NextFacts = {
      unfinished: [],
      nextLesson: { slug: "colours", number: 12, title: "צבעים" },
    };
    expect(nextSteps(lesson(), "speak", facts)[0]).toEqual({
      kind: "lesson",
      lesson: facts.nextLesson,
      href: "/learn/lesson/colours",
    });

    // The same next lesson, with one mode still open: not offered at all.
    const open = nextSteps(lesson(), "speak", { ...facts, unfinished: ["test"] });
    expect(open.some((step) => step.kind === "lesson")).toBe(false);
  });

  it("does not call a lesson finished when the open mode is the current one", () => {
    const facts: NextFacts = {
      unfinished: ["speak"],
      nextLesson: { slug: "colours", number: 12, title: "צבעים" },
      book: book(),
    };
    const steps = nextSteps(lesson(), "speak", facts);
    expect(lessonIsDone(facts)).toBe(false);
    expect(steps.map((step) => step.kind)).toEqual(["book"]);
  });

  it("offers the book and the game beside the primary step, in that order", () => {
    const steps = nextSteps(lesson(), "learn", {
      unfinished: ALL_OPEN,
      book: book(),
      gameHref: "/learn/games/words?lesson=animals",
    });
    expect(steps.map((step) => step.kind)).toEqual(["mode", "book", "game"]);
    // The "open the book" step opens the book at its first page.
    expect(steps[1]).toMatchObject({ href: "/learn/read/b" });
  });

  it("never ends empty: with nothing loaded it sends the learner to the lessons", () => {
    const steps = nextSteps(lesson(), "speak", { unfinished: [] });
    expect(steps).toEqual([{ kind: "lessons", href: "/learn/lesson" }]);
  });
});

describe("the one notion of finished", () => {
  it("reads the lesson's own counters, so a word met counts the learn mode done", () => {
    // Both words known: `learn` and `words` are derived from word strength and
    // are therefore complete; the three that need a record are not.
    const done = lesson({
      stages: [
        {
          id: "animals-1",
          group: "animals",
          words: [word("qitt", KNOWN_THRESHOLD), word("kalb", KNOWN_THRESHOLD)],
        },
      ],
    });
    expect(unfinishedModes(done)).toEqual(["practice", "test", "speak"]);
  });

  it("counts a lesson finished only when all five are", () => {
    const words = [word("qitt", KNOWN_THRESHOLD), word("kalb", KNOWN_THRESHOLD)];
    const full = lesson({ stages: [{ id: "animals-1", group: "animals", words }] });
    const record = {
      stages: {
        practice: { "animals-1": 2 },
        test: { "animals-1": 2 },
        speak: { "animals-1": 2 },
      },
    };
    expect(unfinishedModes(full, record)).toEqual([]);
    expect(lessonIsDone({ unfinished: unfinishedModes(full, record) })).toBe(true);
  });

  it("offers a game only the words the learner actually knows", () => {
    expect(knownLemmasIn(lesson())).toEqual(["qitt"]);
  });
});
