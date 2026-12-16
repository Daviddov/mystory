/**
 * The games section's catalogue: which games there are, in which order, and
 * where each one lives.
 *
 * WHAT MOVED OUT. The name and the one line under it used to be Hebrew
 * literals in this file. They are content the learner reads, so they belong in
 * the labels table with every other string the section says — a learner who
 * chose English got "השלימו את המשפט" on an English screen. `./labels` owns
 * the words now; this file owns the list and the routes.
 *
 * The STATUS is not here either: whether a game can be played is a fact about
 * today's data and is computed per request from the material (see
 * src/app/games/material.ts).
 */
import type { LanguageCode } from "@learn/lib/lang";
import { gameLabelsFor } from "./labels";
import type { GameEntry, GameId, GameStatus } from "./types";

export const GAME_HREF: Readonly<Record<GameId, string>> = {
  hear: "/learn/games/hear",
  pictures: "/learn/games/pictures",
  cloze: "/learn/games/cloze",
  race: "/learn/games/race",
  listen: "/learn/games/listen",
  words: "/learn/games/words",
};

/** The order the cards are shown in: what works best, first. */
export const GAME_ORDER: readonly GameId[] = ["hear", "pictures", "cloze", "race", "listen", "words"];

export function gameEntry(id: GameId, status: GameStatus, uiLanguage: LanguageCode): GameEntry {
  const labels = gameLabelsFor(uiLanguage);
  return { id, name: labels.name[id], line: labels.line[id], href: GAME_HREF[id], status };
}

export function gameEntries(
  statuses: Readonly<Record<GameId, GameStatus>>,
  uiLanguage: LanguageCode,
): GameEntry[] {
  return GAME_ORDER.map((id) => gameEntry(id, statuses[id], uiLanguage));
}
