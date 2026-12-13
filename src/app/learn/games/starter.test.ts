import { describe, expect, it } from "vitest";
import { buildClozeItems } from "@learn/components/games/cloze";
import type { LessonOutline } from "@learn/components/lesson/types";
import {
  STARTER_SENTENCES_PER_PAGE,
  starterCloze,
  starterClozeSentences,
  starterOrder,
} from "./starter";

function outline(number: number, lemmas: string[]): LessonOutline {
  return {
    slug: `l${number}`,
    number,
    title: `Lesson ${number}`,
    stageCount: 1,
    wordCount: lemmas.length,
    lemmas,
  };
}

describe("starterOrder", () => {
  const outlines = [outline(3, ["c"]), outline(1, ["a"]), outline(2, ["b"]), outline(4, ["d"])];

  it("starts a new learner at the first lesson", () => {
    expect(starterOrder(outlines, new Set()).map((o) => o.number)).toEqual([1, 2, 3]);
  });

  it("starts at the latest lesson the learner has a word in", () => {
    expect(starterOrder(outlines, new Set(["a", "c"])).map((o) => o.number)).toEqual([3, 4]);
  });

  it("is empty without lessons", () => {
    expect(starterOrder([], new Set())).toEqual([]);
  });
});

describe("starterClozeSentences", () => {
  const page = (text: string, pageIndex = 0) => ({
    bookSlug: "book",
    bookTitle: "Book",
    pageIndex,
    text,
  });

  it("keeps sentences long enough to carry a blank, in the language asked for", () => {
    const out = starterClozeSentences(
      [page("قط. ذهب الولد الصغير إلى البيت الكبير.")],
      "ar",
      new Set(["البيت"]),
    );
    expect(out.map((s) => s.text)).toEqual(["ذهب الولد الصغير إلى البيت الكبير."]);
    expect(out[0].lang).toBe("ar");
    expect(out[0].source).toEqual({ bookSlug: "book", bookTitle: "Book", pageIndex: 0 });
  });

  it("caps sentences per page and drops repeats across pages", () => {
    const text = "one two three four five. six seven eight nine ten. a bb cc dd ee ff.";
    const out = starterClozeSentences([page(text, 0), page(text, 1)], "en", new Set());
    // Two from the first page; the second page repeats them and adds only the third.
    expect(out.filter((s) => s.source.pageIndex === 0)).toHaveLength(STARTER_SENTENCES_PER_PAGE);
    expect(out.filter((s) => s.source.pageIndex === 1).map((s) => s.text)).toEqual([
      "a bb cc dd ee ff.",
    ]);
  });

  it("blanks a lesson word when the sentence has one", () => {
    const sentences = starterClozeSentences(
      [
        page("The little dog ran to the house.", 0),
        page("A big cat sat on the warm mat.", 1),
        page("My brother found a yellow ball today.", 2),
      ],
      "en",
      new Set(["dog"]),
    );
    const items = buildClozeItems(sentences);
    const dog = items.find((item) => item.sentence.includes("dog"));
    expect(dog?.answer).toBe("dog");
    expect(dog?.lemma).toBe("dog");
  });
});

describe("starterCloze", () => {
  it("skips a lesson that is not a theme of the course", () => {
    expect(
      starterCloze([{ slug: "not-a-theme", number: 1, title: "x", words: ["a"] }], "ar", []),
    ).toBeUndefined();
  });

  it("builds a playable round from the Arabic first lesson's stories", () => {
    const starter = starterCloze(
      [{ slug: "pronouns", number: 1, title: "Pronouns", words: ["هذا", "هو"] }],
      "ar",
      [],
    );
    // The story index ships with the repo, so this is the corpus itself.
    expect(starter?.lesson.slug).toBe("pronouns");
    if (!starter) return;
    expect(starter.sentences.every((s) => s.lang === "ar")).toBe(true);
    expect(buildClozeItems(starter.sentences).length).toBeGreaterThan(0);
  });
});
