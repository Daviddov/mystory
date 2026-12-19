/**
 * mystory's library, read-only.
 *
 * Nothing here writes: books, pages and media belong to mystory and this
 * project treats that schema as read-only (docs/ARCHITECTURE.md).
 *
 * Cost, because the sibling project was paused by Vercel for uncached
 * rendering:
 *  - listBooks() selects eight metadata columns and never touches `pages` or
 *    `books.search_text` (which contains the text of every page);
 *  - both functions are wrapped in React `cache()`, so a render that asks ten
 *    times makes one query;
 *  - that is per-request only. A page that is the same for every visitor must
 *    still set `export const revalidate` (or be a cached function) in the
 *    route — the route layer owns that, not this module.
 *  - listShelfBooks() is the one cached function that note allows for, because
 *    /learn cannot set `revalidate` on its route: see its own header below.
 */
import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Book, BookSummary } from "@learn/lib/types";
import {
  BOOK_COLUMNS,
  PAGE_COLUMNS,
  SHELF_BOOK_COLUMNS,
  toBook,
  toBookSummary,
  toShelfBook,
  type BookRow,
  type ShelfBook,
  type ShelfBookRow,
} from "./map";
import { withSpokenOverlay } from "./spoken-overlay";
import { setLivePublished } from "@learn/lib/stories/live";
import { fail, getSupabaseAdmin, isSupabaseConfigured, selectAll } from "./supabase";

const BOOK_WITH_PAGES_COLUMNS = `${BOOK_COLUMNS},pages(${PAGE_COLUMNS})`;

/**
 * One book with all of its pages, in page_index order, or null.
 *
 * Status is not filtered: a draft is readable so that its owner can preview
 * it, exactly as in mystory, where the caller authorises. Use listBooks() for
 * anything a learner browses.
 *
 * The row passes through `withSpokenOverlay` first: the reviewed Levantine
 * rewrites this project promoted live in data/spoken-overlay.json, not in
 * mystory's read-only corpus, and that is where they join the page. See
 * ./spoken-overlay.ts. A listing needs nothing: it carries no pages.
 */
export const getBook = cache(async (slug: string): Promise<Book | null> => {
  if (!slug) return null;
  const { data, error } = await getSupabaseAdmin()
    .from("books")
    .select(BOOK_WITH_PAGES_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) fail(`read book by slug`, error);
  return data ? toBook(withSpokenOverlay(data as unknown as BookRow)) : null;
});

/**
 * Every published book as metadata only: `pages` is [] on each one.
 *
 * The contract types Book.pages as a required array, so a listing cannot
 * express "no pages loaded" other than by an empty one — flagged in the
 * report; a BookSummary type in src/lib/types.ts would fix it. Call getBook()
 * for the pages of the one book the learner opens.
 */
export const listBooks = cache(async (): Promise<BookSummary[]> => {
  const db = getSupabaseAdmin();
  const rows = await selectAll<BookRow>("list books", async (from, to) => {
    const { data, error } = await db
      .from("books")
      .select(BOOK_COLUMNS)
      .eq("status", "published")
      // slug is unique, so the pages of a paginated read cannot overlap.
      .order("slug", { ascending: true })
      .range(from, to);
    return { data: data as unknown as BookRow[] | null, error };
  });
  return rows.map(toBookSummary);
});

// ---------------------------------------------------------------------------
// The shelf listing: narrow, and shared between learners
// ---------------------------------------------------------------------------

/** What one shelf card shows: seven fields of BookSummary and no more. */
export type { ShelfBook } from "./map";

/**
 * How long one shelf listing may be reused across learners, in seconds.
 *
 * ARCHITECTURE GAP 14, and the reasoning the number has to earn. /learn reads
 * the learner's cookie, so the ROUTE is per-request by construction and cannot
 * carry `export const revalidate` — but the library listing inside it is not
 * personal at all. docs/ARCHITECTURE.md says it plainly: "Book metadata is
 * identical for every learner; only the ranking is personal." React `cache()`
 * dedupes within one render and does nothing across renders, so before this
 * every visit to the shelf — and the shelf is where the navigation sends
 * everyone, and where every lesson returns them — put one full-library query
 * on the database. That is the shape of load next.config.ts records mystory
 * being paused for.
 *
 * Ten minutes, and why that is honest rather than convenient: the shelf
 * already cannot offer a book that is absent from src/lib/vocab/data/books.json,
 * because a book with no vocab row has no coverage figure and is skipped. That
 * index is a hand-run build artifact (`npm run vocab:build`), so the set of
 * books this screen can show is ALREADY pinned to the last build — today 505
 * books indexed against 206 published. A ten-minute window on title, summary,
 * cover and published-status is strictly smaller staleness than the one the
 * screen is already built on, and it is the only staleness a learner could
 * notice.
 *
 * `revalidateTag(LIBRARY_TAG)` drops it the moment anything wants to.
 */
export const LIBRARY_TTL_SECONDS = 600;

/** Tag on the cached listing, so a publish hook can flush it deliberately. */
export const LIBRARY_TAG = "library";

/** Uncached, so the cache wrapper below has something to wrap. */
async function readShelfBooks(): Promise<ShelfBook[]> {
  const db = getSupabaseAdmin();
  const rows = await selectAll<ShelfBookRow>("list books for the shelf", async (from, to) => {
    const { data, error } = await db
      .from("books")
      .select(SHELF_BOOK_COLUMNS)
      .eq("status", "published")
      // slug is unique, so the pages of a paginated read cannot overlap.
      .order("slug", { ascending: true })
      .range(from, to);
    return { data: data as unknown as ShelfBookRow[] | null, error };
  });
  return rows.map(toShelfBook);
}

const shelfBooksShared = unstable_cache(readShelfBooks, ["shelf-books"], {
  revalidate: LIBRARY_TTL_SECONDS,
  tags: [LIBRARY_TAG],
});

/**
 * Every published book as the seven fields a shelf card shows.
 *
 * Two caches doing two different jobs: `unstable_cache` shares one listing
 * BETWEEN learners for LIBRARY_TTL_SECONDS, and React `cache()` dedupes within
 * one render, exactly as it does for listBooks().
 *
 * A FAILURE IS NOT CACHED — `unstable_cache` stores a resolved value and
 * rethrows a rejection — so a listing that threw is retried on the next
 * render, and /learn goes on saying "we could not read the library" for
 * exactly as long as that is true and not a second longer. The two facts the
 * screen distinguishes, "could not read" and "no books", are still decided by
 * what this returns: a throw and an empty array.
 */
export const listShelfBooks = cache(async (): Promise<ShelfBook[]> => shelfBooksShared());

/**
 * Tells the stories index which books are published right now (see
 * @learn/lib/stories/live). Uses the shelf listing, so it costs one query per
 * LIBRARY_TTL_SECONDS at most. When the library cannot be read, or there is no
 * database, the index keeps its recorded flags.
 */
export const syncPublishedBooks = cache(async (): Promise<void> => {
  if (!isSupabaseConfigured()) return;
  try {
    const books = await listShelfBooks();
    if (books.length > 0) setLivePublished(books.map((book) => book.id));
  } catch (error) {
    console.error("[data] could not read which books are published", error);
  }
});
