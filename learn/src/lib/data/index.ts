/**
 * PUBLIC API of the data module: Supabase access to mystory's books and to
 * this project's learner tables. Server only.
 *
 * Importing this module pulls in "server-only": a client component that
 * imports it fails the build instead of shipping the service-role key.
 */
export { getBook, listBooks } from "./books";
/**
 * The shelf's own listing: seven columns, cached across learners. /learn reads
 * the whole library on every render and cannot cache its route, so it reads it
 * through this rather than through listBooks(). See ./books.ts.
 */
export { listShelfBooks, syncPublishedBooks, LIBRARY_TAG, LIBRARY_TTL_SECONDS } from "./books";
export type { ShelfBook } from "./books";
/** Which learner store this process is using. Diagnostics only. */
export { storeMode, usingLocalStore } from "./store";
export { currentLearnerId, getCurrentLearner, newLearnerId, LEARNER_COOKIE } from "./session";
export {
  getLearner,
  /** Just the lemmas at or above KNOWN_THRESHOLD, filtered in the database. */
  getKnownLemmas,
  getWordStates,
  listLearnerBooks,
  markBookFinished,
  markBookStarted,
  putWordStates,
  upsertLearner,
} from "./learner";
