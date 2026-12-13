import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isFunctionWord } from "./function-words";
import { THEMES } from "./themes";
import type { GroupsFile } from "./types";

/**
 * Checks the built artifacts rather than the builder: that what shipped in
 * ./data is internally consistent and obeys the rules ./build claims to apply.
 *
 * SKIPPED, not failed, when an artifact is missing — a fresh clone has not run
 * `npm run groups:build`, and a missing artifact is already a loud error at
 * runtime in ./load. The invariants here are the ones a hand-edit of a JSON
 * file could break.
 *
 * Reads the files directly instead of going through ./index, because ./index
 * imports "server-only", which refuses to load outside a server component.
 */
const DATA = join(process.cwd(), "src", "lib", "groups", "data");
const LANGUAGES = ["he", "ar", "en"] as const;

function load(language: string): GroupsFile | undefined {
  const path = join(DATA, `${language}.json`);
  if (!existsSync(path)) return undefined;
  return JSON.parse(readFileSync(path, "utf8")) as GroupsFile;
}

for (const language of LANGUAGES) {
  const file = load(language);

  describe.skipIf(!file)(`${language}.json`, () => {
    if (!file) return;

    it("says which language it is and what it was built from", () => {
      expect(file.language).toBe(language);
      expect(file.builtOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(file.corpus.books).toBeGreaterThan(100);
      expect(file.corpus.runningWords).toBeGreaterThan(30_000);
      expect(file.corpus.forms).toBeGreaterThan(1_000);
    });

    it("has every theme, in catalogue order, numbered from 1", () => {
      expect(file.groups.map((group) => group.id)).toEqual(THEMES.map((theme) => theme.id));
      expect(file.groups.map((group) => group.order)).toEqual(
        THEMES.map((_, index) => index + 1),
      );
    });

    it("teaches no function word", () => {
      for (const group of file.groups) {
        for (const word of group.words) {
          expect(isFunctionWord(language, word.word), `${group.id}: ${word.word}`).toBe(false);
        }
      }
    });

    it("teaches each word once across all groups", () => {
      const seen = new Map<string, string>();
      for (const group of file.groups) {
        for (const word of group.words) {
          expect(seen.get(word.word), `${word.word} is in ${group.id} and ${seen.get(word.word)}`)
            .toBeUndefined();
          seen.set(word.word, group.id);
        }
      }
    });

    it("orders every group's words by frequency", () => {
      for (const group of file.groups) {
        const counts = group.words.map((word) => word.count);
        expect(counts, group.id).toEqual([...counts].sort((a, b) => b - a));
      }
    });

    it("gives every word a count, a book spread and the books themselves", () => {
      for (const group of file.groups) {
        for (const word of group.words) {
          expect(word.count, word.word).toBeGreaterThan(0);
          expect(word.books.length, word.word).toBe(word.bookCount);
          expect(word.bookCount, word.word).toBeGreaterThan(0);
          expect(word.count, word.word).toBeGreaterThanOrEqual(word.bookCount);
          expect(word.forms[0], word.word).toBe(word.word);
          expect([...word.books], word.word).toEqual([...word.books].sort());
        }
      }
    });

    it("flags a differing lemma and only a differing one", () => {
      for (const group of file.groups) {
        for (const word of group.words) {
          expect(word.lemmaDiffers, word.word).toBe(
            word.lemma === word.word ? undefined : true,
          );
        }
      }
    });

    it("records the function-word list it was built against", () => {
      expect(file.functionWords.length).toBeGreaterThan(50);
      for (const word of file.functionWords) expect(isFunctionWord(language, word)).toBe(true);
    });

    it("marks every group but core as curated", () => {
      for (const group of file.groups) {
        expect(group.method, group.id).toBe(group.id === "core" ? "frequency" : "curated");
      }
    });

    it("teaches enough words to be a course", () => {
      const total = file.groups.reduce((sum, group) => sum + group.words.length, 0);
      expect(total).toBeGreaterThan(500);
    });

    it.skipIf(language !== "he")("has no normalizer for anything but Hebrew", () => {
      const differing = file.groups
        .flatMap((group) => group.words)
        .filter((word) => word.lemmaDiffers);
      // Hebrew has one and it is lossy: this pins that the number is known
      // rather than that it is zero. See the note in ./seeds/he.
      expect(differing.length).toBeGreaterThan(0);
    });

    it.skipIf(language === "he")("leaves lemma equal to word where there is no normalizer", () => {
      for (const group of file.groups) {
        for (const word of group.words) expect(word.lemma).toBe(word.word);
      }
    });

    it.skipIf(language !== "ar")("scores alignment between 0 and 1, Arabic only", () => {
      for (const group of file.groups) {
        for (const word of group.words) {
          if (!word.alignedHe) continue;
          expect(word.alignedHe.dice).toBeGreaterThan(0);
          expect(word.alignedHe.dice).toBeLessThanOrEqual(1);
          expect(word.alignedHe.word).toMatch(/^[א-ת]+$/);
        }
      }
    });

    it.skipIf(language === "ar")("aligns nothing outside Arabic", () => {
      for (const group of file.groups) {
        for (const word of group.words) expect(word.alignedHe).toBeUndefined();
      }
    });
  });
}
