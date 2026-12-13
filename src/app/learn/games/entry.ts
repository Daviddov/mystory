import "server-only";

/**
 * THE WAY IN FROM A LESSON. The smallest thing that makes a lesson-sized round
 * of the word board real, and nothing else about this section.
 *
 * WHY THIS FILE IS SO SMALL. The games already build every item from the
 * learner's own words (./material, ./section) and the navigation already links
 * to /games from every screen — what was missing was not a feature, it was a
 * round that belongs to the lesson the learner is standing in. So: a URL, and
 * one query-free judgement about whether that round can be built.
 *
 * QUERY-FREE IS THE POINT. `loadSection` reads the library — one listing plus
 * up to MAX_BOOKS full books — because the picture, cloze and listening games
 * need the corpus. The word board needs no corpus at all: it needs lemmas and
 * the glossary, both already in memory. So a lesson screen can ask "would a
 * board build?" for the cost of a few map lookups, which is what lets the
 * lesson offer the game ONLY when it is really there rather than linking out
 * hopefully and letting the learner find the empty screen.
 *
 * ONE FLOOR, ONE BUILDER, so the two sides cannot disagree: this uses
 * `buildMatchPairs` and `MIN_MATCH_PAIRS`, exactly as ./section does for the
 * card on /games. If the lesson offers the link, /games/words builds the same
 * board from the same words.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { buildMatchPairs } from "@learn/components/games/words";
import type { MatchBoard } from "@learn/components/games/words";
import { glossary } from "./gloss";
import { MIN_MATCH_PAIRS } from "./section";

/** The one game a lesson can hand its own words to. */
export const WORD_GAME_PATH = "/learn/games/words";

/** Which lesson the round belongs to, as /games/words reads it. */
export const LESSON_PARAM = "lesson";

export function lessonGameHref(slug: string): string {
  return `${WORD_GAME_PATH}?${LESSON_PARAM}=${encodeURIComponent(slug)}`;
}

/**
 * A board built from `lemmas`, or undefined when there is not enough to play.
 *
 * Undefined rather than a short board: below `MIN_MATCH_PAIRS` a matching game
 * is a reveal, which ./section argues at length and which is also why the
 * lesson must be able to ask before it offers a link. A word the glossary
 * cannot place confidently is skipped and counted by the builder, never shown
 * with its best guess.
 *
 * Pass the lemmas the learner actually KNOWS. A board of words nobody taught
 * them is not practice, and `knownLemmasIn` in src/components/lesson/progress
 * is where the lesson side draws that line.
 */
export function lessonWordBoard(
  lemmas: readonly string[],
  learning: LanguageCode,
  help: LanguageCode,
): MatchBoard | undefined {
  const glossOf = glossary();
  if (!glossOf) return undefined;
  const board = buildMatchPairs(lemmas, learning, help, glossOf);
  return board.pairs.length >= MIN_MATCH_PAIRS ? board : undefined;
}
