import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { LESSON_LABELS, labelsFor } from "./labels";

/**
 * THE STRINGS THAT CONNECT A LESSON TO THE REST OF THE APP, in all three
 * languages the registry lists.
 *
 * Scope on purpose: this file asserts the keys added for the books section,
 * the end of a mode and the way into the games, not the whole table. The
 * compiler already refuses a table that is missing a key — `LESSON_LABELS` is
 * typed by `LessonLabels` and keyed by `LanguageCode`, so a fourth language or
 * a new key stops the build. What the compiler cannot catch is the thing that
 * actually went wrong elsewhere in this project: a key present in all three
 * tables and left as the Hebrew it was copied from, or a number spliced into a
 * sentence in one language and forgotten in another.
 *
 * So: every one of these says something, says something DIFFERENT in each
 * language, and every function that takes a number lets the number through.
 */

const CODES = Object.keys(LANGUAGES) as LanguageCode[];

const PLAIN = [
  "booksTitle",
  "booksLede",
  "booksEmpty",
  "booksUnservable",
  "booksUnknown",
  "openBook",
  "nextTitle",
  "lessonDone",
  "toGame",
] as const;

describe("the connective strings", () => {
  it("covers every language in the registry", () => {
    for (const code of CODES) expect(labelsFor(code)).toBeDefined();
    expect(Object.keys(LESSON_LABELS).sort()).toEqual([...CODES].sort());
  });

  it("says something, in every language", () => {
    for (const code of CODES) {
      const labels = labelsFor(code);
      for (const key of PLAIN) expect(labels[key].trim().length).toBeGreaterThan(0);
    }
  });

  it("says something different in each language — nothing was left untranslated", () => {
    for (const key of PLAIN) {
      const said = CODES.map((code) => labelsFor(code)[key]);
      expect(new Set(said).size).toBe(CODES.length);
    }
  });

  it("lets the count through, so a sentence cannot forget its number", () => {
    for (const code of CODES) {
      const labels = labelsFor(code);
      expect(labels.usesWords(1)).not.toBe(labels.usesWords(4));
      expect(labels.bookPage(3)).not.toBe(labels.bookPage(4));
      expect(labels.continueTo("x")).toContain("x");
      expect(labels.gameFromLesson("y")).toContain("y");
    }
  });
});
