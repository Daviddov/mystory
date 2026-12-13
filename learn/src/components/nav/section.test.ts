import { describe, expect, it } from "vitest";

import { sectionFor } from "./section";

/**
 * The bar is rendered once per layout and has to say where the learner is from
 * the path alone. The case that matters most is /learn/language, which sits
 * under /learn and is NOT the shelf: a learner in the settings being told they
 * are on the bookshelf is the kind of small lie this product does not tell.
 */
describe("sectionFor", () => {
  it("keeps a learner deep inside a lesson in the lessons", () => {
    expect(sectionFor("/learn/lesson")).toBe("lessons");
    expect(sectionFor("/learn/lesson/animals")).toBe("lessons");
    expect(sectionFor("/learn/lesson/animals/practice/animals-1")).toBe("lessons");
  });

  it("knows every game screen as the games", () => {
    expect(sectionFor("/learn/games")).toBe("games");
    expect(sectionFor("/learn/games/cloze")).toBe("games");
  });

  it("puts the chooser in settings, not on the shelf", () => {
    expect(sectionFor("/learn/learn/language")).toBe("settings");
  });

  it("keeps the rest of /learn, and the reading view, on the shelf", () => {
    expect(sectionFor("/learn/learn")).toBe("shelf");
    expect(sectionFor("/learn/learn/review")).toBe("shelf");
    expect(sectionFor("/learn/learn/preteach/a-tiny-seed")).toBe("shelf");
    expect(sectionFor("/learn/read/a-tiny-seed")).toBe("shelf");
  });

  it("marks nothing when the path is outside all four", () => {
    expect(sectionFor("/")).toBeUndefined();
    expect(sectionFor("/lessons")).toBeUndefined();
    expect(sectionFor("/gamesomething")).toBeUndefined();
  });
});
