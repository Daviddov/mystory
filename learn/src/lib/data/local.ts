/**
 * The learner tables, WITHOUT a database.
 *
 * WHY THIS EXISTS. `supabase/migrations/0001_learn.sql` has not been applied to
 * the project this app reads books from, so every query against `learners`,
 * `learner_words` or `learner_books` comes back `PGRST205: Could not find the
 * table`. That is one `supabase db push` away from being fixed — and until
 * somebody runs it, nothing in the product works at all, which makes a
 * migration a precondition for seeing the app rather than an upgrade to it.
 *
 * So the three learner tables get a local implementation and
 * `./learner.ts` picks between them ONCE per process: the database when it is
 * there, this when it is not. Nothing above `src/lib/data` knows which.
 *
 * WHAT SURVIVES AND WHAT DOES NOT, exactly:
 *
 *   SURVIVES a restart — the learner themself. Id, interface language,
 *   language being learned, nikud level and help language live in a cookie on
 *   the learner's own browser, so the language they chose is still chosen
 *   tomorrow and `npm run dev` does not open on the chooser again.
 *
 *   DOES NOT survive a restart — word strengths, due dates, and which books
 *   have been opened. Those are in this process's memory. Restart the dev
 *   server and the learner is the same learner with an empty vocabulary: every
 *   lesson reads as unlearned again and the review queue is empty. A learner
 *   who has just moved ten words from unknown to known loses that record, and
 *   there is no way around it short of applying the migration or writing a
 *   second store, because a word strength per lemma over 12,409 lemmas does
 *   not fit in a cookie and a cookie that silently truncated would make
 *   coverage wrong rather than absent.
 *
 * The cookie is httpOnly and holds no secret: an id the learner's own browser
 * already carries, plus four preferences they chose on screen.
 */
import "server-only";
import { cookies } from "next/headers";
import type { BookLanguage, Learner, LearnerBook, NikudLevel, WordState } from "@learn/lib/types";

/** Beside `LEARNER_COOKIE`, which holds only the id. */
export const LOCAL_PROFILE_COOKIE = "mystory_learner_local";

/** Bumped if the stored shape changes; an older version is ignored, not guessed at. */
const VERSION = 1;

const YEAR_SECONDS = 60 * 60 * 24 * 365;

const NIKUD: readonly NikudLevel[] = ["full", "partial", "none"];
const BOOK_LANGUAGES: readonly BookLanguage[] = ["he", "en", "ar"];
const HELP: readonly Learner["helpLanguage"][] = ["en", "ar"];

interface StoredProfile {
  v: number;
  learner: Learner;
}

/**
 * Validated out of the cookie rather than cast. The value came from a header,
 * so every field is checked against the same domain the database would have
 * checked it against, and an unrecognised shape reads as "no learner" instead
 * of flowing into a screen.
 */
function parseProfile(raw: string): Learner | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const stored = parsed as Partial<StoredProfile>;
  if (stored.v !== VERSION || !stored.learner || typeof stored.learner !== "object") return null;

  const learner = stored.learner as Partial<Learner>;
  if (typeof learner.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(learner.id)) return null;
  if (!NIKUD.includes(learner.nikudLevel as NikudLevel)) return null;
  if (!BOOK_LANGUAGES.includes(learner.uiLanguage as BookLanguage)) return null;
  if (!BOOK_LANGUAGES.includes(learner.learning as BookLanguage)) return null;
  if (!HELP.includes(learner.helpLanguage as Learner["helpLanguage"])) return null;
  if (typeof learner.createdAt !== "string") return null;

  return {
    id: learner.id,
    nikudLevel: learner.nikudLevel as NikudLevel,
    uiLanguage: learner.uiLanguage as BookLanguage,
    learning: learner.learning as BookLanguage,
    helpLanguage: learner.helpLanguage as Learner["helpLanguage"],
    createdAt: learner.createdAt,
  };
}

/** The learner in this request's cookie, or null. */
export async function localLearner(): Promise<Learner | null> {
  const jar = await cookies();
  const raw = jar.get(LOCAL_PROFILE_COOKIE)?.value;
  return raw ? parseProfile(raw) : null;
}

/**
 * Writes the learner into the cookie. Only callable from a server action or a
 * route handler — `cookies()` is read-only while rendering, and that is the
 * right constraint: a page render must not change who the learner is.
 */
export async function putLocalLearner(learner: Learner): Promise<void> {
  const jar = await cookies();
  jar.set(LOCAL_PROFILE_COOKIE, JSON.stringify({ v: VERSION, learner } satisfies StoredProfile), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR_SECONDS,
  });
}

// ---------------------------------------------------------------------------
// learner_words and learner_books, in memory
// ---------------------------------------------------------------------------

interface Memory {
  words: Map<string, Map<string, WordState>>;
  books: Map<string, Map<string, LearnerBook>>;
}

/**
 * On globalThis for the same reason src/lib/data/supabase.ts caches its client
 * there: a dev-server hot reload re-evaluates the module, and a learner must
 * not lose the stage they are standing in because a file was saved.
 */
const globalRef = globalThis as typeof globalThis & { __mystoryLearnLocal?: Memory };

function memory(): Memory {
  globalRef.__mystoryLearnLocal ??= {
    words: new Map<string, Map<string, WordState>>(),
    books: new Map<string, Map<string, LearnerBook>>(),
  };
  return globalRef.__mystoryLearnLocal;
}

export function localWordStates(learnerId: string): WordState[] {
  const held = memory().words.get(learnerId);
  // Sorted by lemma, which is what the paged Supabase read returns, so a
  // caller cannot come to depend on one order and break under the other.
  return held ? [...held.values()].sort((a, b) => (a.lemma < b.lemma ? -1 : 1)) : [];
}

export function putLocalWordStates(learnerId: string, states: readonly WordState[]): void {
  const words = memory().words;
  const held = words.get(learnerId) ?? new Map<string, WordState>();
  // Last write wins per lemma, matching `onConflict: "learner_id,lemma"`.
  for (const state of states) held.set(state.lemma, state);
  words.set(learnerId, held);
}

export function localLearnerBooks(learnerId: string): LearnerBook[] {
  const held = memory().books.get(learnerId);
  if (!held) return [];
  return [...held.values()].sort(
    (a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0),
  );
}

/** Keeps the FIRST started_at, exactly as the ON CONFLICT DO NOTHING upsert does. */
export function markLocalBookStarted(learnerId: string, bookId: string, now: string): void {
  const books = memory().books;
  const held = books.get(learnerId) ?? new Map<string, LearnerBook>();
  if (!held.has(bookId)) held.set(bookId, { bookId, startedAt: now });
  books.set(learnerId, held);
}

export function markLocalBookFinished(learnerId: string, bookId: string, now: string): void {
  const books = memory().books;
  const held = books.get(learnerId) ?? new Map<string, LearnerBook>();
  const existing = held.get(bookId);
  held.set(bookId, { bookId, startedAt: existing?.startedAt ?? now, finishedAt: now });
  books.set(learnerId, held);
}
