/**
 * Media paths, and which Supabase bucket each one lives in.
 *
 * Pure and client-safe: no Node built-ins, no Supabase, no env. A MEDIA PATH
 * is what mystory stores in `books.cover_image`, `pages.image` and
 * `pages.audio` — a relative, forward-slash path such as
 * "books/<bookId>/page-01.webp". It is NOT a URL, which is the bug this module
 * exists to close.
 *
 * The bucket is decided by extension alone, exactly as mystory decides it, so
 * one path always maps to one bucket.
 */

export const IMAGE_BUCKET = "book-images";
export const AUDIO_BUCKET = "book-audio";
export const FILE_BUCKET = "book-files";

const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const IMAGE_EXT = /\.(webp|png|jpe?g|gif|avif|svg)$/i;
const AUDIO_EXT = /\.(mp3|m4a|wav|ogg|opus)$/i;

/** A path is usable only if every segment is safe and it cannot climb out. */
export function isValidMediaPath(path: string): boolean {
  if (typeof path !== "string" || path.length === 0 || path.length > 300) return false;
  const segments = path.split("/");
  if (segments.length < 2) return false;
  return segments.every((s) => SEGMENT.test(s) && !s.includes(".."));
}

export function bucketForPath(path: string): string {
  if (IMAGE_EXT.test(path)) return IMAGE_BUCKET;
  if (AUDIO_EXT.test(path)) return AUDIO_BUCKET;
  return FILE_BUCKET;
}

/**
 * The book a media path belongs to. mystory names every file
 * "books/<bookId>/..." , so the owner is readable from the path and the media
 * route can refuse anything that is not a published book without a join.
 * Returns undefined for a path that does not follow that shape.
 */
export function bookIdOfMediaPath(path: string): string | undefined {
  const [root, bookId] = path.split("/");
  return root === "books" && bookId ? bookId : undefined;
}
