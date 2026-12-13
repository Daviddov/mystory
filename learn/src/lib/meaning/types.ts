/**
 * The shapes of the meaning artifacts. Local to src/lib/meaning on purpose.
 *
 * Nothing here redefines a contract type. `Lemma` is imported where it is
 * needed; `LanguageCode` comes from the registry. If another module ever has
 * to name these they belong in src/lib/types.ts — say so rather than copying.
 */
import type { LanguageCode } from "@learn/lib/lang";

/**
 * HOW a meaning was established. Carried into the artifact and into every
 * screen's data so nothing can present a weaker source as a stronger one, and
 * so the build's own report can be reproduced from the shipped file.
 *
 * - `forward`  — read straight out of `src/lib/gloss` in the direction it was
 *                built and calibrated (`he -> ar`, `he -> en`). 97% right at
 *                the shipped floor on a 120-entry hand check; see that
 *                module's header.
 * - `inverted` — the same table read backwards: the evidence that כלב means
 *                كلب is also evidence that كلب means כלב. `confidence()` in
 *                ../gloss/score.ts is symmetric — Dice is symmetric and the
 *                two Model 1 terms swap — so the NUMBER survives inversion
 *                untouched. What does not survive is the competition: the
 *                forward table keeps at most three candidates per Hebrew
 *                word, so inverting gives, for one Arabic word, only the
 *                Hebrew words that happened to name it. Measured by hand in
 *                docs/ARCHITECTURE.md.
 * - `inverted-theme` — inverted AND corroborated: the Hebrew word the
 *                inversion produced sits in the same hand-written theme as
 *                the word being glossed. The two seed lists were written
 *                independently by a person, so agreement between them and a
 *                statistical alignment is a second, unrelated witness.
 */
export type MeaningSource = "forward" | "inverted" | "inverted-theme";

/** One meaning of one word, in one help language. */
export interface Meaning {
  /** The word as the learner reads it, in the help language. */
  text: string;
  /** `GlossCandidate.confidence`: an ordering, never a percentage. */
  confidence: number;
  /** Aligned segment pairs behind it. */
  pairs: number;
  source: MeaningSource;
}

/**
 * An illustration from the corpus, for a word that has one.
 *
 * `image` is a STORED path (`books/<slug>/page-03.webp`), not a URL: it is
 * turned into one by `mediaUrl()` at render time, so the signing route stays
 * the only thing that touches storage. `alt` is the corpus's own `imageAlt`
 * and is absent on most pages — a picture with no alt is rendered decorative
 * rather than described by a sentence nobody wrote.
 */
export interface WordPicture {
  bookId: string;
  pageIndex: number;
  image: string;
  alt?: string;
}

/** One word of one language, with whatever could be established about it. */
export interface WordMeaning {
  /** The spelling as `GroupWord.word` writes it. The artifact's key. */
  word: string;
  /** `normalize(word)` for Hebrew, the word itself elsewhere. */
  lemma: string;
  /** Which hand-written theme the word belongs to. */
  theme: string;
  /** Corpus occurrences, so a caller can order by what the library uses. */
  count: number;
  /** Meanings by help language. A language with no entry has no meaning. */
  meanings: Partial<Record<LanguageCode, Meaning>>;
  /** The vocalized spelling, where the corpus writes one. */
  marked?: string;
  /** Hebrew-letter transliteration, from src/lib/translit. Arabic only. */
  translit?: string;
  picture?: WordPicture;
}

/** What scripts/build-meanings.ts writes to ./data/<lang>.json. */
export interface MeaningFile {
  language: LanguageCode;
  /** ISO day, no clock: the artifact is byte-stable per corpus. */
  builtOn: string;
  /** The floor the build applied to every gloss. */
  minConfidence: number;
  counts: {
    /** Curated group words considered. */
    words: number;
    /** Words with at least one meaning, by help language. */
    withMeaning: Partial<Record<LanguageCode, number>>;
    /** Words with a corpus illustration. */
    withPicture: number;
    /** Words a learner can be taught at all, by help language. */
    teachable: Partial<Record<LanguageCode, number>>;
  };
  /** Keyed by `WordMeaning.word`. */
  words: Record<string, WordMeaning>;
}
