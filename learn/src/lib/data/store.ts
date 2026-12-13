/**
 * Which learner store this process is using, decided ONCE.
 *
 * `supabase/migrations/0001_learn.sql` creates `learners`, `learner_words` and
 * `learner_books`. Until it is applied every query against them answers
 * `PGRST205: Could not find the table 'public.learners' in the schema cache`,
 * and before this file existed that error reached the learner as a 500 on
 * /learn. The database is meant to be an UPGRADE, not a precondition for
 * seeing the app work.
 *
 * So: probe once, remember, and let `./learner.ts` route every read and write.
 *
 * WHAT COUNTS AS "NO DATABASE", and nothing else does:
 *   - Supabase is not configured at all (no URL, no anon key, no service key);
 *   - the probe comes back with a missing-relation code.
 * ANY OTHER ERROR IS RETHROWN. A network blip or a revoked key must not
 * quietly divert a learner's writes into a memory store they will lose — that
 * would turn a loud, fixable fault into silent data loss, which is strictly
 * worse. The one time this file guesses, it guesses towards the loud answer.
 */
import "server-only";
import { LEARNER_COLUMNS } from "./map";
import { getSupabaseAdmin, isSupabaseConfigured } from "./supabase";

export type StoreMode = "supabase" | "local";

/**
 * Codes that mean "the schema is behind the code".
 *
 * Two things can be missing, a table or a column, and each is reported by TWO
 * codes: PostgREST's own when it answers from its schema cache, and
 * Postgres's when the query reaches the database. Both of each are needed,
 * and getting that wrong cost two 500s in a row on the same screen:
 *
 *   missing TABLE   PGRST205 / PGRST202   42P01  undefined_table
 *   missing COLUMN  PGRST204              42703  undefined_column
 *
 * First 0001 was applied and 0002 was not, so `learners` existed without
 * `ui_language`. The probe selected `id` alone, saw no error, chose Supabase,
 * and the WRITE died with PGRST204. Adding PGRST204 and probing for the real
 * columns moved the failure one step earlier -- to the SELECT, which reaches
 * Postgres and answers 42703, which was not in this set either.
 *
 * The table pair had both codes from the start; the column pair had one. The
 * grid above is here so a third round cannot happen quietly.
 */
const SCHEMA_BEHIND: ReadonlySet<string> = new Set([
  "PGRST205",
  "PGRST202",
  "42P01",
  "PGRST204",
  "42703",
]);

/**
 * Whether an error code means the migrations have not caught up.
 *
 * Exported for its test: the set above is the kind of list that is wrong by
 * omission, and omission is invisible until it costs a 500.
 */
export function isSchemaBehind(code: string | undefined): boolean {
  return SCHEMA_BEHIND.has(code ?? "");
}

/** The column pair, for the message that names the migration to apply. */
const MISSING_COLUMN: ReadonlySet<string> = new Set(["PGRST204", "42703"]);

const globalRef = globalThis as typeof globalThis & {
  __mystoryLearnStoreMode?: Promise<StoreMode>;
};

async function probe(): Promise<StoreMode> {
  if (!isSupabaseConfigured()) {
    announce("Supabase is not configured");
    return "local";
  }

  let client;
  try {
    client = getSupabaseAdmin();
  } catch {
    // No service-role key. Books cannot be read either, but the lesson path
    // does not need them, so the learner still gets a working app.
    announce("no SUPABASE_SERVICE_ROLE_KEY");
    return "local";
  }

  // LEARNER_COLUMNS, not "id": the probe asks for exactly what fromLearner
  // writes, from the same constant, so the two cannot drift apart again.
  const { error } = await client.from("learners").select(LEARNER_COLUMNS).limit(1);
  if (!error) return "supabase";
  if (isSchemaBehind(error.code)) {
    announce(
      MISSING_COLUMN.has(error.code ?? "")
        ? `the learner tables are missing a column this code uses (${error.code}): ` +
          "apply supabase/migrations/0002_learner_language.sql"
        : `the learner tables are not there (${error.code})`,
    );
    return "local";
  }
  throw new Error(
    `[data] could not reach the learner tables: ${error.message}` +
      `${error.code ? ` (${error.code})` : ""}`,
  );
}

function announce(why: string): void {
  console.warn(
    `[data] ${why}: the learner lives in a cookie and word strengths live in this ` +
      "process's memory. Language choice survives a restart; learned words do not. " +
      "Apply supabase/migrations to keep them.",
  );
}

/** Memoized across hot reloads, so the probe costs one query per process. */
export function storeMode(): Promise<StoreMode> {
  globalRef.__mystoryLearnStoreMode ??= probe();
  return globalRef.__mystoryLearnStoreMode;
}

export async function usingLocalStore(): Promise<boolean> {
  return (await storeMode()) === "local";
}
