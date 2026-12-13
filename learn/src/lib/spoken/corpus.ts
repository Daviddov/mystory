/**
 * Reads the Arabic side of the mystory corpus off disk.
 *
 * Arabic is NOT where the brief suggests. Only 2 of the 522 book directories
 * have `language: "ar"`; the Arabic the learner reads lives on Hebrew books,
 * in `pages[].translation.text` where `book.translation.language === "ar"`.
 * A third form exists on 70 pages: `pages[].extraTranslations.ar`, which is a
 * KEYED MAP (`{ ar: { text, audio?, wordTimings? } }`) and not the array of
 * `{ language, text }` objects docs/ARABIC-SPOKEN.md shows. All three are read
 * here and the row records which one it came from, because the promote step
 * writes back into the same place and the reviewer should know that the 70
 * `extraTranslations.ar` pages are already spoken Arabic, not فصحى.
 *
 * Measured on this checkout: 192 books carry Arabic, 2,372 pages, 360,711
 * Arabic characters, ~53,200 running words.
 *
 * Offline only. Nothing here runs at request time.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

import type { ArabicSource, SourceBook, SourcePage } from "./types";

/**
 * The mystory checkout's on-disk corpus. Sibling of this project by default;
 * override with MYSTORY_DATA_DIR, the same variable scripts/build-vocab.ts
 * uses. READ-ONLY: nothing in this project ever writes under it.
 */
export function corpusDir(projectRoot: string): string {
  return process.env.MYSTORY_DATA_DIR ?? resolve(projectRoot, "..", "mystory", "data", "books");
}

/** The slice of book.json this pipeline looks at. Deliberately loose: it is read, not validated. */
interface RawBook {
  id?: unknown;
  slug?: unknown;
  title?: unknown;
  language?: unknown;
  translation?: { language?: unknown; title?: unknown } | unknown;
  pages?: unknown;
}

interface RawPage {
  index?: unknown;
  text?: unknown;
  imageAlt?: unknown;
  translation?: unknown;
  extraTranslations?: unknown;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** The Arabic of one page, and where it was found. */
function arabicOf(book: RawBook, page: RawPage): { ar: string; arSource: ArabicSource } | undefined {
  // 1. An Arabic-first book: the page's own text is the Arabic.
  if (book.language === "ar") {
    const own = str(page.text);
    if (own) return { ar: own, arSource: "text" };
  }
  // 2. The usual case: a Hebrew book whose single translation is Arabic.
  const translation = book.translation as { language?: unknown } | undefined;
  if (translation && typeof translation === "object" && translation.language === "ar") {
    const node = page.translation as { text?: unknown } | undefined;
    const text = node && typeof node === "object" ? str(node.text) : undefined;
    if (text) return { ar: text, arSource: "translation" };
  }
  // 3. An extra language alongside the main one. A map keyed by language code.
  const extra = page.extraTranslations as Record<string, { text?: unknown }> | undefined;
  if (extra && typeof extra === "object") {
    const node = extra.ar;
    const text = node && typeof node === "object" ? str(node.text) : undefined;
    if (text) return { ar: text, arSource: "extraTranslations" };
  }
  return undefined;
}

/** One book's Arabic pages, or undefined when it has none. */
export function readBook(dir: string, slug: string): SourceBook | undefined {
  const file = join(dir, slug, "book.json");
  if (!existsSync(file)) return undefined;

  let raw: RawBook;
  try {
    raw = JSON.parse(readFileSync(file, "utf8")) as RawBook;
  } catch {
    return undefined;
  }

  const rawPages = Array.isArray(raw.pages) ? (raw.pages as RawPage[]) : [];
  const pages: SourcePage[] = [];
  for (const [position, rawPage] of rawPages.entries()) {
    const arabic = arabicOf(raw, rawPage);
    if (!arabic) continue;
    pages.push({
      // `index` is the page's own, not its position among Arabic-bearing
      // pages: the promote step writes back by it.
      index: typeof rawPage.index === "number" ? rawPage.index : position,
      ar: arabic.ar,
      he: raw.language === "ar" ? "" : (str(rawPage.text) ?? ""),
      ...(str(rawPage.imageAlt) ? { imageAlt: str(rawPage.imageAlt) as string } : {}),
      arSource: arabic.arSource,
    });
  }
  if (pages.length === 0) return undefined;

  // The Arabic title when the book has one: the prompt is Arabic work, and
  // "رَجُلٌ طَوِيلٌ جِدًّا" is better context for it than the Hebrew title of the
  // same book. Not part of the prompt fingerprint — only the instructions, the
  // model and each page's own text invalidate cached work.
  const translationNode = raw.translation as { language?: unknown; title?: unknown } | undefined;
  const arabicTitle =
    translationNode && typeof translationNode === "object" && translationNode.language === "ar"
      ? str(translationNode.title)
      : undefined;

  return {
    id: str(raw.id) ?? slug,
    slug: str(raw.slug) ?? slug,
    title: arabicTitle ?? str(raw.title) ?? slug,
    pages,
  };
}

/** Every Arabic-bearing book in the corpus, slug order. The full-corpus denominator. */
export function readCorpus(dir: string): SourceBook[] {
  if (!existsSync(dir)) {
    throw new Error(`corpus not found at ${dir} — point MYSTORY_DATA_DIR at the mystory checkout's data/books`);
  }
  const slugs = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const books: SourceBook[] = [];
  for (const slug of slugs) {
    const book = readBook(dir, slug);
    if (book) books.push(book);
  }
  return books;
}

/** The named books, in the order given. A slug with no Arabic is reported, not skipped silently. */
export function readBooks(dir: string, slugs: readonly string[]): { books: SourceBook[]; missing: string[] } {
  if (!existsSync(dir)) {
    throw new Error(`corpus not found at ${dir} — point MYSTORY_DATA_DIR at the mystory checkout's data/books`);
  }
  const books: SourceBook[] = [];
  const missing: string[] = [];
  for (const slug of slugs) {
    const book = readBook(dir, slug);
    if (book) books.push(book);
    else missing.push(slug);
  }
  return { books, missing };
}
