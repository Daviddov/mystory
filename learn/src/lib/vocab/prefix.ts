/**
 * The prefix-stripping heuristic itself, with no data attached.
 *
 * NOT MORPHOLOGY. It is a frequency heuristic, ported unchanged from the Python
 * script that produced the corpus numbers in docs/ARCHITECTURE.md. It
 * repeatedly removes an attachable prefix as long as what is left behind is
 * itself a frequent word of the corpus. It knows nothing about roots, binyanim,
 * gender, number or construct state, and it never consults a lexicon.
 *
 * Because the only test is "is the remainder frequent?", it is wrong in both
 * directions, and both kinds of error are visible in the shipped index:
 *
 *  - it over-strips words that merely begin with a prefix letter:
 *    המרק -> רק, הלחם -> חם, שהכי -> כי, למשפחות -> פחות, העיר -> עיר.
 *  - it under-strips, so fragments survive as their own entries: the bare
 *    ה, שה and ג are all separate lemmas in the index, as are many clitics
 *    too short or too rare to pass the guards.
 *
 * Per rule 2 of docs/ARCHITECTURE.md its output must never be shown to a
 * learner as grammar. It exists to make coverage counting stable, nothing more.
 * See normalize.test.ts, which pins the known-bad cases on purpose.
 *
 * This file holds no reference to ./data, so scripts/build-vocab.ts can call
 * `normalizeWith` with the table it has just counted — including on a fresh
 * clone, before any index exists.
 */
import { protectedWords } from "@learn/lib/lang/protected";
import type { Lemma } from "@learn/lib/types";

/** Surface-form counts over the whole corpus: the table the heuristic consults. */
export type FrequencyTable = Readonly<Record<string, number>>;

/**
 * Multi-letter prefixes. Tried before the single letters and longest-first, so
 * כשה... loses כש rather than כ. "Pairs" is the historical name; לכש is three
 * letters.
 */
export const PAIR_PREFIXES: readonly string[] = [
  "כש",
  "לכש",
  "מש",
  "וה",
  "וב",
  "ול",
  "וכ",
  "ומ",
  "וש",
  "בש",
  "לש",
  "מה",
];

/** vav, he, bet, lamed, kaf, mem, shin. */
export const SINGLE_PREFIXES: readonly string[] = ["ו", "ה", "ב", "ל", "כ", "מ", "ש"];

/** Pairs longest-first, then singles. The order the heuristic tries them in. */
export const PREFIXES: readonly string[] = [
  ...[...PAIR_PREFIXES].sort((a, b) => b.length - a.length),
  ...SINGLE_PREFIXES,
];

/** A remainder shorter than this is never accepted. */
export const MIN_REMAINDER_LENGTH = 2;
/** A remainder rarer than this in the corpus is never accepted. */
export const MIN_REMAINDER_COUNT = 3;
/** A remainder must be at least this share as frequent as the form it came from. */
export const MIN_REMAINDER_SHARE = 0.15;
/** At most this many prefixes come off one word. */
export const MAX_PASSES = 3;

/**
 * The pure core: strip prefixes from `word` against an explicit frequency
 * table. scripts/build-vocab.ts calls this with the table it has just counted;
 * `normalize` below calls it with the prebuilt one.
 */
/**
 * The lemma of a spelling: its prefixes pulled off, guarded four ways.
 *
 * The three guards above are statistical and cannot tell a word from a
 * prefixed form, so the fourth is lexical: a word in `lexicon` keeps its
 * spelling. Without it לחם became חם (bread → hot), כלב became לב (dog →
 * heart), and למה and כמה both became מה — and since `learner_words.lemma` is
 * keyed on this output, three question words shared one row: a learner who
 * had answered "what" was recorded as knowing "why" and "how many", and
 * `coverageOf` then recommended books on vocabulary they had never met. A
 * lemmatizer that merges content words does not lose precision, it makes the
 * knowledge model state things that are false. 64 of the 617 words this
 * course teaches were affected; `src/lib/lang/protected.ts` has the list and
 * the measurement.
 *
 * Two rules make it work:
 *
 *   1. Stripping stops AT a protected word but never stops stripping INTO
 *      one: הכלב → כלב and כשהילד → ילד still happen, and must.
 *   2. Where several prefixes fit, a remainder the lexicon knows outranks the
 *      prefix order, longest remainder first. A pair prefix would otherwise
 *      jump over the real word: ולחם matches ול and lands on חם without לחם
 *      ever being considered. Preferring ו gives לחם, which then stops.
 *
 * The default is Hebrew because this index is Hebrew-only
 * (scripts/build-vocab.ts filters on one language). `lexicon` is a parameter
 * so the pure tests can pass their own, and so an Arabic or English index can
 * pass its own when one exists.
 */
export function normalizeWith(
  word: string,
  freq: FrequencyTable,
  lexicon: ReadonlySet<string> = protectedWords("he"),
): Lemma {
  let current = word;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    if (lexicon.has(current)) break;

    let chosen: string | undefined;
    let chosenProtected = false;

    for (const prefix of PREFIXES) {
      if (!current.startsWith(prefix)) continue;

      const remainder = current.slice(prefix.length);
      if (remainder.length < MIN_REMAINDER_LENGTH) continue;

      const remainderCount = freq[remainder] ?? 0;
      if (remainderCount < MIN_REMAINDER_COUNT) continue;
      if (remainderCount < (freq[current] ?? 0) * MIN_REMAINDER_SHARE) continue;

      const isProtected = lexicon.has(remainder);

      if (chosen === undefined) {
        chosen = remainder;
        chosenProtected = isProtected;
        continue;
      }

      if (isProtected && (!chosenProtected || remainder.length > chosen.length)) {
        chosen = remainder;
        chosenProtected = true;
      }
    }

    if (chosen === undefined) break;
    current = chosen;
  }

  return current;
}
