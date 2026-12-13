/**
 * Which of the four destinations a path belongs to.
 *
 * Its own module, with no React and no stylesheet in it, so the rule can be
 * tested: the bar is rendered once in a layout and has to work out where the
 * learner is from the path alone.
 */
import { LESSON_ROOT } from "@learn/components/lesson/routes";

/** Which destination the learner is currently inside, when they are in one. */
export type NavSection = "lessons" | "games" | "shelf" | "settings";

/**
 * The section a path belongs to, or undefined for a path outside all four.
 *
 * Exported for its test, and written as prefixes rather than exact matches
 * because every one of these destinations has screens under it: a learner deep
 * in /lesson/animals/practice/animals-1 is still in the lessons, and the bar
 * saying otherwise would be worse than the bar saying nothing. /learn/language
 * is checked FIRST, because it sits under /learn and is not the shelf.
 */
export function sectionFor(pathname: string): NavSection | undefined {
  if (pathname === "/learn/learn/language" || pathname.startsWith("/learn/learn/language/")) return "settings";
  if (pathname === LESSON_ROOT || pathname.startsWith(`${LESSON_ROOT}/`)) return "lessons";
  if (pathname === "/learn/games" || pathname.startsWith("/learn/games/")) return "games";
  // The reading view is where the shelf sends a learner, so it is the shelf.
  if (pathname === "/learn/learn" || pathname.startsWith("/learn/learn/") || pathname.startsWith("/learn/read/")) {
    return "shelf";
  }
  return undefined;
}
