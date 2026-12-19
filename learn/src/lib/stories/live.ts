/**
 * Which books are published NOW, as opposed to when the index was built.
 *
 * The stories artifact (./data/*.json) records each book's status at build
 * time, and books get unpublished afterwards (reviews, deletions). A page of
 * such a book is still offered by the index, but /media refuses its picture,
 * so the learner saw broken pictures in the games and lesson books. The server
 * fills this set from the live library (src/lib/data `syncPublishedBooks`)
 * before a lesson or a game reads the index; until it has, the recorded flag
 * is used, which is also what the tests see.
 */
let live: ReadonlySet<string> | null = null;
let version = 0;

/** Replaces the live set. `null` goes back to the artifact's own flags. */
export function setLivePublished(ids: Iterable<string> | null): void {
  const next = ids ? new Set(ids) : null;
  const same =
    next === live ||
    (next !== null && live !== null && next.size === live.size && [...next].every((id) => live!.has(id)));
  if (same) return;
  live = next;
  version += 1;
}

/**
 * Goes up every time the live set changes. A cache of anything chosen with
 * `isPublishedNow` keys on it, so a book that stops being published stops
 * being chosen.
 */
export function livePublishedVersion(): number {
  return version;
}

/** Is this book published? The live answer when there is one. */
export function isPublishedNow(bookId: string, recorded: boolean): boolean {
  return live ? live.has(bookId) : recorded;
}
