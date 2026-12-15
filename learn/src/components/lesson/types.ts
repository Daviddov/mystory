/**
 * PRESENTATION types for the lesson module only.
 *
 * Nothing here redefines anything from `@learn/lib/types`. These are the shapes the
 * lesson SHELL needs in order to render, and they are built out of contract
 * types (`Lemma`, `WordTiming`, `NikudLevel`) and out of the language registry
 * (`LanguageCode`). They live here, and not in the contract, because the
 * contract has no API for lesson content yet — see the module report.
 *
 * WHAT IS CONTENT AND WHAT IS STRUCTURE
 * -------------------------------------
 * Everything in this file is structure: the five modes, the meaning groups, the
 * stage size, the fields a word row can show. None of it names a single word of
 * Hebrew, Arabic or English vocabulary. The words themselves arrive as props
 * from the word-group module; `Lesson` is the shape that module has to produce.
 *
 * LANGUAGE NEUTRALITY
 * -------------------
 * A lesson carries two languages and never assumes either: `targetLanguage` is
 * what it teaches, `uiLanguage` is what the learner reads the app in. Direction,
 * the word pattern and whether reading marks exist all come from
 * `rulesFor(code)` in `@learn/lib/lang`. No component in this folder contains the
 * string "rtl" or a letter range.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { THEMES } from "@learn/lib/groups/themes";
import type { ThemeId } from "@learn/lib/groups/types";
import type { Lemma, NikudLevel, WordTiming } from "@learn/lib/types";

// --------------------------------------------------------------------------
// The five modes
// --------------------------------------------------------------------------

/**
 * The five things a learner can do inside one lesson, in the order they are
 * shown. Each one carries its own `done/total` counter, so the learner sees at
 * a glance where they are in each of the five rather than in "the lesson".
 *
 * `speak` is "דיבור והגייה" — speaking and pronunciation. It is listed last
 * because it is the only mode that asks the learner to make a sound.
 */
export const LESSON_MODES = ["learn", "words", "practice", "test", "speak"] as const;

export type LessonModeId = (typeof LESSON_MODES)[number];

export function isLessonModeId(value: string): value is LessonModeId {
  return (LESSON_MODES as readonly string[]).includes(value);
}

// --------------------------------------------------------------------------
// Meaning groups and stages
// --------------------------------------------------------------------------

/**
 * The meaning groups a lesson's words are split by: THE NINETEEN THEMES of
 * `src/lib/groups/themes.ts`, in that file's order, taken from it rather than
 * restated here.
 *
 * GROUPED BY MEANING, NOT BY FREQUENCY. The rest of this product ranks words by
 * corpus frequency, which is the right order for opening a book and the wrong
 * order for a first lesson: frequency interleaves a pronoun, a verb and a
 * preposition in one breath. A stage of eight pronouns is one idea; a stage of
 * the eight commonest words is eight.
 *
 * WHY THE SHELL WIDENED RATHER THAN THE THEMES COLLAPSING. This list used to
 * hold six ids of its own — pronouns, prepositions, questions, family, verbs,
 * other — which is a guess at what a course is made of. The nineteen are not a
 * guess: a person wrote the word lists and ordered them by what lets a learner
 * build a sentence soonest, and that ordering IS the product. Six buckets
 * would have had to melt "food", "body", "home", "animals", "colours",
 * "numbers", "time", "nature", "feelings", "clothes" and "objects" into
 * "other", which is the same as throwing the ordering away. So the shell took
 * the content module's vocabulary instead, and `WordGroupId` is `ThemeId`:
 * ONE list, in one file, that cannot drift.
 *
 * `order` still belongs to the themes file — a group's position in the course
 * is a judgement about teaching, not about screens — and `planStages` emits
 * groups in this array's order, which is that order.
 */
export const WORD_GROUPS: readonly ThemeId[] = THEMES.map((theme) => theme.id);

export type WordGroupId = ThemeId;

export function isWordGroupId(value: string): value is WordGroupId {
  return (WORD_GROUPS as readonly string[]).includes(value);
}

/** A stage is one idea's worth of words. Below this it is not worth a screen. */
export const STAGE_MIN_WORDS = 7;

/**
 * And above this it is not one sitting. Seven or eight is the whole range: the
 * competitor's stages are that size, and it is also about where a first
 * encounter with new vocabulary stops sticking.
 */
export const STAGE_MAX_WORDS = 8;

// --------------------------------------------------------------------------
// One word, as a row
// --------------------------------------------------------------------------

/**
 * Audio for one word. `span` plays that word out of a longer recording — the
 * case rule 4 of the architecture doc cares about, where a tap costs nothing
 * because the narration already exists. Without a `span` the whole of `src` is
 * one word.
 *
 * A word with no `audio` at all still gets an audio button: the row falls back
 * to `POST /api/say`, exactly as the reading view does.
 */
export interface LessonWordAudio {
  src: string;
  span?: WordTiming;
}

/**
 * An illustration out of the corpus, standing in for the meaning.
 *
 * WHY THIS IS THE STRONGEST FIELD ON THE ROW. 6,373 of the corpus's 6,426
 * pages carry an illustration. A picture gives a concrete noun its meaning with
 * no detour through the learner's first language at all — the Arabic form lands
 * on the thing, not on a Hebrew word that then lands on the thing — and it is
 * the one asset a text-only competitor structurally cannot copy. So where a
 * word has a picture the teaching screens show the picture FIRST and the gloss
 * second, and a word with a picture needs no gloss at all.
 *
 * `alt` is the corpus's own `imageAlt`, present on 2,430 pages. Absent means
 * the image is rendered decorative rather than described by a sentence nobody
 * wrote — the same rule `Page.imageAlt` states in the contract.
 */
export interface LessonWordPicture {
  /** Already a URL: the content module resolves the stored path. */
  src: string;
  alt?: string;
  /** Which book it came from. For attribution and for picking distractors. */
  bookId: string;
}

/**
 * One row of a stage.
 *
 * The row shows, across one line: what the word means on one side — a picture
 * where there is one, a gloss in the learner's own language where there is one,
 * and both where both exist — the target word on the other, and an audio
 * button. `note` is the only extra and it is deliberately one line, placed
 * under the word it is about: a feature gets explained where it is met, not in
 * a grammar page elsewhere.
 */
export interface LessonWord {
  /**
   * Stable key for React and for progress. The word-group module's own id; the
   * lemma is a fine value when it has nothing better.
   */
  id: string;
  /** The contract's normalized form. What `putWordStates` is keyed by. */
  lemma: Lemma;
  /**
   * The word in the TARGET language, unmarked: what it looks like in running
   * text. Always present.
   */
  target: string;
  /**
   * The same word carrying its reading marks — Hebrew nikud, Arabic tashkīl.
   * Absent where the source has none, and absent for a language whose
   * `rulesFor(code).marks` is undefined. The row never invents marks and never
   * tests for them itself: it asks the language registry.
   */
  targetMarked?: string;
  /**
   * The meaning, written in the learner's own language.
   *
   * OPTIONAL, AND THE INVARIANT THAT REPLACES "REQUIRED". It used to be
   * required, which forced the content module to produce a string for every
   * word it shipped — and the only strings available for some words would have
   * been invented ones. A word is now allowed to arrive with a `picture` and no
   * `meaning`, which is the honest shape for a concrete noun whose gloss the
   * glossary cannot establish.
   *
   * THE SOURCE GUARANTEES `meaning || picture`. A row with neither says nothing
   * about the word and must never be built; `src/lib/lessons` drops those words
   * rather than shipping them, and the components fall back to the
   * "no translation" label in the learner's own language rather than to a blank
   * line, so a bug shows up as a visible, named gap.
   */
  meaning?: string;
  /** See `LessonWordPicture`. Preferred over `meaning` when both are present. */
  picture?: LessonWordPicture;
  /**
   * A read-aloud aid in a script the learner already has. For Arabic this is
   * the Hebrew-letter transliteration of docs/ARABIC-SPOKEN.md; the
   * transliteration module owns producing it. Absent is normal.
   */
  translit?: string;
  /**
   * ONE line, under the word: the feature this particular word needs explained
   * — a gender, an attached pronoun, a sound the learner's own script lacks.
   * Most words have none, and a word that needs a paragraph does not belong in
   * a stage.
   */
  note?: string;
  audio?: LessonWordAudio;
  /**
   * `WordState.strength` for this lemma, 0..MAX_STRENGTH, when the caller has
   * it. Drives the "already known" mark on the row and the honest part of the
   * progress counters. Absent means "we have no record", which renders as not
   * yet known rather than as an error.
   */
  strength?: number;
  /**
   * The word appears in the lesson's opening story. Such words come first in
   * the lesson, so the review right after the story reviews the story.
   */
  inStory?: true;
}

/** 7-8 words that mean related things. The unit a learner actually finishes. */
export interface LessonStage {
  id: string;
  /** Which meaning group this stage belongs to. */
  group: WordGroupId;
  /**
   * The stage's own heading, in the learner's own language. Absent falls back
   * to the group's label from `./labels`, which is the normal case: a group
   * split into three stages does not need three names.
   */
  title?: string;
  words: LessonWord[];
}

/**
 * A named unit of teaching: "שיעור 1 — האותיות ומילים חשובות".
 *
 * THIS IS THE PROP SHAPE the word-group module has to produce. Nothing in this
 * folder fetches it; see `src/app/lesson/content.ts` for the seam.
 */
export interface Lesson {
  slug: string;
  /** 1-based position in the course, for "שיעור 1". */
  number: number;
  /** The full written name, including the number if the name carries one. */
  title: string;
  /** One line under the title. */
  lede?: string;
  /** The language this lesson teaches. Decides the words' direction and marks. */
  targetLanguage: LanguageCode;
  /** The language the learner reads the app in. Decides the chrome's direction. */
  uiLanguage: LanguageCode;
  /**
   * The learner's nikud/tashkīl level, which follows the learner and never the
   * lesson (architecture rule 3). It decides whether marks are shown in the
   * modes that TEST recognition; the modes that TEACH a word always show them,
   * because pronouncing the word is the point.
   */
  nikudLevel: NikudLevel;
  /** In teaching order, grouped by meaning. */
  stages: LessonStage[];
  /** The story the lesson opens with, when the library or ./tales has one. */
  story?: LessonStorySummary;
}

/**
 * Enough of a lesson to list it without loading its words.
 *
 * `lemmas` and `wordsKnown` are what turn the index from a wall of identical
 * cards into a map. The list used to carry a stage count and a word count and
 * nothing else, so lesson 1 and lesson 19 read exactly alike and a returning
 * learner had no way to see where they had been — the competitor's equivalent
 * screen was measured as its worst for precisely that reason.
 *
 * They are kept apart because they come from different places and have
 * different failure modes. `lemmas` is CONTENT: the lesson's words, named by
 * the normalized form `learner_words` is keyed on, which is the one thing a
 * listing needs in order to count known words without loading every stage.
 * `wordsKnown` is LEARNER DATA, stamped on by the shell exactly as
 * `LessonWord.strength` is — and it is OPTIONAL on purpose: absent means we
 * could not read the learner's words, and the card then shows no progress at
 * all. A zero would say "you know none of these", which is a different claim
 * and one we cannot support when the store did not answer.
 */
export interface LessonOutline {
  slug: string;
  number: number;
  title: string;
  lede?: string;
  stageCount: number;
  wordCount: number;
  /** The lesson's words, as `learner_words` keys them. */
  lemmas: readonly Lemma[];
  /** Of `lemmas`, how many the learner knows. Absent = we do not know. */
  wordsKnown?: number;
  /** The title of the story the lesson opens with, for the lesson card. */
  storyTitle?: string;
}

// --------------------------------------------------------------------------
// Progress
// --------------------------------------------------------------------------

/** The `done/total` every mode and every stage shows. */
export interface ModeProgress {
  done: number;
  total: number;
}

export type LessonModeProgress = Readonly<Record<LessonModeId, ModeProgress>>;

/** Where "המשך" goes. */
export interface ResumePoint {
  mode: LessonModeId;
  /** Absent means the mode's first stage. */
  stageId?: string;
}

/**
 * What the learner has finished, per mode, per stage.
 *
 * CONTRACT GAP. There is no store for this. `learner_words` holds a strength
 * per lemma, which honestly answers "how many of this stage's words does the
 * learner know" — and that is all `learn` and `words` need. It cannot answer
 * "did they finish the test", because a passed test and a word known from
 * somewhere else are the same row. So this record is an INPUT to the shell, and
 * `lessonModeProgress` derives what it can from word strengths and takes the
 * rest from here. See the module report.
 *
 * `stages[mode][stageId]` is a count of finished items within that stage, never
 * a ratio: the total comes from the stage's own word count, so a stage that
 * gains a word does not make an old count look complete.
 */
export interface LessonProgressRecord {
  stages: Partial<Record<LessonModeId, Readonly<Record<string, number>>>>;
  /** Where the learner actually stopped. Absent and the shell infers it. */
  resume?: ResumePoint;
}

/**
 * The visible progress element — and the ONLY one.
 *
 * It counts learning: words that moved from unknown to known, stages finished,
 * books opened. It does not count days, logins or answers. There is no streak,
 * no points, no league and no daily goal here, and the omission is a product
 * decision, not an unbuilt feature (docs/ARCHITECTURE.md, "Product decisions
 * already made").
 */
export interface LearningTally {
  /** Words in this lesson at or above `KNOWN_THRESHOLD`. */
  wordsKnown: number;
  wordsTotal: number;
  /** Stages where every word is known. */
  stagesDone: number;
  stagesTotal: number;
  /**
   * Books the learner has opened, from `learner_books`. Absent when the caller
   * did not load it — the element then shows two counts instead of three rather
   * than showing a zero it cannot stand behind.
   */
  booksOpened?: number;
}

// --------------------------------------------------------------------------
// What a finished stage reports back
// --------------------------------------------------------------------------

/**
 * The outcome of one stage, handed to the server action that persists it.
 *
 * The three lists are kept apart because the contract treats them differently
 * and conflating them would inflate coverage. `met` is a word the learner was
 * SHOWN: strength rises to `KNOWN_THRESHOLD` ("pre-taught") and no higher,
 * exactly as the pre-teach lesson does. `recalled` and `missed` are answers,
 * and only those go through `review(state, correct)` — nothing in this folder
 * computes a strength or a due date itself.
 *
 * A mode that teaches fills `met`. A mode that asks fills `recalled`/`missed`.
 * The speaking mode fills `met`, because we do not listen to the recording and
 * so have no grounds to call it a recall.
 */
export interface StageResult {
  stageId: string;
  mode: LessonModeId;
  met: Lemma[];
  recalled: Lemma[];
  missed: Lemma[];
}

/** Persists a `StageResult`. A server action, supplied by the page. */
export type FinishStage = (result: StageResult) => Promise<void> | void;

// --------------------------------------------------------------------------
// The opening story
// --------------------------------------------------------------------------

/**
 * What a lesson screen needs to know about the lesson's opening story. Either
 * a library book (read in the study reader) or a written lesson story (shown
 * by /learn/lesson/<slug>/story). `src/lib/lessons/story.ts` chooses it.
 */
export interface LessonStorySummary {
  kind: "book" | "tale";
  title: string;
  /** The library book's slug, for `kind: "book"`. */
  bookSlug?: string;
  bookId?: string;
  /** A picture for the story card, as a URL. */
  image?: string;
  /** The lesson words (`LessonWord.target`) the story uses. */
  words: string[];
}
