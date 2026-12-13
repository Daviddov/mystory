/**
 * Turning a stored media path into something a browser can fetch.
 *
 * Client-safe. The route behind it is src/app/media/[...path]/route.ts.
 */
import { withBasePath } from "@learn/lib/base-path";
import { isValidMediaPath } from "./path";

/**
 * "books/x/page-01.webp" -> "/media/books/x/page-01.webp".
 *
 * An empty or malformed path returns undefined rather than a broken src: an
 * <img> pointed at "" refetches the current page in some browsers.
 */
export function mediaUrl(path: string | undefined): string | undefined {
  if (!path || !isValidMediaPath(path)) return undefined;
  return withBasePath(`/media/${path}`);
}
