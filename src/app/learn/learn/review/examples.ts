/**
 * The sentences a review session is built from.
 *
 * The rule the review screen enforces is that a due word is shown inside a
 * sentence from a book the learner has ALREADY READ — never as a bare
 * flashcard. That rule is why this file exists: it is the only thing standing
 * between `due()` and a session.
 *
 * COST. One query lists the learner's books; the books themselves are then
 * fetched one at a time, newest first, and the walk stops as soon as every due
 * word has a sentence. MAX_BOOKS bounds the worst case, because a learner with
 * two hundred finished books must not turn a review into two hundred queries.
 */
import "server-only";
import { getBook, listBooks, listLearnerBooks } from "@learn/lib/data";
import type { Lemma } from "@learn/lib/types";
import { findOccurrences } from "../preteach/[slug]/extract";
import type { ReviewExample } from "@learn/components/learn/types";

/** Never open more than this many books to build one session. */
const MAX_BOOKS = 8;

/**
 * Candidate sentences for `lemmas`, drawn from books this learner has read.
 * A lemma the walk never finds is simply absent, and the review screen drops
 * it from the session and says so.
 */
export async function examplesFor(
  learnerId: string,
  lemmas: readonly Lemma[],
): Promise<Record<Lemma, ReviewExample[]>> {
  const wanted = new Set(lemmas);
  const found: Record<Lemma, ReviewExample[]> = {};
  if (wanted.size === 0) return found;

  const read = await listLearnerBooks(learnerId);
  if (read.length === 0) return found;

  // listLearnerBooks keys by book id; every route and getBook key by slug.
  const summaries = await listBooks();
  const slugOf = new Map(summaries.map((book) => [book.id, book]));

  let opened = 0;
  for (const entry of read) {
    if (wanted.size === 0 || opened >= MAX_BOOKS) break;
    const summary = slugOf.get(entry.bookId);
    if (!summary) continue;

    const book = await getBook(summary.slug);
    opened += 1;
    if (!book) continue;

    for (const [lemma, occurrence] of findOccurrences(book.pages, wanted)) {
      const page = book.pages[occurrence.pageIndex];
      const example: ReviewExample = {
        lemma,
        // The book's own language, so the review screen can mark the sentence
        // with it instead of assuming the corpus is Hebrew.
        language: book.language,
        sentence: occurrence.sentence,
        surface: occurrence.surface,
        bookId: book.id,
        bookSlug: book.slug,
        bookTitle: book.title,
        pageIndex: occurrence.pageIndex,
      };
      if (occurrence.sentenceNikud) example.sentenceNikud = occurrence.sentenceNikud;
      if (occurrence.nikud) example.surfaceNikud = occurrence.nikud;
      if (page?.audio) example.audio = page.audio;
      const timing = page?.wordTimings?.find((t) => t.word.replace(/[֑-ׇ]/g, "") === occurrence.surface);
      if (timing) example.timing = timing;

      (found[lemma] ??= []).push(example);
      wanted.delete(lemma);
    }
  }
  return found;
}
