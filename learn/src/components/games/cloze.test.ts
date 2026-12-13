import { describe, expect, it } from "vitest";

import { buildClozeItems } from "./cloze";
import { pickDistractors, wordPool } from "./distractors";
import type { ClozeSentence } from "./types";

/**
 * These tests pin the two promises the cloze builder makes to the learner:
 * the right answer is the word that was really removed, and a wrong answer is
 * a real word of the same language that cannot also be right. The rest —
 * which word is blanked, how many items come back — is behaviour we are free
 * to tune, and is tested only where tuning it wrongly would break one of the
 * two promises.
 */

function sentence(text: string, pageIndex: number, practice?: string[]): ClozeSentence {
  const item: ClozeSentence = {
    text,
    lang: "he",
    source: { bookSlug: "a-book", bookTitle: "ספר", pageIndex },
  };
  if (practice) item.practice = new Set(practice);
  return item;
}

const SENTENCES: ClozeSentence[] = [
  sentence("הילד רץ אל הגן הגדול", 0),
  sentence("הילדה קראה ספר ארוך בבית", 1),
  sentence("החתול שתה חלב קר במטבח", 2),
  sentence("הכלב ישן על השטיח הרך", 3),
];

describe("buildClozeItems", () => {
  it("removes a word that is really in the sentence, at the offset it gives", () => {
    const items = buildClozeItems(SENTENCES);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.sentence.slice(item.offset, item.offset + item.answer.length)).toBe(item.answer);
    }
  });

  it("offers exactly one correct answer, and it is the removed word", () => {
    for (const item of buildClozeItems(SENTENCES)) {
      const correct = item.choices.filter((choice) => choice.correct);
      expect(correct).toHaveLength(1);
      expect(correct[0].text).toBe(item.answer);
      expect(item.choices).toHaveLength(4);
    }
  });

  it("never offers a distractor that is a word of the same sentence", () => {
    for (const item of buildClozeItems(SENTENCES)) {
      const inSentence = item.sentence.split(/\s+/);
      for (const choice of item.choices) {
        if (choice.correct) continue;
        expect(inSentence).not.toContain(choice.text);
      }
    }
  });

  it("prefers a word the learner is practising, and only then claims the lemma", () => {
    const items = buildClozeItems([sentence("החתול שתה חלב קר במטבח", 2, ["חלב"]), ...SENTENCES]);
    expect(items[0].answer).toBe("חלב");
    expect(items[0].lemma).toBe("חלב");
  });

  it("leaves the lemma unset when the answer is not a word state", () => {
    for (const item of buildClozeItems(SENTENCES)) {
      expect(item.lemma).toBeUndefined();
    }
  });

  it("drops a sentence with too little context instead of blanking half of it", () => {
    expect(buildClozeItems([sentence("הילד רץ", 0)])).toHaveLength(0);
  });

  it("drops an item rather than invent a distractor when the pool is bare", () => {
    // One sentence: the only other words are its own, and those are excluded.
    expect(buildClozeItems([sentence("הילד רץ אל הגן", 0)])).toHaveLength(0);
  });

  it("asks a lemma at most once in a round", () => {
    const repeated = [
      sentence("החתול שתה חלב קר במטבח", 2, ["חלב"]),
      sentence("הילדה שתתה חלב קר בבוקר", 3, ["חלב"]),
      ...SENTENCES,
    ];
    const answers = buildClozeItems(repeated).map((item) => item.answer);
    expect(new Set(answers).size).toBe(answers.length);
  });
});

describe("pickDistractors", () => {
  const pool = wordPool(
    ["הילד רץ אל הגן הגדול", "הילדה קראה ספר ארוך בבית", "החתול שתה חלב קר במטבח"],
    "he",
  );

  it("returns undefined rather than too few", () => {
    expect(pickDistractors("ספר", "he", [], { count: 3, seed: "x" })).toBeUndefined();
  });

  it("refuses a candidate that is the answer with something glued on", () => {
    const glued = wordPool(["ילד הילד וילד שמש ירח כוכב"], "he");
    const picked = pickDistractors("ילד", "he", glued, { count: 1, seed: "x" }) ?? [];
    expect(picked).not.toContain("הילד");
    expect(picked).not.toContain("וילד");
  });

  it("is stable for one seed and only picks real pooled words", () => {
    const first = pickDistractors("ספר", "he", pool, { count: 3, seed: "seed-1" });
    const again = pickDistractors("ספר", "he", pool, { count: 3, seed: "seed-1" });
    expect(first).toEqual(again);
    for (const word of first ?? []) {
      expect(pool.some((entry) => entry.text === word)).toBe(true);
    }
  });
});
