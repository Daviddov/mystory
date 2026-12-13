/**
 * PUBLIC API of the gloss module: one word in, its meaning out, or nothing.
 *
 * This closes gap 12 of docs/ARCHITECTURE.md as far as a statistical method
 * can close it, and the honest summary of how far that is lives here rather
 * than in a report nobody will read again.
 *
 * SERVER ONLY (Node). The tables are read off disk by ./load. Do not import
 * this module, or anything that re-exports it, from a client component. The
 * pattern to copy is the one src/lib/vocab/load.ts describes: resolve on the
 * server, hand the client plain data.
 *
 * ---------------------------------------------------------------------------
 * WHERE THESE MEANINGS COME FROM
 * ---------------------------------------------------------------------------
 *
 * Not a dictionary and not a model. The corpus carries its own translations
 * page by page — 2,235 Hebrew-Arabic page pairs and 2,959 Hebrew-English,
 * which split into 4,801 and 7,920 aligned sentence pairs —
 * and scripts/build-gloss.ts derives word correspondences from them by
 * co-occurrence: Dice coefficient and IBM Model 1 trained in both directions,
 * multiplied. No vendor, no API key, no per-request cost, and a rebuild of an
 * unchanged corpus is byte-identical. src/lib/gloss/score.ts has the method.
 *
 * ---------------------------------------------------------------------------
 * WHAT THE CONFIDENCE MEANS, AND WHY THE FLOOR IS WHERE IT IS
 * ---------------------------------------------------------------------------
 *
 * `confidence` is an ordering, not a probability of being right, and must
 * never be rendered to a learner as a percentage. It was calibrated once by
 * hand against a stratified sample of 120 entries: 60 per language pair, 20
 * each from the frequent, middling and rare thirds of the corpus's 19,043
 * spellings, taken at a fixed stride so the sample is reproducible. Every
 * answer was read and judged against the Hebrew. Measured:
 *
 *   floor   answered    right         running words covered (ar / en)
 *   0.04    112/120     98   (88%)    61% / 68%
 *   0.30     90/120     86   (96%)    46% / 56%
 *   0.50     68/120     66   (97%)    36% / 40%
 *
 * GLOSS_MIN_CONFIDENCE is 0.5, and the 96% at 0.3 is why that needs
 * explaining. The two figures are close because the sample is stratified by
 * spelling, which gives a word occurring 3 times the same weight as one
 * occurring 2,951 times. Weighted by how often a learner would actually tap
 * them, they are not close at all. In the frequent third of the English
 * sample, at a floor of 0.3, the answers that are wrong account for 54% of the
 * occurrences answered, because one of them is את — the accusative marker, the
 * most frequent form in the library at 2,951 occurrences, with no English
 * equivalent at all, glossed "the" at 0.48 because it marks definite objects.
 * At 0.5 that band is 100% right over 1,435 occurrences. One entry decides it.
 *
 * BE HONEST ABOUT HOW THAT HOLDS. את scores 0.48 and the floor is 0.50. The
 * margin is 0.02, which is luck and not calibration; a different corpus would
 * put it on the other side. The robust fix is not a higher floor, which costs
 * real coverage, but a closed-class stoplist — the grammatical particles a
 * learner never needs glossed — in src/lib/lang beside the prefix lists.
 * That file is not this module's to edit; it is the first recommendation in
 * the report that came with this module.
 *
 * WHAT SURVIVES 0.5, in 68 judged answers: a bear named דב, glossed with the
 * Arabic rendering of the character's name rather than with "bear", and אנג —
 * not a word at all, but the tail of צ'אנג, which src/lib/vocab/tokenize.ts
 * splits on the geresh. Both are structural. No threshold reaches them,
 * because the evidence for both is genuinely strong; they are the floor on
 * this method's accuracy rather than a knob on it.
 *
 * So the floor is a product decision, not a tuning constant. Rule: a wrong
 * meaning is worse than no meaning. A learner told the wrong word learns the
 * wrong word, and when they find out, they stop believing the rest of the app.
 * Every caller must handle `undefined` by saying there is no translation —
 * exactly as the reader already does for a page with no `translations` — and
 * never by retrying at a lower confidence.
 *
 * ---------------------------------------------------------------------------
 * TWO WAYS IN, AND THEY ARE NOT EQUALLY GOOD
 * ---------------------------------------------------------------------------
 *
 * `glossOf` takes a real spelling, which is what a tap in the reading view
 * has. It looks in the table's exact-spelling index first, and consults the
 * lemma index only to raise the confidence of an answer the spelling's own
 * evidence already points at — never to supply one it does not. That is what
 * stops the module answering "dog" for לב: both לב and כלב normalize to the
 * lemma לב, the lemma's gloss is about the dog, and לב's own evidence says
 * "heart", so לב is refused while כלב is answered. `lookup` in ./score.ts
 * states the rule and what it costs.
 *
 * `glossOfLemma` takes a `Lemma` and cannot make that check, because the
 * information it would need — which spelling the learner meant — is exactly
 * what a lemma has thrown away. It is the path that will answer "dog" for the
 * lemma לב. It is the right call for the pre-teach card,
 * which holds nothing else, and it is measurably the weaker of the two. Prefer
 * `glossOf` wherever a spelling is in reach.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT WILL NOT DO
 * ---------------------------------------------------------------------------
 *
 *  - Only `he` -> `ar` and `he` -> `en`. See SUPPORTED. A reverse direction
 *    needs an Arabic frequency table shipped alongside the artifact, which
 *    nothing asks for yet.
 *  - ONLY THE FIRST CANDIDATE IS MEASURED. The 120-entry hand-check judged
 *    the answer each lookup leads with. The second and third candidates were
 *    not judged and are visibly noisier: ספר ("book") clears the floor with
 *    both "book" at 0.63 and "school" at 0.53, the second being the collocation
 *    בית ספר. So a learner-facing caller uses `bestGloss`, or renders the rest
 *    as alternatives the learner is choosing between rather than as meanings
 *    the app is asserting. `glossOf` returns the list because a game that asks
 *    the learner to pick needs distractors, and because the pre-teach card may
 *    want to show that a word is ambiguous.
 *
 *  - No multi-word expressions. Model 1 aligns word to word, so בית ספר
 *    ("school") pulls מדرسة onto בית. The dominance check does not catch this;
 *    nothing here does.
 *  - No grammar. Per rule 2 of docs/ARCHITECTURE.md, `word` is a normalized
 *    key and is not shown; `display` is a real spelling out of the corpus and
 *    is. Neither is a dictionary headword: the gloss of a past-tense verb is
 *    whatever the translator wrote, tense and gender and all.
 *  - No coverage of the tail. At the shipped floor, roughly a third of the
 *    corpus's running words are glossable but only about 5% of its distinct
 *    spellings: the method needs a word in at least MIN_PAIRS aligned pages,
 *    and most words of a 19,043-form corpus are not. A reviewed one-off LLM
 *    pass over the unglossed head of the frequency list is the obvious
 *    complement, and `GlossCandidate` is the shape it should write into — with
 *    a confidence of 1 and `pairs: 0`, so the two sources stay distinguishable.
 */
import "server-only";

import type { LanguageCode } from "@learn/lib/lang";
import type { HelpLanguage, Lemma } from "@learn/lib/types";
import { normalize } from "@learn/lib/vocab";

import { fold } from "./normalize";
import { type GlossPair, isGlossPair, table } from "./load";
import { type GlossCandidate, GLOSS_MIN_CONFIDENCE, MIN_KEY_LENGTH, clearing, lookup } from "./score";

export type { GlossCandidate, GlossTable } from "./score";
export { PAIRS } from "./load";
export type { GlossPair } from "./load";

/**
 * The floor under every answer, re-exported from ./score where it is
 * defined. The reasoning and the judged table are in this file's header;
 * the value sits in the pure module so the offline builders can read it
 * without tripping the `server-only` guard above.
 */
export { GLOSS_MIN_CONFIDENCE } from "./score";

/** Directions a table exists for. */
export const SUPPORTED: readonly { from: LanguageCode; to: HelpLanguage }[] = [
  { from: "he", to: "ar" },
  { from: "he", to: "en" },
];

function pairOf(from: LanguageCode, to: LanguageCode): GlossPair | undefined {
  const name = `${from}-${to}`;
  return isGlossPair(name) ? name : undefined;
}

export interface GlossOptions {
  /**
   * Override the floor. Only for diagnostics and for the build's own
   * reporting; a learner-facing caller leaves this alone. Lowering it is how
   * you ship a wrong meaning.
   */
  minConfidence?: number;
}

/**
 * What `word` means in `to`, as ranked candidates, best first — or undefined
 * when the evidence does not clear the bar, which is the common case and not
 * an error.
 *
 * `word` is a real spelling as it appears in the text, pointed or not. Nikud
 * is stripped before lookup.
 */
export function glossOf(
  word: string,
  from: LanguageCode,
  to: LanguageCode,
  options: GlossOptions = {},
): GlossCandidate[] | undefined {
  const pair = pairOf(from, to);
  if (!pair) return undefined;

  const spelling = fold(word, from);
  if (spelling.length < MIN_KEY_LENGTH) return undefined;

  const loaded = table(pair);
  return lookup(
    loaded,
    spelling,
    // normalize() expects a token with its marks already off, which fold did.
    normalize(spelling),
    options.minConfidence ?? GLOSS_MIN_CONFIDENCE,
  );
}

/** The single best candidate, or undefined. Sugar over `glossOf`. */
export function bestGloss(
  word: string,
  from: LanguageCode,
  to: LanguageCode,
  options: GlossOptions = {},
): GlossCandidate | undefined {
  return glossOf(word, from, to, options)?.[0];
}

/**
 * What a `Lemma` means, for a caller that has no spelling to offer — the
 * pre-teach card, which reads `learner_words`.
 *
 * Measurably weaker than `glossOf`: it cannot run the dominance check, so it
 * will confidently gloss a lemma that `normalize` merged out of two different
 * words. Use `glossOf` if any spelling is in reach, and read this file's
 * header before putting the result in front of a learner.
 */
export function glossOfLemma(
  lemma: Lemma,
  from: LanguageCode,
  to: LanguageCode,
  options: GlossOptions = {},
): GlossCandidate[] | undefined {
  const pair = pairOf(from, to);
  if (!pair) return undefined;
  if (lemma.length < MIN_KEY_LENGTH) return undefined;
  return clearing(
    table(pair).entries[lemma],
    options.minConfidence ?? GLOSS_MIN_CONFIDENCE,
  );
}

/** Is there an answer for this word? Cheaper to read than `!!glossOf(...)`. */
export function hasGloss(
  word: string,
  from: LanguageCode,
  to: LanguageCode,
  options: GlossOptions = {},
): boolean {
  return glossOf(word, from, to, options) !== undefined;
}

/**
 * Size of one table. For diagnostics and for the module's own tests, not for
 * rendering.
 */
export function glossStats(from: LanguageCode, to: LanguageCode):
  | { pair: GlossPair; segments: number; lemmas: number; forms: number; builtOn: string }
  | undefined {
  const pair = pairOf(from, to);
  if (!pair) return undefined;
  const loaded = table(pair);
  return {
    pair,
    segments: loaded.segments,
    lemmas: Object.keys(loaded.entries).length,
    forms: Object.keys(loaded.forms).length,
    builtOn: loaded.builtOn,
  };
}
