import { describe, expect, it } from "vitest";
import type { LessonWord } from "@learn/components/lesson/types";
import { buildHearItems, pictureWords } from "./hear";

function word(id: string, src?: string): LessonWord {
  return {
    id,
    lemma: id,
    target: id,
    ...(src ? { picture: { src, bookId: "b" } } : {}),
  };
}

describe("hearing game rounds", () => {
  it("asks only words with a picture of their own", () => {
    const words = [word("a", "1"), word("b"), word("c", "1"), word("d", "2")];
    expect(pictureWords(words).map((w) => w.id)).toEqual(["a", "d"]);
  });

  it("gives four different pictures, exactly one right", () => {
    const words = ["a", "b", "c", "d", "e"].map((id, n) => word(id, `p${n}`));
    const items = buildHearItems(words, "seed");
    expect(items).toHaveLength(5);
    for (const item of items) {
      expect(item.options).toHaveLength(4);
      expect(new Set(item.options.map((o) => o.image)).size).toBe(4);
      expect(item.options.filter((o) => o.correct).map((o) => o.id)).toEqual([item.id]);
    }
  });

  it("draws wrong pictures from the pool when the targets are too few", () => {
    const targets = [word("a", "p1"), word("b", "p2")];
    const pool = [word("c", "p3"), word("d", "p4"), word("e", "p5")];
    expect(buildHearItems(targets, "s")).toHaveLength(0);
    expect(buildHearItems(targets, "s", { pool })).toHaveLength(2);
  });
});
