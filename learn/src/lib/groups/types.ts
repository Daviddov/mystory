/**
 * The shapes this module emits and reads. Local to src/lib/groups on purpose.
 *
 * NOT a redefinition of anything in src/lib/types.ts — nothing there models a
 * thematic group. `GroupWord.lemma` is the shared `Lemma`, imported, never
 * re-declared. If these types ever need to be seen by another module they
 * belong in the contract; see the report that shipped with this folder.
 */
import type { Lemma } from "@learn/lib/types";
import type { LanguageCode } from "@learn/lib/lang";

/**
 * The stable ids. A group's id is part of the learner's saved progress, so
 * these strings never change meaning: add a new one rather than repurposing an
 * old one. The usefulness order lives in ./themes, not here.
 */
export type ThemeId =
  | "pronouns"
  | "core-verbs"
  | "question-words"
  | "social"
  | "family"
  | "food"
  | "body"
  | "home"
  | "place"
  | "describe"
  | "animals"
  | "colours"
  | "numbers"
  | "time"
  | "nature"
  | "feelings"
  | "clothes"
  | "objects"
  | "core";

/**
 * How a group's membership was decided. Printed in the build log and carried
 * into the artifact so no screen can present a hand-written list as a
 * measurement.
 *
 * - `curated`   — a human wrote the word list. The corpus decided only which
 *                 of those words survive and in what order.
 * - `frequency` — the corpus decided the membership: the commonest words that
 *                 are neither function words nor already in a curated group.
 */
export type GroupMethod = "curated" | "frequency";

/** One word of one group. */
export interface GroupWord {
  /** The form the learner studies and the screen shows. */
  word: string;
  /**
   * The key the knowledge layer stores and coverage counts, i.e.
   * `normalize(word)`. Equal to `word` for most words and for every language
   * with no normalizer; where it differs the prefix heuristic has eaten a real
   * letter (לחם -> חם) and `lemmaDiffers` says so.
   */
  lemma: Lemma;
  /** True when `lemma !== word`. See the note on `lemma`. */
  lemmaDiffers?: boolean;
  /** Occurrences across the whole corpus, summed over `forms`. */
  count: number;
  /** How many books it appears in. The spread, not the raw count. */
  bookCount: number;
  /** The ids of those books, sorted. */
  books: string[];
  /**
   * The surface forms counted towards `count`: the word itself plus any
   * attachable-prefix variant of it the corpus actually contains, using the
   * prefix list in src/lib/lang. Sorted, `word` first.
   */
  forms: string[];
  /**
   * DIAGNOSTIC, Arabic only, never a translation. The Hebrew word that most
   * often shares a page with this one, by Dice coefficient over page sets.
   * Every Arabic page in this corpus is a translation of a Hebrew page, so a
   * high score usually means the two words correspond — and sometimes means
   * only that both are common. Not fit to show a learner.
   */
  alignedHe?: { word: string; dice: number };
}

/** One thematic group of one language. */
export interface WordGroup {
  id: ThemeId;
  /** English, for logs and an English-speaking UI. */
  name: string;
  /** The group's name in the language being learned. */
  nativeName: string;
  /** 1 = taught first. Dense and unique within a language. */
  order: number;
  method: GroupMethod;
  /** Ordered by corpus frequency within the group, commonest first. */
  words: GroupWord[];
}

/** What scripts/build-groups.ts writes to ./data/<lang>.json. */
export interface GroupsFile {
  language: LanguageCode;
  /** ISO date, no clock time: the artifact should be byte-stable per corpus. */
  builtOn: string;
  corpus: {
    /** Books that contributed any text in this language. */
    books: number;
    runningWords: number;
    /** Distinct surface forms, marks stripped. */
    forms: number;
  };
  /**
   * A copy of FUNCTION_WORDS[lang] as of the build, so the artifact records
   * what was excluded. The live list is the TypeScript one in
   * ./function-words — pure, and safe in a client bundle.
   */
  functionWords: string[];
  groups: WordGroup[];
}
