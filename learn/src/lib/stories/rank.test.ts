/**
 * Tests for ./rank. Every comparison the header of that file ASSERTS is pinned
 * here, because the weights are a judgement and a judgement that nothing
 * checks is a weight somebody tunes by accident.
 *
 * Pure: no artifact, no corpus, no `server-only`.
 */
import { describe, expect, it } from "vitest";

import {
  DEFAULT_PAGE_LIMIT,
  MIN_MATCHES,
  RANKING,
  compareBy,
  isGlueOnly,
  pageKey,
  rankPages,
  scoreOf,
  weightBearingCount,
} from "./rank";
import type { StoryWordHit } from "./types";

function word(name: string, weightBearing = true): StoryWordHit {
  return { word: name, lemma: name, forms: [name], hits: 1, weightBearing };
}

const PLAIN = { illustrated: false, described: false };
const PICTURE = { illustrated: true, described: false };
const DESCRIBED = { illustrated: true, described: true };

describe("scoreOf", () => {
  it("pays RANKING.word for each distinct content word", () => {
    expect(scoreOf([word("a"), word("b")], PLAIN)).toBe(RANKING.word * 2);
  });

  it("pays nothing for a page that matched nothing", () => {
    expect(scoreOf([], PLAIN)).toBe(0);
  });

  it("does not pay again for the same word used twice", () => {
    const twice: StoryWordHit = { ...word("a"), hits: 2 };
    expect(scoreOf([twice], PLAIN)).toBe(RANKING.word);
  });

  it("pays less for a glue word than for a content word", () => {
    expect(RANKING.glueWord).toBeLessThan(RANKING.word);
    expect(scoreOf([word("and", false)], PLAIN)).toBe(RANKING.glueWord);
  });

  it("adds the illustration and then its description", () => {
    expect(scoreOf([word("a")], PICTURE)).toBe(RANKING.word + RANKING.illustration);
    expect(scoreOf([word("a")], DESCRIBED)).toBe(
      RANKING.word + RANKING.illustration + RANKING.description,
    );
  });
});

describe("the trade-offs the header commits to", () => {
  it("two lesson words beat one lesson word with a described illustration", () => {
    expect(scoreOf([word("a"), word("b")], PLAIN)).toBeGreaterThan(
      scoreOf([word("a")], DESCRIBED),
    );
  });

  it("an illustrated page beats an unillustrated one with the same words", () => {
    expect(scoreOf([word("a")], PICTURE)).toBeGreaterThan(scoreOf([word("a")], PLAIN));
  });

  it("a described illustration beats an undescribed one", () => {
    expect(scoreOf([word("a")], DESCRIBED)).toBeGreaterThan(scoreOf([word("a")], PICTURE));
  });

  it("an illustration is worth less than a lesson word", () => {
    expect(RANKING.illustration + RANKING.description).toBeLessThan(RANKING.word);
  });

  it("four glue words are worth no more than one content word", () => {
    const glue = [word("a", false), word("b", false), word("c", false), word("d", false)];
    expect(scoreOf(glue, PLAIN)).toBeLessThanOrEqual(scoreOf([word("x")], PLAIN));
  });
});

describe("weightBearingCount and isGlueOnly", () => {
  it("counts the content words", () => {
    expect(weightBearingCount([word("a"), word("b", false)])).toBe(1);
  });

  it("calls a page glue-only when no matched word is content", () => {
    expect(isGlueOnly([word("and", false), word("the", false)])).toBe(true);
  });

  it("does not call a page with one content word glue-only", () => {
    expect(isGlueOnly([word("and", false), word("dog")])).toBe(false);
  });

  it("does not call a page with no matches glue-only — it is not a match", () => {
    expect(isGlueOnly([])).toBe(false);
  });
});

describe("compareBy", () => {
  const keyOf = (item: { score: number; matchCount: number; key: string }): string => item.key;
  const compare = compareBy(keyOf);

  it("puts the higher score first", () => {
    const low = { score: 4, matchCount: 1, key: "a#1" };
    const high = { score: 8, matchCount: 2, key: "b#1" };
    expect([low, high].sort(compare)).toEqual([high, low]);
  });

  it("breaks a tie on how many words the learner is told about", () => {
    // Four glue words (score 4) against one content word (score 4): the page
    // that can honestly say "4 words" comes first.
    const many = { score: 4, matchCount: 4, key: "z#1" };
    const one = { score: 4, matchCount: 1, key: "a#1" };
    expect([one, many].sort(compare)).toEqual([many, one]);
  });

  it("breaks every remaining tie on the page key, so the sort is total", () => {
    const b = { score: 4, matchCount: 1, key: "b#1" };
    const a = { score: 4, matchCount: 1, key: "a#1" };
    expect([b, a].sort(compare)).toEqual([a, b]);
  });
});

describe("rankPages", () => {
  const pages = [
    { score: 4, matchCount: 1, key: "b#1" },
    { score: 12, matchCount: 3, key: "a#2" },
  ];

  it("returns a sorted copy and leaves the caller's array alone", () => {
    const before = [...pages];
    const ranked = rankPages(pages, (page) => page.key);
    expect(ranked.map((page) => page.key)).toEqual(["a#2", "b#1"]);
    expect(pages).toEqual(before);
  });

  it("is stable across runs: the same input gives the same order", () => {
    expect(rankPages(pages, (page) => page.key)).toEqual(rankPages(pages, (page) => page.key));
  });
});

describe("pageKey", () => {
  it("is a book id and a page index", () => {
    expect(pageKey("storyweaver-10512", 3)).toBe("storyweaver-10512#3");
  });
});

describe("the policy constants", () => {
  it("offers a page that uses one content word, which is the argued floor", () => {
    expect(MIN_MATCHES).toBe(1);
  });

  it("caps a default list at something a screen can show", () => {
    expect(DEFAULT_PAGE_LIMIT).toBeGreaterThan(0);
    expect(DEFAULT_PAGE_LIMIT).toBeLessThan(100);
  });
});
