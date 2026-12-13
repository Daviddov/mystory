/**
 * PUBLIC API of the word-groups module. Everyone else imports only what is
 * listed here.
 *
 * WHAT THIS MODULE IS FOR. The corpus frequency list is the wrong order to
 * teach in. Measured on the Hebrew corpus of this project, the first thirty
 * surface forms are almost all function words — את, של, לא, על — so a learner
 * working down that list meets twenty words of grammar before one noun they
 * can picture, and the same is true of Arabic (في, من, أن, على) and English
 * (the, and, a, to). This module supplies the other order: words grouped by
 * meaning, groups ordered by what lets a learner build a sentence soonest,
 * and the glue excluded from the flashcards and left to be learned where it
 * is actually learned, in the reading.
 *
 * SERVER ONLY, except where noted. `listGroups`, `groupWords` and `corpusOf`
 * reach the prebuilt artifacts in ./data through ./load, which reads them with
 * `node:fs` — call those from a server component, a server action or a script
 * and pass the result to the client. Run `npm run groups:build` to produce the
 * artifacts.
 *
 * PURE, and safe in a client bundle, but NOT through this file, which pulls in
 * ./load and therefore `server-only`. Import these two from their own modules:
 *
 *   import { isFunctionWord, FUNCTION_WORDS } from "@learn/lib/groups/function-words";
 *   import { THEMES, STAGE_SIZE, stages } from "@learn/lib/groups/themes";
 *
 * HOW MUCH OF THIS IS MEASURED. The themes, their order and their membership
 * are hand-written; the corpus decides which seeds survive, how the words
 * inside a group are ordered, and the whole of the `core` group. See the top
 * of ./build, which keeps that accounting, and `WordGroup.method`, which
 * carries it into the data so no screen can present a curated list as a
 * measurement.
 */
import type { LanguageCode } from "@learn/lib/lang";

import { groupsFile } from "./load";
import { STAGE_SIZE } from "./themes";
import type { GroupWord, GroupsFile, ThemeId, WordGroup } from "./types";

export type { GroupMethod, GroupWord, GroupsFile, ThemeId, WordGroup } from "./types";

/** Hand-written per language; see ./function-words for what the line is. */
export { FUNCTION_WORDS, isFunctionWord, withoutFunctionWords } from "./function-words";

/** The theme catalogue, the teaching order, and stage chunking. Pure. */
export { STAGE_SIZE } from "./themes";
export { THEMES, stages, themeById, themeOrder } from "./themes";
export type { Theme } from "./themes";

/** A group without its words: enough for a menu. */
export interface GroupSummary {
  id: ThemeId;
  name: string;
  nativeName: string;
  order: number;
  method: WordGroup["method"];
  /** Words in the group, after corpus admission. */
  wordCount: number;
  /** How many stages of STAGE_SIZE the group breaks into. */
  stageCount: number;
}

/**
 * Every group for a language, in teaching order: earliest first. Empty groups
 * are omitted — a theme whose seeds the corpus did not contain is not a lesson.
 */
export function listGroups(language: LanguageCode): GroupSummary[] {
  return groupsFile(language)
    .groups.filter((group) => group.words.length > 0)
    .map((group) => ({
      id: group.id,
      name: group.name,
      nativeName: group.nativeName,
      order: group.order,
      method: group.method,
      wordCount: group.words.length,
      stageCount: Math.ceil(group.words.length / STAGE_SIZE),
    }))
    .sort((a, b) => a.order - b.order);
}

/**
 * One group's words, commonest in the corpus first — so the first stage of a
 * group is the words of that theme the library actually uses. `undefined`
 * where the language has no such group, which a caller should treat as "not a
 * lesson", not as an error.
 */
export function groupWords(language: LanguageCode, id: ThemeId): GroupWord[] | undefined {
  const group = groupsFile(language).groups.find((candidate) => candidate.id === id);
  // Copied, so a caller cannot reorder or truncate the memoized artifact.
  return group ? [...group.words] : undefined;
}

/** Every group word of a language in teaching order, groups then frequency. */
export function teachingOrder(language: LanguageCode): GroupWord[] {
  return groupsFile(language)
    .groups.slice()
    .sort((a, b) => a.order - b.order)
    .flatMap((group) => group.words);
}

/** What the artifact was built from. For diagnostics and the about screen. */
export function corpusOf(language: LanguageCode): GroupsFile["corpus"] {
  return groupsFile(language).corpus;
}
