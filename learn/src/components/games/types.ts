/**
 * PRESENTATION types for the games module only.
 *
 * Nothing here redefines anything from `@learn/lib/types` or `@learn/lib/lang` — these
 * are the shapes the game screens need in order to RENDER, composed of
 * contract types. The learn module already uses the same arrangement for
 * `WordGloss` / `ReviewExample` (src/components/learn/types.ts).
 *
 * Three groups describe data the shared contract has no API for:
 *
 *  - `GlossCandidate` / `GlossOf` is the glossary API the word-level games are
 *    written against. It is NOT implemented here and `src/lib/gloss` is not
 *    imported: src/app/games/gloss.ts is the single seam. Architecture gap 12.
 *  - `SentenceClip` is a start/end pair for a WHOLE sentence inside page
 *    audio. The contract models only `WordTiming`, which carries a `word` and
 *    is per word, so it cannot say "this sentence runs 4.2s to 7.9s".
 *  - `PicturePage` needs `Page.imageAlt`, which is in the contract but which
 *    `src/lib/data` never selects (see the module report).
 *
 * If any of them lands in the contract, these should move there.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { Lemma } from "@learn/lib/types";

// --------------------------------------------------------------------------
// The games section
// --------------------------------------------------------------------------

export type GameId = "hear" | "cloze" | "pictures" | "race" | "listen" | "words";

/** The games a learner who cannot read yet can play: pictures and sound only. */
export const NO_READING_GAMES: readonly GameId[] = ["hear"];

/**
 * "שמעו ובחרו ציור": one lesson word, said aloud, and four pictures. The
 * word and its transliteration are shown only after the answer.
 */
export interface HearOption {
  id: string;
  image: string;
  imageAlt?: string;
  correct: boolean;
}

export interface HearItem {
  id: string;
  /** For a lesson's practice step, which records the answers by lemma. */
  lemma?: string;
  /** The word as running text spells it: what is said. */
  word: string;
  /** With its reading marks, for showing after the answer. */
  marked?: string;
  translit?: string;
  /** The meaning in the learner's own language, shown after the answer. */
  meaning?: string;
  options: HearOption[];
}

/** Items in one round of the hearing game. */
export const HEAR_MAX_ITEMS = 8;

/**
 * Why a game cannot be played yet, in the learner's own words. A card is never
 * shown as though it worked: a waiting card states the reason and offers no
 * action, because a dead-end button is worse than an honest sentence.
 */
export interface GameWaiting {
  reason: string;
}

/**
 * `note`, on a live game, says where today's round comes from when that is not
 * what the card's one line promises — e.g. a cloze built from a lesson's
 * stories because no book has been read yet. Shown on the card and the game.
 */
export type GameStatus = { live: true; note?: string } | { live: false; waiting: GameWaiting };

/** A card in the list: name, one line, an icon, and where it goes. */
export interface GameEntry {
  id: GameId;
  name: string;
  /** One line — what the learner will be doing, not a tagline. */
  line: string;
  href: string;
  status: GameStatus;
}

// --------------------------------------------------------------------------
// Shared item shapes
// --------------------------------------------------------------------------

/**
 * One answer button. `correct` is ground truth taken from the corpus — the
 * word that was actually removed from the sentence, the page the picture
 * actually belongs to — never a judgement this module made up.
 */
export interface Choice {
  text: string;
  correct: boolean;
  /**
   * A second, smaller line under `text`. The only thing ever put here is a
   * `PageText.translit` that the corpus already carries for THIS text — the
   * Hebrew-letter transliteration of an Arabic sentence, for a learner who
   * cannot read the script yet. It is scaffolding beside the real text, never
   * instead of it, and it is never generated: a transliteration this module
   * invented would be a wrong answer wearing the right answer's clothes.
   */
  hint?: string;
}

/** Where a piece of text or a picture came from. */
export interface GameSource {
  bookSlug: string;
  bookTitle: string;
  /** 0-based, as `Page.index`. Displayed +1. */
  pageIndex: number;
}

/** A start/end pair in seconds, for a whole sentence. See the header. */
export interface SentenceClip {
  start: number;
  end: number;
}

// --------------------------------------------------------------------------
// 1. Cloze — "השלימו את המשפט". Text only; live as soon as one book is read.
// --------------------------------------------------------------------------

/**
 * A sentence the learner has already read, ready to have a word taken out.
 *
 * `text` is ONE display variant, already chosen for this learner: pointed when
 * the language has optional marks (`LanguageRules.fade`), the page carried
 * them, and `nikudLevel` is not "none" — otherwise plain. Fixing the variant
 * before the item is built is what keeps the blank, the answer and every
 * distractor spelled the same way; a pointed sentence over unpointed buttons
 * gives the answer away for free.
 */
export interface ClozeSentence {
  text: string;
  lang: LanguageCode;
  source: GameSource;
  /**
   * Lemmas the learner has a word state for, spelled as they appear in `text`.
   * Used to prefer a word worth practising and to attach `ClozeItem.lemma`, so
   * the round can be scheduled. A word absent from this set is still blankable;
   * it is simply not written back.
   */
  practice?: ReadonlySet<string>;
}

export interface ClozeItem {
  /** Stable across server and client: every shuffle is seeded from it. */
  id: string;
  lang: LanguageCode;
  /** The sentence with the answer still in it. The UI blanks it visually. */
  sentence: string;
  /** The word taken out, exactly as spelled in `sentence`. */
  answer: string;
  /** Char offset of `answer` in `sentence`. */
  offset: number;
  /** Shuffled on the server, so hydration cannot reorder it. */
  choices: readonly Choice[];
  /** Set only where the answer is exactly a lemma the learner has a state for.
   *  Absent means the item is not written to `learner_words`. */
  lemma?: Lemma;
  source: GameSource;
}

/** One answered cloze item, as the round hands it back for scheduling. */
export interface ClozeResult {
  lemma: Lemma;
  correct: boolean;
}

// --------------------------------------------------------------------------
// 2 + 3. Pictures — matching and the thirty-second race.
// --------------------------------------------------------------------------

/**
 * One page that can carry a picture item: its text, and the illustration that
 * goes with it.
 *
 * A picture conveys meaning with no detour through a translation, which is why
 * these two games need neither the glossary nor narration.
 *
 * `image` is ready for `src`: the data layer has already put every stored path
 * through `mediaUrl()` (src/lib/data/map.ts), so it is an app URL served by
 * src/app/media/[...path], which refuses anything that is not a published
 * book's file.
 *
 * `imageAlt` IS REQUIRED HERE, and that is the distinctiveness rule in the
 * type system. This module refuses to judge whether a picture is distinctive —
 * there is no size, no palette and no tag in the data — so it used to filter
 * answer options on "the caption has at least three words", which lets a plain
 * background or a page of lettering become one of four things to choose
 * between. `Page.imageAlt` is the one real signal the corpus carries: a page
 * somebody troubled to describe is a page whose illustration shows something
 * describable, and the same string is the option button's accessible name.
 * A picture with no description may still illustrate a word in a LESSON, where
 * it sits beside the word and its meaning; it may not be an answer here.
 * It is still never substituted: the description is the corpus's own or the
 * page is not used.
 */
export interface PicturePage {
  /** `${bookId}:${pageIndex}`. */
  id: string;
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  pageIndex: number;
  /** The book's language — of `text` and of `imageAlt`. */
  lang: LanguageCode;
  /** The page's text, display variant already chosen as for `ClozeSentence`. */
  text: string;
  image: string;
  /** The corpus's own description of the illustration. Required: see above. */
  imageAlt: string;
}

/** One picture on offer. */
export interface PictureOption {
  /** The page it came from: `${bookId}:${pageIndex}`. */
  id: string;
  image: string;
  /** The page's own description. Never invented, and never absent here. */
  imageAlt: string;
  /**
   * The language of `text`, which is the language being learned.
   *
   * NOT the language of `imageAlt`: the corpus's descriptions are written by
   * whoever made the book and on this library are frequently English on a
   * Hebrew book, so the component asks `scriptOf(imageAlt)` what to put in the
   * image's own `lang`. Marking an English sentence as Hebrew makes a screen
   * reader pronounce it with the wrong voice.
   */
  lang: LanguageCode;
  correct: boolean;
}

/** Read a sentence, pick the picture it describes. */
export interface PicturePickItem {
  id: string;
  lang: LanguageCode;
  text: string;
  /** Shuffled on the server. Exactly one option is correct. */
  options: readonly PictureOption[];
  source: GameSource;
}

/** Look at a picture, pick the sentence that goes with it. */
export interface SentencePickItem {
  id: string;
  /** The picture being asked about. */
  picture: Omit<PictureOption, "correct">;
  /** Language of the sentences on offer. */
  lang: LanguageCode;
  choices: readonly Choice[];
  source: GameSource;
}

// --------------------------------------------------------------------------
// 4. Listen — "שמעו משפט ובחרו תרגום". UI ready; waiting on data.
// --------------------------------------------------------------------------

/**
 * One heard sentence and its translations. Needs two things the data layer
 * does not supply yet: `Page.translations` is in the contract but nothing
 * fills it (architecture gap 3), and few pages carry audio in the first place.
 *
 * `audio` absent is not a broken item: the game says the narration has not
 * been recorded and offers the sentence to read instead. `help` must differ
 * from `lang`, or the item is not an item.
 */
export interface ListenItem {
  id: string;
  lang: LanguageCode;
  sentence: string;
  /** Page audio, already an app URL. Absent on most pages today. */
  audio?: string;
  /** Where this sentence sits inside `audio`. Absent = play the whole page. */
  clip?: SentenceClip;
  /**
   * The language the OPTIONS are written in: the language the learner reads
   * the app in. It used to be `HelpLanguage` ("en" | "ar"), the parallel-text
   * key, which cannot express a Hebrew-speaking learner choosing between
   * Hebrew sentences — the commonest learner this product has.
   */
  help: LanguageCode;
  choices: readonly Choice[];
  source: GameSource;
}

// --------------------------------------------------------------------------
// 5. Word-level matching. Needs the glossary; no longer gates the section.
// --------------------------------------------------------------------------

/**
 * One candidate meaning from the glossary, ranked: most likely first.
 *
 * `confidence` is the glossary's own 0..1 score. An item is built only from
 * candidates at or above GLOSS_MIN_CONFIDENCE; below it the word is skipped,
 * because showing a shaky gloss as the right answer teaches something false.
 */
export interface GlossCandidate {
  text: string;
  confidence: number;
}

/**
 * The glossary lookup these games are written against and do not implement:
 * `glossOf(word, from, to)`, ranked candidates or `undefined`.
 */
export type GlossOf = (
  word: string,
  from: LanguageCode,
  to: LanguageCode,
) => readonly GlossCandidate[] | undefined;

/** Below this the word is skipped rather than guessed at. */
export const GLOSS_MIN_CONFIDENCE = 0.6;

/** What one finished matching board says about a word. */
export interface WordMatchResult {
  lemma: string;
  /**
   * Matched on the first try. A pair reached after a wrong attempt is a
   * miss; the LAST remaining pair is neither, because by then it can only
   * go one way, and is left out of the results entirely.
   */
  correct: boolean;
}

/** One row of a word-level matching board. */
export interface MatchPair {
  id: string;
  /** The word in the language being learned. */
  word: string;
  /**
   * The key in `learner_words`. Carried explicitly rather than inferred
   * from `word`, because a round reports back into the schedule and a
   * mis-keyed lemma would credit the learner with a word they never saw.
   */
  lemma: string;
  lang: LanguageCode;
  /** Its meaning, in `help`. */
  gloss: string;
  /** The language the learner reads the app in. See `ListenItem.help`. */
  help: LanguageCode;
}

// --------------------------------------------------------------------------
// Sizes. Every one of them is per round; none is a habit mechanic.
// --------------------------------------------------------------------------

/** Answers per multiple-choice item, the right one included. */
export const CHOICES = 4;

/** A cloze round. Minutes, not a shift — the review screen allows 12. */
export const CLOZE_MAX_ITEMS = 10;

/** Items on one picture board. */
export const PICTURE_MAX_ITEMS = 8;

/** Pairs on one word-level matching board. More stops being a board. */
export const MATCH_PAIRS = 6;

/**
 * The race is thirty seconds long. That clock lives inside one round and dies
 * with it: it is the game, not a daily goal. No streak, no points balance, no
 * league — see the product decisions in docs/ARCHITECTURE.md.
 */
export const RACE_SECONDS = 30;

/** Items prepared for a race. Nobody answers forty in half a minute. */
export const RACE_MAX_ITEMS = 24;
