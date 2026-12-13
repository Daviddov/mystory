/**
 * Tests for ./index: the API as a caller meets it.
 *
 * Not a pure module — ./index imports `server-only` and reads an artifact off
 * disk — but vitest.config.mts stubs `server-only` for exactly this reason,
 * and the behaviour worth pinning here is behaviour no pure test can see: that
 * a stage narrows the lesson's hits and is re-ranked on what survives, that
 * the cap and the filters do what they say, and that a thin lesson comes back
 * empty instead of padded.
 *
 * SKIPPED when the artifact is missing, like ./data.test.ts: building it needs
 * a corpus this repository does not contain.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { STAGE_SIZE } from "@learn/lib/groups/themes";

import {
  DEFAULT_PAGE_LIMIT,
  lessonHasPages,
  lessonPages,
  listLessonStories,
  stageCount,
  stagePages,
  stageWords,
  storiesCorpus,
} from "./index";

/** Arabic is the language the module was developed against; Hebrew mirrors it. */
const LANGUAGE = "ar";
const present = existsSync(join(process.cwd(), "src", "lib", "stories", "data", `${LANGUAGE}.json`));

describe.skipIf(!present)("lessonPages", () => {
  it("caps at DEFAULT_PAGE_LIMIT without being asked", () => {
    const pages = lessonPages(LANGUAGE, "pronouns");
    expect(pages.length).toBeLessThanOrEqual(DEFAULT_PAGE_LIMIT);
  });

  it("hands back the evidence and no verdict", () => {
    const page = lessonPages(LANGUAGE, "pronouns")[0];
    expect(page).toBeDefined();
    if (!page) return;
    expect(page.bookId.length).toBeGreaterThan(0);
    expect(page.bookSlug.length).toBeGreaterThan(0);
    expect(page.text.length).toBeGreaterThan(0);
    expect(page.matchCount).toBe(page.words.length);
    expect(page.matchCount).toBeGreaterThan(0);
    expect(page.illustrated).toBe(page.image !== undefined);
    // The shape has no readability in it. If one is ever added, this fails.
    expect(page).not.toHaveProperty("readable");
    expect(page).not.toHaveProperty("level");
    expect(page).not.toHaveProperty("coverage");
  });

  it("returns pages best first", () => {
    const pages = lessonPages(LANGUAGE, "pronouns", { limit: 0 });
    for (let i = 1; i < pages.length; i += 1) {
      expect((pages[i - 1] as { score: number }).score).toBeGreaterThanOrEqual(
        (pages[i] as { score: number }).score,
      );
    }
  });

  it("limit 0 means every match the artifact holds", () => {
    const all = lessonPages(LANGUAGE, "pronouns", { limit: 0 });
    expect(all.length).toBeGreaterThan(DEFAULT_PAGE_LIMIT);
  });

  it("honours minMatches and never drops below one", () => {
    const dense = lessonPages(LANGUAGE, "pronouns", { limit: 0, minMatches: 3 });
    for (const page of dense) expect(page.weightBearingCount).toBeGreaterThanOrEqual(3);
    const floor = lessonPages(LANGUAGE, "pronouns", { limit: 0, minMatches: 0 });
    for (const page of floor) expect(page.weightBearingCount).toBeGreaterThanOrEqual(1);
  });

  it("filters to published books, which is what /media will serve", () => {
    for (const page of lessonPages(LANGUAGE, "pronouns", { limit: 0, publishedOnly: true })) {
      expect(page.published).toBe(true);
      expect(page.status).toBe("published");
    }
  });

  it("filters to illustrated pages", () => {
    for (const page of lessonPages(LANGUAGE, "pronouns", { limit: 0, illustratedOnly: true })) {
      expect(page.image).toBeDefined();
    }
  });

  it("returns empty for a theme that is not a lesson of this language", () => {
    // A theme id the artifact has no lesson for must read as "nothing", never
    // as a throw: a menu asks about every theme.
    expect(lessonPages(LANGUAGE, "core", { minMatches: 10_000 })).toEqual([]);
  });
});

describe.skipIf(!present)("stagePages", () => {
  it("narrows a lesson's hits to the words that stage teaches", () => {
    const words = new Set(stageWords(LANGUAGE, "pronouns", 0));
    expect(words.size).toBeGreaterThan(0);
    expect(words.size).toBeLessThanOrEqual(STAGE_SIZE);
    const pages = stagePages(LANGUAGE, "pronouns", 0, { limit: 0 });
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      for (const hit of page.words) expect(words.has(hit.word)).toBe(true);
    }
  });

  it("re-scores on what survives rather than keeping the lesson's score", () => {
    const lesson = lessonPages(LANGUAGE, "pronouns", { limit: 0 });
    const byKey = new Map(lesson.map((page) => [`${page.bookId}#${page.pageIndex}`, page]));
    const stage = stagePages(LANGUAGE, "pronouns", 0, { limit: 0 });
    let narrowed = 0;
    for (const page of stage) {
      const whole = byKey.get(`${page.bookId}#${page.pageIndex}`);
      expect(whole).toBeDefined();
      if (!whole) continue;
      expect(page.score).toBeLessThanOrEqual(whole.score);
      if (page.score < whole.score) narrowed += 1;
    }
    // A stage is eight of the lesson's words, so at least one page must have
    // lost something; if none did, the narrowing is not happening.
    expect(narrowed).toBeGreaterThan(0);
  });

  it("offers no more stages than the word list has", () => {
    const count = stageCount(LANGUAGE, "pronouns");
    expect(count).toBeGreaterThan(0);
    expect(stagePages(LANGUAGE, "pronouns", count)).toEqual([]);
    expect(stageWords(LANGUAGE, "pronouns", count)).toEqual([]);
  });
});

describe.skipIf(!present)("the menu view", () => {
  it("lists every lesson of the artifact in teaching order, thin ones included", () => {
    const lessons = listLessonStories(LANGUAGE);
    expect(lessons.length).toBeGreaterThan(0);
    const orders = lessons.map((lesson) => lesson.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    for (const lesson of lessons) {
      expect(lesson.wordCount).toBeGreaterThan(0);
      expect(lesson.servableCount).toBeLessThanOrEqual(lesson.pageCount);
      expect(lessonHasPages(LANGUAGE, lesson.theme)).toBe(lesson.pageCount > 0);
    }
  });

  it("reports the corpus it was built from, so a subset cannot pass for the library", () => {
    const corpus = storiesCorpus(LANGUAGE);
    expect(corpus.books).toBeGreaterThan(0);
    expect(corpus.pages).toBeGreaterThan(0);
    expect(corpus.booksPublished).toBeLessThanOrEqual(corpus.books);
  });
});
