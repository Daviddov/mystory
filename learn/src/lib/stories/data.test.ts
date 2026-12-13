/**
 * Checks the built artifacts rather than the builder: that what shipped in
 * ./data is internally consistent and obeys the rules ./rank and
 * scripts/build-stories.ts claim to apply.
 *
 * SKIPPED, not failed, when an artifact is missing — a fresh clone has not run
 * the build, the build needs a corpus this repository does not contain, and a
 * missing artifact is already a loud error at runtime in ./load. The
 * invariants here are the ones a hand-edit of a JSON file, or a quiet change
 * to the ranking, could break.
 *
 * Reads the files directly instead of going through ./index, because ./index
 * imports "server-only". Same arrangement, and the same reason, as
 * src/lib/groups/data.test.ts.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { THEMES } from "@learn/lib/groups/themes";
import { isValidMediaPath } from "@learn/lib/media/path";

import { compareBy, isGlueOnly, pageKey, scoreOf, weightBearingCount } from "./rank";
import type { StoriesFile } from "./types";

const DATA = join(process.cwd(), "src", "lib", "stories", "data");
const LANGUAGES = ["he", "ar", "en"] as const;
const THEME_IDS = new Set(THEMES.map((theme) => theme.id));

function load(language: string): StoriesFile | undefined {
  const path = join(DATA, `${language}.json`);
  if (!existsSync(path)) return undefined;
  return JSON.parse(readFileSync(path, "utf8")) as StoriesFile;
}

for (const language of LANGUAGES) {
  const file = load(language);

  describe.skipIf(!file)(`${language}.json`, () => {
    if (!file) return;

    it("says which language it is and when it was built", () => {
      expect(file.language).toBe(language);
      expect(file.builtOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("counted its corpus consistently", () => {
      const c = file.corpus;
      expect(c.booksWithLanguage).toBeLessThanOrEqual(c.books);
      expect(c.booksPublished).toBeLessThanOrEqual(c.books);
      expect(c.pagesIllustrated).toBeLessThanOrEqual(c.pages);
      expect(c.pagesDescribed).toBeLessThanOrEqual(c.pagesIllustrated);
      expect(c.pagesPublished).toBeLessThanOrEqual(c.pages);
    });

    it("is one lesson per known theme, in teaching order", () => {
      for (const lesson of file.lessons) {
        expect(THEME_IDS.has(lesson.theme)).toBe(true);
        expect(lesson.order).toBe(
          THEMES.findIndex((theme) => theme.id === lesson.theme) + 1,
        );
        expect(lesson.words.length).toBeGreaterThan(0);
      }
      const orders = file.lessons.map((lesson) => lesson.order);
      expect(orders).toEqual([...orders].sort((a, b) => a - b));
      expect(new Set(orders).size).toBe(orders.length);
    });

    it("cites only pages and books it ships, and ships no page it does not cite", () => {
      const cited = new Set<string>();
      for (const lesson of file.lessons) {
        for (const match of lesson.pages) {
          expect(file.pages[match.page], `${lesson.theme} cites ${match.page}`).toBeDefined();
          cited.add(match.page);
        }
      }
      expect([...cited].sort()).toEqual(Object.keys(file.pages).sort());
      for (const [key, page] of Object.entries(file.pages)) {
        expect(key).toBe(pageKey(page.bookId, page.pageIndex));
        expect(file.books[page.bookId], `book of ${key}`).toBeDefined();
      }
    });

    it("derives `published` from the status it recorded", () => {
      for (const book of Object.values(file.books)) {
        expect(book.published).toBe(book.status === "published");
        expect(book.id.length).toBeGreaterThan(0);
        expect(book.slug.length).toBeGreaterThan(0);
      }
    });

    it("stores media paths, never URLs", () => {
      for (const page of Object.values(file.pages)) {
        if (page.image === undefined) continue;
        expect(isValidMediaPath(page.image), page.image).toBe(true);
      }
    });

    it("describes a picture only where there is a picture to describe", () => {
      for (const page of Object.values(file.pages)) {
        if (page.imageAlt !== undefined) expect(page.image).toBeDefined();
      }
    });

    it("carries a non-empty sentence on every page", () => {
      for (const page of Object.values(file.pages)) {
        expect(page.text.trim().length).toBeGreaterThan(0);
      }
    });

    it("hits only words the lesson teaches", () => {
      for (const lesson of file.lessons) {
        const taught = new Set(lesson.words);
        for (const match of lesson.pages) {
          for (const hit of match.words) {
            expect(taught.has(hit.word), `${lesson.theme}: ${hit.word}`).toBe(true);
            expect(hit.forms.length).toBeGreaterThan(0);
            expect(hit.hits).toBeGreaterThanOrEqual(hit.forms.length);
          }
          expect(new Set(match.words.map((hit) => hit.word)).size).toBe(match.words.length);
        }
      }
    });

    it("counts and scores every match the way ./rank does", () => {
      for (const lesson of file.lessons) {
        for (const match of lesson.pages) {
          const page = file.pages[match.page];
          expect(page).toBeDefined();
          if (!page) continue;
          expect(match.matchCount).toBe(match.words.length);
          expect(match.weightBearingCount).toBe(weightBearingCount(match.words));
          expect(match.score).toBe(
            scoreOf(match.words, {
              illustrated: Boolean(page.image),
              described: Boolean(page.imageAlt),
            }),
          );
        }
      }
    });

    it("offers no page whose only matched words are grammatical glue", () => {
      for (const lesson of file.lessons) {
        for (const match of lesson.pages) {
          expect(isGlueOnly(match.words), `${lesson.theme}: ${match.page}`).toBe(false);
          expect(match.weightBearingCount).toBeGreaterThan(0);
        }
      }
    });

    it("stores every lesson's pages in ranked order", () => {
      const compare = compareBy<{ score: number; matchCount: number; page: string }>(
        (match) => match.page,
      );
      for (const lesson of file.lessons) {
        const resorted = [...lesson.pages].sort(compare);
        expect(resorted.map((match) => match.page)).toEqual(
          lesson.pages.map((match) => match.page),
        );
      }
    });

    it("records the ranking it was built with", () => {
      expect(file.ranking.word).toBeGreaterThan(file.ranking.glueWord);
      expect(file.ranking.illustration + file.ranking.description).toBeLessThan(
        file.ranking.word,
      );
      expect(file.ranking.glueOnlyDropped).toBeGreaterThanOrEqual(0);
    });
  });
}
