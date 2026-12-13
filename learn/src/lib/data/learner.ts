/**
 * The learner tables of supabase/migrations/0001_learn.sql: learners,
 * learner_words, learner_books.
 *
 * These are per-learner reads and writes, so nothing here is cached: the
 * caller's route is dynamic by nature (docs/ARCHITECTURE.md, rule 5).
 *
 * Writes go through the service-role client, as in mystory: 0001_learn.sql
 * grants the anon key SELECT on its own rows only, and the server authorises.
 *
 * TWO STORES, ONE API. Every function here starts by asking `usingLocalStore()`
 * — see ./store.ts — and falls back to ./local.ts when the migration has not
 * been applied or Supabase is not configured. Nothing above src/lib/data knows
 * which store answered, and the choice is made once per process rather than
 * per call. ./local.ts states exactly what is lost without a database.
 */
import "server-only";
import { KNOWN_THRESHOLD } from "@learn/lib/types";
import type { Learner, LearnerBook, Lemma, WordState } from "@learn/lib/types";
import {
  KNOWN_LEMMA_COLUMNS,
  LEARNER_BOOK_COLUMNS,
  LEARNER_COLUMNS,
  WORD_STATE_COLUMNS,
  fromLearner,
  fromWordStates,
  toLearner,
  toLearnerBook,
  toWordState,
  type KnownLemmaRow,
  type LearnerBookRow,
  type LearnerRow,
  type WordStateRow,
} from "./map";
import {
  localLearner,
  localLearnerBooks,
  localWordStates,
  markLocalBookFinished,
  markLocalBookStarted,
  putLocalLearner,
  putLocalWordStates,
} from "./local";
import { usingLocalStore } from "./store";
import { fail, getSupabaseAdmin, nowIso, selectAll } from "./supabase";

/** learners.id is checked against this in the database. */
const LEARNER_ID = /^[A-Za-z0-9_-]{1,64}$/;

function assertLearnerId(learnerId: string): void {
  if (!LEARNER_ID.test(learnerId)) {
    throw new Error("[data] invalid learner id: expected 1-64 characters of A-Z a-z 0-9 _ -");
  }
}

// ---------------------------------------------------------------------------
// learners
// ---------------------------------------------------------------------------

export async function getLearner(id: string): Promise<Learner | null> {
  if (!LEARNER_ID.test(id)) return null;
  if (await usingLocalStore()) {
    const learner = await localLearner();
    // The id cookie and the profile cookie must agree, or the request is
    // carrying a stale pair and the honest answer is "no learner".
    return learner && learner.id === id ? learner : null;
  }
  const { data, error } = await getSupabaseAdmin()
    .from("learners")
    .select(LEARNER_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("read learner", error);
  return data ? toLearner(data as unknown as LearnerRow) : null;
}

/**
 * Creates the learner or overwrites the row with `learner`.
 *
 * Without a database this writes a cookie, so it can only be called from a
 * server action or a route handler. That is the same constraint the session
 * cookie already has and it is the right one: a page render must not change
 * who the learner is.
 */
export async function upsertLearner(learner: Learner): Promise<void> {
  assertLearnerId(learner.id);
  if (await usingLocalStore()) {
    await putLocalLearner(learner);
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from("learners")
    .upsert(fromLearner(learner), { onConflict: "id" });
  if (error) fail("upsert learner", error);
}

// ---------------------------------------------------------------------------
// learner_words
// ---------------------------------------------------------------------------

/**
 * Every lemma the learner has met. A learner who has read for a while has
 * thousands of rows, past PostgREST's 1000-row cap, so this pages through
 * them; the index learner_words(learner_id, due_at) serves the filter.
 */
export async function getWordStates(learnerId: string): Promise<WordState[]> {
  if (!LEARNER_ID.test(learnerId)) return [];
  if (await usingLocalStore()) return localWordStates(learnerId);
  const db = getSupabaseAdmin();
  const rows = await selectAll<WordStateRow>("read word states", async (from, to) => {
    const { data, error } = await db
      .from("learner_words")
      .select(WORD_STATE_COLUMNS)
      .eq("learner_id", learnerId)
      // lemma completes the primary key, so paging is stable.
      .order("lemma", { ascending: true })
      .range(from, to);
    return { data: data as unknown as WordStateRow[] | null, error };
  });
  return rows.map(toWordState);
}

/**
 * Just the lemmas this learner KNOWS — strength at or above KNOWN_THRESHOLD.
 *
 * ARCHITECTURE GAP 14. /learn needs one thing out of a learner's vocabulary:
 * the set `coverageOf` intersects each book's lemmas with. It never reads a
 * strength, a due date or a seen date, and it has no use for a row the learner
 * has merely MET. `getWordStates` carries all four columns and every row, and
 * that is right for /learn/review and for the games, which schedule; it is
 * three quarters of a payload wasted on the one screen the learner lands on
 * after every lesson. Measured on the real lemma list, a learner placed at the
 * top placement band (3,000 seeded lemmas) crossed 339.0 KB as word states and
 * crosses 69.4 KB as lemmas.
 *
 * The filter is the database's, not ours: `strength >= KNOWN_THRESHOLD` is the
 * same test `knownLemmas` applies in src/lib/knowledge, written once here as a
 * `.gte` so the rows below it never leave Postgres. Paging stays stable
 * because `lemma` still orders it and still completes the primary key.
 */
export async function getKnownLemmas(learnerId: string): Promise<Set<Lemma>> {
  if (!LEARNER_ID.test(learnerId)) return new Set();
  if (await usingLocalStore()) {
    const known = new Set<Lemma>();
    for (const state of localWordStates(learnerId)) {
      if (state.strength >= KNOWN_THRESHOLD) known.add(state.lemma);
    }
    return known;
  }
  const db = getSupabaseAdmin();
  const rows = await selectAll<KnownLemmaRow>("read known lemmas", async (from, to) => {
    const { data, error } = await db
      .from("learner_words")
      .select(KNOWN_LEMMA_COLUMNS)
      .eq("learner_id", learnerId)
      .gte("strength", KNOWN_THRESHOLD)
      .order("lemma", { ascending: true })
      .range(from, to);
    return { data: data as unknown as KnownLemmaRow[] | null, error };
  });
  const known = new Set<Lemma>();
  for (const row of rows) known.add(row.lemma);
  return known;
}

/**
 * At most 1000 rows per statement: a session touches hundreds of lemmas and
 * they must not become hundreds of requests.
 */
const UPSERT_CHUNK = 1000;

/**
 * Writes the given states in ONE round trip (one more per 1000 lemmas).
 *
 * fromWordStates() drops a lemma the length check would reject and keeps the
 * last state when a lemma appears twice, because a repeated key makes
 * Postgres fail the whole ON CONFLICT statement.
 */
export async function putWordStates(learnerId: string, states: WordState[]): Promise<void> {
  assertLearnerId(learnerId);
  if (states.length === 0) return;
  if (await usingLocalStore()) {
    // The same 1-40 character rule is applied, so a lemma that would be
    // dropped by the database is dropped here too and the two stores cannot
    // disagree about what was written.
    const { rows, skipped } = fromWordStates(learnerId, states);
    if (skipped > 0) {
      console.warn(`[data] putWordStates: skipped ${skipped} lemma(s) outside the 1-40 character limit.`);
    }
    const kept = new Set(rows.map((row) => row.lemma));
    putLocalWordStates(
      learnerId,
      states.filter((state) => kept.has(state.lemma)),
    );
    return;
  }
  const { rows, skipped } = fromWordStates(learnerId, states);
  if (skipped > 0) {
    console.warn(`[data] putWordStates: skipped ${skipped} lemma(s) outside the 1-40 character limit.`);
  }
  if (rows.length === 0) return;
  const db = getSupabaseAdmin();
  for (let start = 0; start < rows.length; start += UPSERT_CHUNK) {
    const { error } = await db
      .from("learner_words")
      .upsert(rows.slice(start, start + UPSERT_CHUNK), { onConflict: "learner_id,lemma" });
    if (error) fail("upsert word states", error);
  }
}

// ---------------------------------------------------------------------------
// learner_books
// ---------------------------------------------------------------------------

/**
 * Every book this learner has opened, most recently started first.
 *
 * The review screen needs it: a due word is only shown inside a sentence from
 * a book the learner has actually read, so without this read side the screen
 * cannot be mounted at all.
 */
export async function listLearnerBooks(learnerId: string): Promise<LearnerBook[]> {
  if (!learnerId) return [];
  if (await usingLocalStore()) return localLearnerBooks(learnerId);
  const db = getSupabaseAdmin();
  const rows = await selectAll<LearnerBookRow>("list learner books", async (from, to) => {
    const { data, error } = await db
      .from("learner_books")
      .select(LEARNER_BOOK_COLUMNS)
      .eq("learner_id", learnerId)
      // book_id completes the primary key, so paging is stable even when two
      // books share a started_at.
      .order("started_at", { ascending: false })
      .order("book_id", { ascending: true })
      .range(from, to);
    return { data: data as unknown as LearnerBookRow[] | null, error };
  });
  return rows.map(toLearnerBook);
}

/**
 * Records that the learner opened the book, keeping the FIRST started_at:
 * re-opening a book must not move it, so an existing row is left alone
 * (ON CONFLICT DO NOTHING).
 */
export async function markBookStarted(learnerId: string, bookId: string): Promise<void> {
  assertLearnerId(learnerId);
  if (!bookId) throw new Error("[data] markBookStarted: bookId is required.");
  if (await usingLocalStore()) {
    markLocalBookStarted(learnerId, bookId, nowIso());
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from("learner_books")
    .upsert(
      { learner_id: learnerId, book_id: bookId, started_at: nowIso() },
      { onConflict: "learner_id,book_id", ignoreDuplicates: true },
    );
  if (error) fail("mark book started", error);
}

/**
 * Sets finished_at. started_at is deliberately absent from the payload: on an
 * insert the column default fills it in, and on a conflict an omitted column
 * is not part of the UPDATE, so the original start time survives.
 */
export async function markBookFinished(learnerId: string, bookId: string): Promise<void> {
  assertLearnerId(learnerId);
  if (!bookId) throw new Error("[data] markBookFinished: bookId is required.");
  if (await usingLocalStore()) {
    markLocalBookFinished(learnerId, bookId, nowIso());
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from("learner_books")
    .upsert(
      { learner_id: learnerId, book_id: bookId, finished_at: nowIso() },
      { onConflict: "learner_id,book_id" },
    );
  if (error) fail("mark book finished", error);
}
