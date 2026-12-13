/**
 * The scoring core of the glossary, with no data and no I/O attached.
 *
 * WHAT A GLOSS IS HERE. Nothing in this project knows what a word means. What
 * the corpus has instead is 2,351 page pairs aligned Hebrew-to-Arabic and
 * 2,959 aligned Hebrew-to-English: the same page, the same picture, one text a
 * translation of the other. From those, word-level correspondences can be
 * derived statistically — the pre-neural way of doing machine translation. No
 * model is called, no vendor is involved, and a rebuild of an unchanged corpus
 * is byte-identical.
 *
 * THE CONFIDENCE IS THE PRODUCT, NOT THE TRANSLATION. A co-occurrence aligner
 * is reliable about frequent concrete nouns and unreliable about everything
 * else: function words co-occur with every content word, and a word seen three
 * times carries no evidence at all. So every candidate ships with a score, and
 * `src/lib/gloss/index.ts` refuses to answer below GLOSS_MIN_CONFIDENCE rather
 * than returning its best guess. A wrong meaning shown to a learner is worse
 * than no meaning: they learn the wrong word, and they stop believing the app
 * when they find out.
 *
 * THREE SIGNALS, MULTIPLIED. Each is in 0..1 and each fails differently, so
 * the geometric mean of the three is low unless all three agree:
 *
 *  - Dice coefficient, 2·cooc / (df(s) + df(t)). Symmetric overlap of the two
 *    forms' page sets. This is what kills function words: Arabic ال occurs in
 *    nearly every pair, so its df swamps the numerator for any particular
 *    Hebrew noun no matter how often the two are seen together.
 *  - IBM Model 1 t(target | source), after EM. This is what resolves
 *    competition: of the twenty Arabic words on the page, it concentrates
 *    probability on the one that does not also appear beside every other
 *    Hebrew word.
 *  - IBM Model 1 t(source | target), the same model trained the other way.
 *    Requiring both directions is the standard "intersection" heuristic and is
 *    the single biggest precision win available for the price.
 *
 * The geometric mean is used rather than a weighted sum because a sum lets one
 * strong signal carry a pair that the other two reject, which is exactly the
 * failure mode that puts a plausible-looking wrong gloss in front of a
 * learner. A product cannot do that: any signal near zero vetoes the pair.
 *
 * Pure, so scripts/build-gloss.ts and the runtime API share one definition of
 * what a score means, and so score.test.ts can pin it.
 */

import type { LanguageCode } from "@learn/lib/lang";

// --------------------------------------------------------------------------
// The artifact shape
// --------------------------------------------------------------------------

/**
 * One candidate translation of one source form.
 *
 * NOT in src/lib/types.ts on purpose: no module outside src/lib/gloss names
 * this type yet, and the contract is not the place to park a type with one
 * owner. When the reading view's translation panel or the pre-teach card
 * starts passing these around, it belongs in the contract — see the note in
 * ./index.ts.
 */
export interface GlossCandidate {
  /**
   * The normalized target form: marks stripped, orthography folded, attachable
   * prefixes removed. The key you would look up, not the one you would show.
   */
  word: string;
  /**
   * The commonest spelling actually observed in the corpus, marks and all —
   * vocalized Arabic, real English casing. Show this one. It is chosen from
   * the surfaces whose only difference from `word` is marks, so it is not a
   * prefixed form masquerading as a bare one.
   */
  display: string;
  /** 0..1, from `confidence()` below. Read its contract before showing this. */
  confidence: number;
  /** How many aligned segment pairs the evidence came from. */
  pairs: number;
}

/** The counts one source/target pair accumulated over the aligned corpus. */
export interface Evidence {
  /** Aligned segment pairs in which both forms occur. */
  cooc: number;
  /** Aligned segment pairs containing the source form. */
  dfSource: number;
  /** Aligned segment pairs containing the target form. */
  dfTarget: number;
  /** IBM Model 1 t(target | source) after EM, source-to-target. */
  forward: number;
  /** IBM Model 1 t(source | target) after EM, target-to-source. */
  backward: number;
}

/** One built artifact: `learn/src/lib/gloss/data/<from>-<to>.json`. */
export interface GlossTable {
  from: LanguageCode;
  to: LanguageCode;
  /** Aligned segment pairs the table was trained on. */
  segments: number;
  /** Distinct source forms in the aligned text, scored or not. */
  sourceForms: number;
  /** The floor the build applied. Below this nothing was emitted at all. */
  emitFloor: number;
  /** ISO day of the build. Day, not instant, so a rebuild stays comparable. */
  builtOn: string;
  /**
   * Lemma -> candidates, best first. The key is a `Lemma` exactly as
   * src/lib/vocab produces it, so a lemma out of `learner_words` looks up
   * without translation. Dense, and wrong wherever the prefix heuristic merged
   * two words — see the long note in scripts/build-gloss.ts.
   */
  entries: Record<string, GlossCandidate[]>;
  /**
   * Exact spelling -> candidates, best first. The key is the source word with
   * its marks stripped and nothing else removed. Sparser than `entries` and
   * more precise: it is what a tap on a word in running text should consult
   * first, because it cannot confuse כלב with לב.
   */
  forms: Record<string, GlossCandidate[]>;
}

// --------------------------------------------------------------------------
// Thresholds
// --------------------------------------------------------------------------

/**
 * Evidence from fewer than this many segment pairs is discarded outright,
 * whatever it scores. Two pages that happen to share a word produce a Dice of
 * 1.0 and a Model 1 probability of 1.0 in both directions — a perfect score
 * built on nothing. This guard, not the confidence threshold, is what removes
 * the long tail of rare words, and it is why the hapax legomena of the corpus
 * get no gloss rather than a confident wrong one.
 */
export const MIN_PAIRS = 3;

/**
 * What the build writes out. Deliberately far below what the API serves, so
 * GLOSS_MIN_CONFIDENCE can be retuned against the measured sample without
 * rebuilding the artifact, and so a diagnostic can see what was rejected.
 */
export const EMIT_FLOOR = 0.04;

/** At most this many candidates are kept per source form. */
export const MAX_CANDIDATES = 3;

/**
 * A key of one character is never glossed, on either side.
 *
 * src/lib/vocab/tokenize.ts documents why these exist: a geresh is not a
 * Hebrew letter, so ג'ובה tokenizes as ג and ובה, and docs/ARCHITECTURE.md
 * names ה, שה and ג as entries of the shipped index. They are fragments, not
 * words. The aligner is happy to gloss them — א aligns to أ with a confidence
 * of 0.67, because the two really do co-occur — and every such entry is a
 * confident answer to a question nobody asked.
 */
export const MIN_KEY_LENGTH = 2;

/**
 * The floor under every answer. Calibrated by hand against 120 judged entries
 * — see index.ts for the table and for why 0.5 rather than 0.3. Lowering it
 * trades a quiet "no translation" for a confident wrong one, on the words a
 * learner taps most.
 *
 * It lives here, in the pure module, and not in index.ts, because the offline
 * builders need it too and index.ts is `server-only`. A build script that
 * imported the threshold from there crashed outside Next with "This module
 * cannot be imported from a Client Component module" — the guard is right,
 * the constant was in the wrong file. index.ts re-exports it, so every
 * existing import still resolves.
 */
export const GLOSS_MIN_CONFIDENCE = 0.5;

/**
 * Dice coefficient of the two forms' segment sets: 2·|A∩B| / (|A| + |B|).
 * 1.0 only when the two forms appear in exactly the same pages and nowhere
 * else.
 */
export function dice(evidence: Evidence): number {
  const denominator = evidence.dfSource + evidence.dfTarget;
  if (denominator <= 0) return 0;
  return (2 * evidence.cooc) / denominator;
}

/**
 * How much to trust this candidate, 0..1. The geometric mean of Dice and the
 * two Model 1 probabilities, or 0 when the evidence is too thin to score.
 *
 * The scale is NOT a probability of being right and must not be shown to a
 * learner as a percentage. It is an ordering, calibrated once by hand against
 * a sample of the corpus; the band boundaries that calibration produced are in
 * ./index.ts next to GLOSS_MIN_CONFIDENCE.
 */
export function confidence(evidence: Evidence): number {
  if (evidence.cooc < MIN_PAIRS) return 0;
  if (evidence.forward <= 0 || evidence.backward <= 0) return 0;
  const overlap = dice(evidence);
  if (overlap <= 0) return 0;
  const combined = Math.cbrt(overlap * evidence.forward * evidence.backward);
  return combined > 1 ? 1 : combined;
}

/**
 * Candidates for one source form, best first, floored and capped. Ties break
 * on the target form so a rebuild of an unchanged corpus is byte-identical.
 */
export function rankCandidates(
  candidates: readonly GlossCandidate[],
  floor = EMIT_FLOOR,
  limit = MAX_CANDIDATES,
): GlossCandidate[] {
  return candidates
    .filter((candidate) => candidate.confidence >= floor)
    .sort(
      (a, b) =>
        b.confidence - a.confidence ||
        (a.word < b.word ? -1 : a.word > b.word ? 1 : 0),
    )
    .slice(0, Math.max(0, limit));
}

// --------------------------------------------------------------------------
// The lookup rule
// --------------------------------------------------------------------------

/**
 * Candidates at or above `minConfidence`, or undefined if none clear it.
 * Undefined is the ordinary answer, not an error.
 */
export function clearing(
  candidates: readonly GlossCandidate[] | undefined,
  minConfidence: number,
): GlossCandidate[] | undefined {
  if (!candidates) return undefined;
  const kept = candidates.filter((candidate) => candidate.confidence >= minConfidence);
  return kept.length > 0 ? kept : undefined;
}

/**
 * THE lookup rule, in one place so the runtime API and the build's own
 * coverage report cannot drift apart. Pure: `spelling` and `lemma` are already
 * normalized by the caller.
 *
 *  1. The exact spelling. It cannot confuse one word with another, so if it
 *     clears the floor on its own that is the answer.
 *  2. Failing that, the lemma — but ONLY to amplify what the spelling's own
 *     evidence already points to. The lemma is allowed to raise the confidence
 *     of a direction the spelling agrees with; it is never allowed to
 *     contradict it, and never to supply a direction the spelling knows
 *     nothing about.
 *
 * STEP 2 IS THE WHOLE REASON THIS FUNCTION EXISTS, so it is worth being exact
 * about what it does and does not permit.
 *
 * It permits amplification. שמש ("sun") occurs in three aligned pages under
 * that exact spelling and scores 0.10 — too thin to serve. Its lemma also
 * carries השמש and בשמש, scores 0.92, and names the same Arabic word. Both
 * point at the sun, so the lemma's number is served and the learner gets an
 * answer instead of a shrug. The same rescues גשר (0.22 -> 0.89) and הדודה
 * (0.14 -> 0.67).
 *
 * It forbids substitution. `normalize` maps both לב ("heart") and כלב ("dog")
 * to the lemma לב, the corpus says dog far more often, and the lemma's gloss
 * is therefore "dog". לב's own evidence points at "attention" and "heart", not
 * at "dog", so the lemma is refused and לב gets no gloss. Asking by the
 * frequency of spellings instead — is לב the lemma's commonest spelling? —
 * gets this backwards, because כלב's occurrences are split across כלב, הכלב
 * and וכלב while לב's are not. The agreement test does not care how the
 * evidence is spread.
 *
 * The same test removes the other half of that class: אל ("to") carries the
 * lemma gloss "asked", because the ש comes off שאל; אל's own evidence says
 * "to", so the lemma is refused.
 *
 * The cost is a spelling with no direct evidence at all — fewer than MIN_PAIRS
 * aligned pages under that exact spelling — which now gets nothing even when
 * its lemma is solid. That is the conservative answer and it is the intended
 * one: there is no evidence that the lemma's gloss is about the word asked
 * about, only that it is about some word that normalizes the same way.
 */
export function lookup(
  table: Pick<GlossTable, "entries" | "forms">,
  spelling: string,
  lemma: string,
  minConfidence: number,
): GlossCandidate[] | undefined {
  if (spelling.length < MIN_KEY_LENGTH) return undefined;

  const direct = table.forms[spelling];
  const exact = clearing(direct, minConfidence);
  if (exact) return exact;

  const first = direct?.[0];
  if (!first) return undefined;

  const byLemma = table.entries[lemma];
  if (byLemma?.[0]?.word !== first.word) return undefined;
  return clearing(byLemma, minConfidence);
}
