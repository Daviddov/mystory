/**
 * Tests for ./match — the pure half of this module: a text, a language and a
 * word list in, word hits out.
 *
 * No artifact is read here and no corpus is needed, which is the point of
 * keeping `server-only` out of ./match: these run on a fresh clone.
 *
 * The fixtures are real corpus shapes rather than invented ones. This library's
 * Arabic arrives fully vocalized (StoryWeaver imports are pointed MSA) while
 * `GroupWord.forms` are bare, and that mismatch is the single most likely way
 * for this module to silently match nothing at all — so it is the first thing
 * pinned below.
 */
import { describe, expect, it } from "vitest";

import { formIndex, matchPage, restrictHits, stripMarks, textWords } from "./match";
import type { LessonWord } from "./match";

/** كلب "dog", as scripts/build-groups.ts stores it for Arabic. */
const DOG: LessonWord = { word: "كلب", lemma: "كلب", forms: ["كلب", "الكلب", "وكلب"] };
/** كبير "big". */
const BIG: LessonWord = { word: "كبير", lemma: "كبير", forms: ["كبير", "كبيرة"] };

describe("textWords", () => {
  it("drops the tashkīl the corpus writes, so a vocalized page matches a bare form", () => {
    const words = textWords("الْكَلْبُ كَبِيرٌ", "ar");
    expect(words.map((word) => word.key)).toEqual(["الكلب", "كبير"]);
  });

  it("keeps the spelling the page actually uses, for highlighting", () => {
    const words = textWords("الْكَلْبُ كَبِيرٌ", "ar");
    expect(words.map((word) => word.raw)).toEqual(["الْكَلْبُ", "كَبِيرٌ"]);
  });

  it("lowercases English, where the group words are lowercase and the text is not", () => {
    expect(textWords("The Dog barked", "en").map((word) => word.key)).toEqual([
      "the",
      "dog",
      "barked",
    ]);
  });

  it("leaves Hebrew alone, because lowercasing a caseless script is a no-op", () => {
    const words = textWords("הַכֶּלֶב גָּדוֹל", "he");
    expect(words.map((word) => word.key)).toEqual(["הכלב", "גדול"]);
  });

  it("drops punctuation, digits and other scripts without being told which", () => {
    expect(textWords("hello, 42 שלום!", "en").map((word) => word.key)).toEqual(["hello"]);
    expect(textWords("hello, 42 שלום!", "he").map((word) => word.key)).toEqual(["שלום"]);
  });

  it("does not carry lastIndex between calls on the shared registry pattern", () => {
    const once = textWords("dog dog", "en");
    const twice = textWords("dog dog", "en");
    expect(twice).toEqual(once);
    expect(once).toHaveLength(2);
  });

  it("is empty for empty text", () => {
    expect(textWords("", "ar")).toEqual([]);
  });
});

describe("stripMarks", () => {
  it("removes Arabic tashkīl and nothing else", () => {
    expect(stripMarks("الْكَلْبُ", "ar")).toBe("الكلب");
  });

  it("is identity for a language the registry gives no marks", () => {
    expect(stripMarks("dog", "en")).toBe("dog");
  });
});

describe("formIndex", () => {
  it("keys every form of every word", () => {
    const { byForm } = formIndex([DOG]);
    expect([...byForm.keys()].sort()).toEqual(["الكلب", "كلب", "وكلب"].sort());
  });

  it("gives a collided form to the word earlier in teaching order, and says so", () => {
    const first: LessonWord = { word: "يوم", lemma: "يوم", forms: ["يوم", "واليوم"] };
    const second: LessonWord = { word: "اليوم", lemma: "اليوم", forms: ["اليوم", "واليوم"] };
    const { byForm, collisions } = formIndex([first, second]);
    expect(byForm.get("واليوم")?.word).toBe("يوم");
    expect(collisions).toEqual([{ form: "واليوم", kept: "يوم", lost: "اليوم" }]);
  });

  it("reports nothing when a word repeats a form of its own", () => {
    const { collisions } = formIndex([{ word: "dog", lemma: "dog", forms: ["dog", "dog"] }]);
    expect(collisions).toEqual([]);
  });
});

describe("matchPage", () => {
  const index = formIndex([DOG, BIG]);

  it("finds a lesson word through the prefixed spelling the page uses", () => {
    const hits = matchPage("الْكَلْبُ كَبِيرٌ", "ar", index);
    expect(hits.map((hit) => hit.word)).toEqual(["كلب", "كبير"]);
    expect(hits[0]?.forms).toEqual(["الْكَلْبُ"]);
  });

  it("counts occurrences but reports one hit per distinct lesson word", () => {
    const hits = matchPage("كلب وكلب الكلب", "ar", index);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.hits).toBe(3);
    expect(hits[0]?.forms).toEqual(["الكلب", "كلب", "وكلب"]);
  });

  it("returns the hits in the order the page uses them", () => {
    const hits = matchPage("كبير كلب", "ar", index);
    expect(hits.map((hit) => hit.word)).toEqual(["كبير", "كلب"]);
  });

  it("matches nothing when the page uses none of the words", () => {
    expect(matchPage("بيت صغير", "ar", index)).toEqual([]);
  });

  it("does not match a word that merely contains a form", () => {
    // كلبي is not in DOG.forms, and this module does no stemming: a form is on
    // the page or it is not.
    expect(matchPage("كلبي", "ar", index)).toEqual([]);
  });

  it("marks a word the function-word list names as not weight-bearing", () => {
    const glue = formIndex([{ word: "and", lemma: "and", forms: ["and"] }]);
    const hits = matchPage("dogs and cats", "en", glue);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.weightBearing).toBe(false);
  });

  it("marks an ordinary word as weight-bearing", () => {
    const hits = matchPage("الْكَلْبُ", "ar", index);
    expect(hits[0]?.weightBearing).toBe(true);
  });

  it("asks the function-word list about the matched form as well as the word", () => {
    // ما is glue in Arabic; a lesson word whose form list reaches it should not
    // be counted as content on the strength of its bare spelling.
    const hits = matchPage("ما هذا", "ar", formIndex([{ word: "مَا", lemma: "ما", forms: ["ما"] }]));
    expect(hits[0]?.weightBearing).toBe(false);
  });
});

describe("restrictHits", () => {
  const hits = matchPage("الْكَلْبُ كَبِيرٌ", "ar", formIndex([DOG, BIG]));

  it("keeps only the words a stage teaches", () => {
    expect(restrictHits(hits, new Set(["كلب"])).map((hit) => hit.word)).toEqual(["كلب"]);
  });

  it("can leave nothing, which the caller treats as no match", () => {
    expect(restrictHits(hits, new Set(["بيت"]))).toEqual([]);
  });

  it("does not modify what it was given", () => {
    const before = [...hits];
    restrictHits(hits, new Set(["كلب"]));
    expect(hits).toEqual(before);
  });
});
