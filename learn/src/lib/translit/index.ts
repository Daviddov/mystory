/**
 * PUBLIC API of the transliteration module: Levantine Arabic written in
 * Hebrew letters with nikud, so a Hebrew speaker can read a sentence aloud
 * before learning the Arabic script.
 *
 * This fills `Page.translations["ar-spoken"].translit` — the `PageText.translit`
 * slot in src/lib/types.ts, beside the text it transliterates. `withTranslit`
 * does exactly that for one variety. It does not produce the Levantine rewrite
 * itself — that is the rewrite pipeline's job — and it never touches `ar`:
 * MSA and Levantine are different sentences, not two encodings of one.
 *
 * Pure, deterministic, offline, rule-based: no clock, no randomness, no
 * network, no model. Safe to call at render time and safe to cache forever
 * next to `CONVENTION_VERSION`.
 *
 * ## The two functions
 *
 *   transliterateWord(word) -> TranslitWord
 *     One Arabic word. The reading view highlights and plays single words, so
 *     this is the unit of the module, not a convenience wrapper.
 *
 *   transliterateText(text) -> TranslitText
 *     A line. `words[n]` is the nth Arabic word and carries its own Hebrew, so
 *     the two sides stay aligned however the line is punctuated. `text` is the
 *     whole line, or null if any word could not be transliterated.
 *
 * ## What it refuses to do
 *
 * Arabic without tashkīl does not contain its vowels, so no rule can recover
 * them: بيت is bēt, bayt or buyūt and the spelling says nothing. Rather than
 * guess — a wrong vowel teaches a wrong word — an under-vowelled word comes
 * back as `{ hebrew: null, status: "needs-vowels", missing: [...] }` naming the
 * letters that block it. The only vowels this module ever supplies are the
 * five in `ASSUMPTIONS`, each one fixed by Arabic orthography rather than
 * inferred, and each one reported in `assumed`.
 *
 * Measured over mystory's 2,301 Arabic-bearing pages: 78.8% carry at least one
 * tashkīl mark, but only 27.2% are vocalized closely enough to transliterate
 * whole, and 31.7% of all Arabic words are. So the usable share of the corpus
 * today is a quarter of the pages, not three quarters — see the engine's
 * header, and expect the `ar-spoken` rewrite to have to add tashkīl rather
 * than inherit it.
 *
 * ## Where the convention is written down
 *
 * ./convention.ts, as one table plus the reasoning for every contested row —
 * contract rule 4. Read its header before changing any letter: ح ع ق ط ص ض ظ
 * خ غ ث ذ were each decided for a stated reason and some of them cost the
 * learner something.
 */

export {
  isVocalized,
  missingVowels,
  transliterateText,
  transliterateWord,
  withTranslit,
  type MissingVowel,
  type TranslitStatus,
  type TranslitText,
  type TranslitWord,
} from "./arabic-hebrew";

export {
  ASSUMPTIONS,
  CONSONANTS,
  CONSONANT_BY_CHAR,
  CONVENTION_VERSION,
  NIKUD,
  SUN_LETTERS,
  VOWELS,
  type AssumptionId,
  type ConsonantMapping,
} from "./convention";
