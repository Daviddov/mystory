/**
 * Frequency banding for the placement test. Pure arithmetic — it runs on the
 * server (to expand the estimate into word states) and in the browser (to show
 * the learner what their answers imply).
 *
 * The one import is a type and is erased by the compiler: a band used to carry
 * a Hebrew `label`, which is a string shown to a learner living in a file of
 * arithmetic, and which no English or Arabic reader could read. It carries the
 * band's NAME now, and the three tables in `src/components/learn/labels.ts`
 * say that name in the language the learner reads.
 */
import type { PlacementBandId } from "@learn/components/learn/types";

export interface Band {
  /** Which band this is. The words for it are in the labels table. */
  id: PlacementBandId;
  /** Lowest corpus rank in the band, 1 = most frequent. */
  from: number;
  /** Highest corpus rank in the band. */
  to: number;
}

/**
 * Five bands, eight items each: 40 items, the ceiling set in
 * `src/components/learn/types.ts`.
 */
export const BANDS: readonly Band[] = [
  { id: "commonest", from: 1, to: 100 },
  { id: "veryCommon", from: 101, to: 300 },
  { id: "common", from: 301, to: 700 },
  { id: "middling", from: 701, to: 1500 },
  { id: "rarer", from: 1501, to: 3000 },
];

export const ITEMS_PER_BAND = 8;

/**
 * Share of a band the learner must claim before the whole band is treated as
 * known. 0.6 is deliberately above half: self-report is generous, and a word
 * wrongly assumed known costs a stumble inside a book, while a word wrongly
 * assumed unknown only costs one pre-teach card.
 */
export const BAND_KNOWN_RATIO = 0.6;

export interface BandResult {
  from: number;
  to: number;
  /** How many items of the band were shown. */
  asked: number;
  /** How many of them the learner marked as known. */
  claimed: number;
}

/**
 * The rank up to which the learner is assumed to know the corpus.
 *
 * Bands are walked from the most frequent down. A band the learner claims at
 * `BAND_KNOWN_RATIO` or better is taken whole; the first weaker band is
 * interpolated and the walk stops there, because vocabulary knowledge is
 * monotone in frequency and a strong band after a weak one is noise.
 *
 * Returns 0 when even the most frequent band is empty of claims.
 */
export function estimateBoundary(results: readonly BandResult[]): number {
  let boundary = 0;

  for (const r of results) {
    if (r.asked <= 0) continue;
    const ratio = r.claimed / r.asked;

    if (ratio >= BAND_KNOWN_RATIO) {
      boundary = r.to;
      continue;
    }

    if (ratio > 0) {
      const span = r.to - (r.from - 1);
      boundary = r.from - 1 + Math.round(ratio * span);
    }
    break;
  }

  return boundary;
}

/** Items of one band, evenly spaced across it — deterministic, never random. */
export function pickEvenly<T>(pool: readonly T[], count: number): T[] {
  if (pool.length <= count) return [...pool];
  const out: T[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(pool[Math.floor((i * pool.length) / count)]);
  }
  return out;
}
