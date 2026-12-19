import "server-only";

/**
 * A lesson's anchor story, read off the story-page index.
 *
 * ./anchor.ts holds the rules (what makes a good opening story); this file only
 * gathers the evidence for them out of `src/lib/stories` and remembers the
 * answer, because the lesson list asks for all nineteen lessons on every
 * render and the index does not change while the server runs.
 *
 * Order of preference, as the course asks for it:
 *   1. a hand pick (./picks) — a person chose this book for this lesson;
 *   2. the best-scoring existing library book;
 *   3. a written lesson story (./tales), only where no book fits.
 */
import type { ThemeId } from "@learn/lib/groups/types";
import type { LanguageCode } from "@learn/lib/lang";
import { isPublishedNow, livePublishedVersion } from "@learn/lib/stories/live";
import { storiesFile } from "@learn/lib/stories/load";
import type { StoriesFile } from "@learn/lib/stories/types";

import { bareForm, rankAnchors, type BookEvidence } from "./anchor";
import { pickFor } from "./picks";
import { taleFor, taleWords, type Tale } from "./tales";

export type LessonStory =
  | {
      kind: "book";
      book: BookEvidence;
      /** True when ./picks chose it rather than the score. */
      picked: boolean;
    }
  | { kind: "tale"; tale: Tale; words: string[] };

/** The lesson words the story uses, in the story's own terms. */
export function storyWords(story: LessonStory | undefined): string[] {
  if (!story) return [];
  return story.kind === "book" ? story.book.words : story.words;
}

interface PageStats {
  pages: number;
  illustrated: number;
  words: number;
  firstImage?: { index: number; image: string };
}

const statsCache = new Map<LanguageCode, Map<string, PageStats>>();

const TOKEN = /[\p{L}\p{M}'’]+/gu;

/** Per-book page counts and length, once per language. */
function bookStats(language: LanguageCode, file: StoriesFile): Map<string, PageStats> {
  const held = statsCache.get(language);
  if (held) return held;
  const out = new Map<string, PageStats>();
  for (const page of Object.values(file.pages)) {
    const stats = out.get(page.bookId) ?? { pages: 0, illustrated: 0, words: 0 };
    stats.pages += 1;
    stats.words += page.text.match(TOKEN)?.length ?? 0;
    if (page.image) {
      stats.illustrated += 1;
      if (!stats.firstImage || page.pageIndex < stats.firstImage.index) {
        stats.firstImage = { index: page.pageIndex, image: page.image };
      }
    }
    out.set(page.bookId, stats);
  }
  statsCache.set(language, out);
  return out;
}

/**
 * Every published book's evidence for one lesson's words. Unranked.
 *
 * Function words are counted too: a lesson of pronouns is made of nothing
 * else, and the lesson's own word list already decided what it teaches.
 */
export function bookEvidence(
  language: LanguageCode,
  theme: ThemeId,
  targets: readonly string[],
): BookEvidence[] {
  let file: StoriesFile;
  try {
    file = storiesFile(language);
  } catch (error) {
    console.error("[lesson] no story-page index for", language, error);
    return [];
  }
  const lesson = file.lessons.find((candidate) => candidate.theme === theme);
  if (!lesson) return [];
  const wanted = new Set(targets);
  const stats = bookStats(language, file);

  const byBook = new Map<string, { words: Map<string, Set<string>>; hits: number }>();
  for (const match of lesson.pages) {
    const page = file.pages[match.page];
    if (!page) continue;
    const book = file.books[page.bookId];
    if (!book || !isPublishedNow(book.id, book.published)) continue;
    for (const hit of match.words) {
      if (!wanted.has(hit.word)) continue;
      const held = byBook.get(book.id) ?? { words: new Map<string, Set<string>>(), hits: 0 };
      const forms = held.words.get(hit.word) ?? new Set<string>();
      for (const form of hit.forms) forms.add(bareForm(form));
      forms.add(bareForm(hit.word));
      held.words.set(hit.word, forms);
      held.hits += hit.hits;
      byBook.set(book.id, held);
    }
  }

  const out: BookEvidence[] = [];
  for (const [bookId, held] of byBook) {
    const book = file.books[bookId];
    const own = stats.get(bookId);
    if (!book || !own || own.pages === 0) continue;
    const forms: Record<string, string[]> = {};
    for (const [word, set] of held.words) forms[word] = [...set].sort();
    out.push({
      bookId,
      slug: book.slug,
      title: book.title,
      pages: own.pages,
      illustratedPages: own.illustrated,
      wordsPerPage: own.words / own.pages,
      words: targets.filter((target) => held.words.has(target)),
      hits: held.hits,
      ...(own.firstImage ? { image: own.firstImage.image } : {}),
      forms,
    });
  }
  return out;
}

const storyCache = new Map<string, LessonStory | null>();

/**
 * The story a lesson opens with, or undefined when neither the library nor the
 * written stories have one. `ui` matters only for the written stories, which
 * are told in the learner's own language.
 */
export function lessonStory(
  language: LanguageCode,
  ui: LanguageCode,
  theme: ThemeId,
  targets: readonly string[],
): LessonStory | undefined {
  const key = `${livePublishedVersion()}|${language}|${ui}|${theme}|${targets.join(",")}`;
  if (storyCache.has(key)) return storyCache.get(key) ?? undefined;

  const story = chooseStory(language, ui, theme, targets);
  storyCache.set(key, story ?? null);
  return story;
}

function chooseStory(
  language: LanguageCode,
  ui: LanguageCode,
  theme: ThemeId,
  targets: readonly string[],
): LessonStory | undefined {
  const evidence = bookEvidence(language, theme, targets);
  const pick = pickFor(language, theme);
  const tale = taleFor(language, ui, theme);

  if (pick?.tale && tale) return taleStory(tale, targets);
  if (pick?.book) {
    const chosen = evidence.find((book) => book.slug === pick.book);
    if (chosen && chosen.words.length > 0) return { kind: "book", book: chosen, picked: true };
  }
  const best = rankAnchors(evidence, targets.length)[0];
  if (best) return { kind: "book", book: best, picked: false };
  if (tale) return taleStory(tale, targets);
  return undefined;
}

function taleStory(tale: Tale, targets: readonly string[]): LessonStory {
  const wanted = new Set(targets);
  return { kind: "tale", tale, words: taleWords(tale).filter((word) => wanted.has(word)) };
}

/** The other library books worth reading after the lesson, best first. */
export function readingBooks(
  language: LanguageCode,
  theme: ThemeId,
  targets: readonly string[],
  exclude: string | undefined,
  max: number,
): BookEvidence[] {
  return rankAnchors(bookEvidence(language, theme, targets), Math.min(targets.length, 4))
    .filter((book) => book.bookId !== exclude)
    .slice(0, max);
}
