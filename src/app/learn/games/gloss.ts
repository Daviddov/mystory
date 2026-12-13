/**
 * The one place that knows where a word's meaning comes from.
 *
 * It points at `src/lib/meaning`, NOT at `src/lib/gloss`, and the difference
 * is the whole reason this file exists.
 *
 * `glossOf` in src/lib/gloss answers he→ar and he→en: given a HEBREW word it
 * offers foreign candidates, because that is the direction the aligner was
 * built in. The learner this product is for is a Hebrew speaker learning
 * Arabic, so the board needs ar→he — the direction `glossOf` returns
 * `undefined` for. Wiring it here directly would have produced a word-match
 * game that silently never filled, which is worse than the card that says it
 * is waiting.
 *
 * `src/lib/meaning` is that inversion, already done offline and already
 * checked: hand-judged at 96% over 90 entries, corroborated against the
 * curated themes where they agree, and tidied of glued particles. It answers
 * all four directions the corpus can support.
 *
 * Shapes differ and the mapping belongs here, as this file always said:
 * a `Meaning` carries `text`, a `GlossCandidate` carries `text` and
 * `confidence`, and one meaning is one candidate — the artifact already kept
 * only the best one per word, so there is no ranked list left to pass on.
 *
 * The floor is applied twice and the stricter wins: the artifact was built at
 * 0.5 and `GLOSS_MIN_CONFIDENCE` in src/components/games/types.ts is 0.6.
 * That is deliberate. A word-level board shows the meaning as a fact with no
 * sentence around it to soften a wrong one, so it asks for more evidence than
 * a reading panel does.
 */
import "server-only";
import { meaningOf } from "@learn/lib/meaning";
import type { GlossOf } from "@learn/components/games/types";

export function glossary(): GlossOf | undefined {
  return (word, from, to) => {
    const meaning = meaningOf(from, word, to);
    return meaning ? [{ text: meaning.text, confidence: meaning.confidence }] : undefined;
  };
}

/** Cheap enough for the menu: it is the presence of a module, not a query. */
export function hasGlossary(): boolean {
  return glossary() !== undefined;
}
