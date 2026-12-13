/**
 * The run loop: pick the work, call the provider once per book, validate per
 * page, write rows and quarantine failures.
 *
 * Two decisions are worth knowing before reading the code.
 *
 * BATCH BY BOOK, VALIDATE BY PAGE. One call carries a whole story so the model
 * holds one register and one set of word choices from the first page to the
 * last — in a children's book the same object comes back on six pages and it
 * must be the same word every time. But nothing is accepted wholesale: each
 * page is checked on its own, and a bad page is quarantined while its
 * neighbours are kept.
 *
 * A RE-SENT BOOK DOES NOT OVERWRITE ITS FINISHED PAGES. When one page of a
 * book is stale the whole book is sent again (splitting it would throw away
 * the consistency the batching is for), so the answer covers pages that were
 * already done. Those are ignored: their rows stand, and the human tick on
 * them stays meaningful. Only the pages that needed work are written.
 */
import { z } from "zod";

import { buildBookPrompt, promptFingerprint, sourceFingerprint, SPOKEN_SYSTEM } from "./prompt";
import { estimateTokens, JSON_TOKENS_PER_PAGE, OUTPUT_FACTOR } from "./estimate";
import { isFresh, markDone, markRejected } from "./state";
import {
  pageKey,
  type SourceBook,
  type SpokenDraftRow,
  type SpokenProvider,
  type SpokenRejection,
  type SpokenState,
  type SpokenUsage,
} from "./types";
import { validatePage } from "./validate";

const AnswerSchema = z.object({
  pages: z.array(z.object({ page: z.number().int(), spoken: z.unknown() })).min(1),
});

/** Models sometimes wrap JSON in a fence despite being told not to. Cheaper to strip than to retry. */
function stripFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  if (fenced) return fenced[1];
  // Or prefix it with a sentence of prose; take the outermost object.
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  return first >= 0 && last > first ? trimmed.slice(first, last + 1) : trimmed;
}

export interface BookAnswer {
  /** Page number as the prompt numbered it (1-based) -> whatever the model said. */
  byPage: Map<number, unknown>;
}

/** Throws with a reason that is fit to put in the `rejected` list. */
export function parseAnswer(raw: string, book: SourceBook): BookAnswer {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFence(raw));
  } catch (error) {
    throw new Error(`answer is not JSON (${(error as Error).message})`);
  }
  const result = AnswerSchema.safeParse(parsed);
  if (!result.success) throw new Error(`answer does not match {pages:[{page,spoken}]} (${result.error.issues[0]?.message ?? "unknown"})`);

  const byPage = new Map<number, unknown>();
  for (const entry of result.data.pages) {
    if (byPage.has(entry.page)) throw new Error(`page ${entry.page} appears twice in the answer`);
    byPage.set(entry.page, entry.spoken);
  }

  const expected = book.pages.map((page) => page.index + 1);
  const missing = expected.filter((number) => !byPage.has(number));
  const extra = [...byPage.keys()].filter((number) => !expected.includes(number));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `page set changed: ${expected.length} pages in, ${byPage.size} out` +
        (missing.length > 0 ? `; missing ${missing.join(",")}` : "") +
        (extra.length > 0 ? `; unexpected ${extra.join(",")}` : ""),
    );
  }
  return { byPage };
}

/** Headroom for one book's answer: four times the estimate, floored and capped. */
export function maxTokensFor(book: SourceBook): number {
  const estimate =
    JSON_TOKENS_PER_PAGE * book.pages.length +
    book.pages.reduce((total, page) => total + Math.ceil(estimateTokens(page.ar) * OUTPUT_FACTOR), 0);
  return Math.min(32_000, Math.max(2_000, estimate * 4));
}

export interface BookPlan {
  book: SourceBook;
  /** Pages this run has to produce. Empty means the book is skipped entirely. */
  todo: number[];
  skipped: number;
  retried: number;
}

/** What needs doing, per book, given the state and the current prompt fingerprint. */
export function planBooks(
  books: readonly SourceBook[],
  state: SpokenState,
  promptHash: string,
  options: { skipRejected: boolean; force: boolean },
): BookPlan[] {
  return books.map((book) => {
    const todo: number[] = [];
    let skipped = 0;
    let retried = 0;
    for (const page of book.pages) {
      const key = pageKey(book.slug, page.index);
      const hash = sourceFingerprint(page.ar);
      if (!options.force && isFresh(state.done[key], hash, promptHash)) {
        skipped += 1;
        continue;
      }
      if (!options.force && options.skipRejected && isFresh(state.rejected[key], hash, promptHash)) {
        skipped += 1;
        continue;
      }
      if (state.rejected[key]) retried += 1;
      todo.push(page.index);
    }
    return { book, todo, skipped, retried };
  });
}

export interface BookOutcome {
  rows: SpokenDraftRow[];
  rejections: SpokenRejection[];
  usage?: SpokenUsage;
}

/**
 * One book, one call. Mutates `state` so an interrupt after this returns has
 * everything it finished recorded; the caller saves the files.
 */
export async function rewriteBook(
  plan: BookPlan,
  provider: SpokenProvider,
  state: SpokenState,
): Promise<BookOutcome> {
  const { book, todo } = plan;
  const promptHash = promptFingerprint(provider.model);
  const now = new Date().toISOString();
  const rows: SpokenDraftRow[] = [];
  const rejections: SpokenRejection[] = [];

  const response = await provider.rewrite({
    system: SPOKEN_SYSTEM,
    prompt: buildBookPrompt(book),
    maxTokens: maxTokensFor(book),
  });

  let answer: BookAnswer;
  try {
    answer = parseAnswer(response.raw, book);
  } catch (error) {
    // The book's answer is unusable, so every page it was supposed to cover is
    // quarantined with the same reason and left for the next run.
    for (const index of todo) {
      const page = book.pages.find((candidate) => candidate.index === index);
      if (!page) continue;
      rejections.push({
        bookSlug: book.slug,
        pageIndex: index,
        reason: (error as Error).message,
        got: response.raw.slice(0, 300),
        at: now,
      });
      markRejected(state, pageKey(book.slug, index), sourceFingerprint(page.ar), promptHash);
    }
    return { rows, rejections, ...(response.usage ? { usage: response.usage } : {}) };
  }

  for (const index of todo) {
    const page = book.pages.find((candidate) => candidate.index === index);
    if (!page) continue;
    const key = pageKey(book.slug, index);
    const hash = sourceFingerprint(page.ar);
    const spoken = answer.byPage.get(index + 1);
    const verdict = validatePage(page.ar, spoken);

    if (!verdict.ok) {
      rejections.push({
        bookSlug: book.slug,
        pageIndex: index,
        reason: verdict.reason ?? "failed validation",
        got: typeof spoken === "string" ? spoken.slice(0, 300) : JSON.stringify(spoken)?.slice(0, 300),
        at: now,
      });
      markRejected(state, key, hash, promptHash);
      continue;
    }

    rows.push({
      bookId: book.id,
      bookSlug: book.slug,
      pageIndex: index,
      he: page.he,
      ar: page.ar,
      spoken: (spoken as string).trim(),
      translit: null,
      arSource: page.arSource,
      sourceHash: hash,
      promptHash,
      provider: provider.name,
      model: provider.model,
      warnings: verdict.warnings,
      reviewed: false,
      generatedAt: now,
    });
    markDone(state, key, hash, promptHash);
  }

  return { rows, rejections, ...(response.usage ? { usage: response.usage } : {}) };
}
