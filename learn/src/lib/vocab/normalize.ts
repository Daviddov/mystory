/**
 * `normalize`: the prefix heuristic bound to the prebuilt corpus index.
 *
 * The heuristic and its guards live in ./prefix; this file only supplies the
 * frequency table. Read ./prefix before trusting the output of this function —
 * it is a frequency rule, not morphology, and it is wrong on real words.
 *
 * Server only, because the table comes off disk: see ./load.
 */
import type { Lemma } from "@learn/lib/types";

import { surfaceFrequencies } from "./load";
import { normalizeWith } from "./prefix";

export {
  MAX_PASSES,
  MIN_REMAINDER_COUNT,
  MIN_REMAINDER_LENGTH,
  MIN_REMAINDER_SHARE,
  PAIR_PREFIXES,
  PREFIXES,
  SINGLE_PREFIXES,
  normalizeWith,
} from "./prefix";
export type { FrequencyTable } from "./prefix";

/**
 * Strips attachable prefixes (ו ה ב ל כ מ ש and common pairs) while the
 * remainder is itself a frequent corpus word. Heuristic, not morphology.
 */
export function normalize(word: string): Lemma {
  return normalizeWith(word, surfaceFrequencies());
}
