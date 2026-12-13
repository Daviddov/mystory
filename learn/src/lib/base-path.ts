/**
 * WHERE THE LEARN SECTION LIVES INSIDE MYSTORY.
 *
 * mystory-learn was a separate app; it is now part of mystory, and every one of
 * its routes sits under src/app/learn — so its pages, its API (/learn/api/say,
 * /learn/api/speak), its media route (/learn/media/...) and its audio files
 * (public/learn/audio) are all under `/learn`.
 *
 * Page links are written with the full path ("/learn/lesson"). URLs for the
 * API, media and audio are built through `withBasePath`, which is where the
 * prefix is added once.
 *
 * Client-safe.
 */
export const BASE_PATH = "/learn";

/**
 * "/api/say" -> "/learn/api/say". Leaves absolute URLs (and blob:/data:) alone.
 *
 * Not idempotent on purpose: this section has its own `/learn/...` pages, so a
 * path that already starts with /learn cannot be told apart from one that needs
 * it. Call it once, where the URL is built.
 */
export function withBasePath(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  return `${BASE_PATH}${path}`;
}

/** The library's home page. */
export const MYSTORY_HOME = "/";
