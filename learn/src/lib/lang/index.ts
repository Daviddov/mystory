/**
 * What the engine needs to know about a language.
 *
 * Everything above this file — coverage, pre-teaching, ranking, spaced review,
 * the level ladder — is language-blind. Only two things are not, and both live
 * here: how running text is cut into words, and which marks a beginner needs
 * that a fluent reader does not.
 *
 * Adding a language means adding a row here and building its index. It does
 * not mean touching the engine.
 *
 * Measured on this corpus (scripts/build-vocab.ts):
 *
 *   lang  books  running words  distinct forms  forms for 95%  pages w/ audio
 *   he      521        145,548          19,043    5,727 (norm)            89%
 *   ar      192         52,619          13,483   10,853 (raw)              5%
 *   en      223         72,364           4,961          2,359              5%
 *
 * English needs the fewest words because it barely inflects; Arabic needs the
 * most because nothing has normalized its prefixes yet. The audio figures are
 * why Hebrew can answer a tap on a word for free and the other two cannot.
 */

export type LanguageCode = "he" | "ar" | "en";

export interface LanguageRules {
  code: LanguageCode;
  /** The language's own name, for a picker the learner reads. */
  name: string;
  dir: "rtl" | "ltr";
  /**
   * Optional reading aids written into the text: Hebrew nikud, Arabic tashkīl.
   * A beginner needs them, and they measurably slow a fluent reader down, so
   * the level fades them. English has none and `fade` is false for it.
   */
  marks?: RegExp;
  fade: boolean;
  /** One word in running text, marks included so they can be stripped after. */
  word: RegExp;
  /**
   * Attachable prefixes, longest first. Stripped only when what remains is
   * itself a frequent word — see src/lib/vocab/prefix.ts. Empty where the
   * language does not glue particles onto words.
   */
  prefixes: readonly string[];
}

/** Hebrew: ו ה ב ל כ מ ש and the pairs they form. */
const HEBREW_PREFIXES = [
  "כש", "לכש", "מש", "וה", "וב", "ול", "וכ", "ומ", "וש", "בש", "לש", "מה",
  "ו", "ה", "ב", "ל", "כ", "מ", "ש",
] as const;

/**
 * Arabic: the definite article ال, the particles و ف ب ل ك, and the
 * combinations of the two. Longest first, so بال is tried before ب.
 */
const ARABIC_PREFIXES = [
  "وبال", "فبال", "وال", "فال", "بال", "كال", "لل", "وب", "ول", "وك", "فب", "فل",
  "ال", "و", "ف", "ب", "ل", "ك",
] as const;

export const LANGUAGES: Readonly<Record<LanguageCode, LanguageRules>> = {
  he: {
    code: "he",
    name: "עברית",
    dir: "rtl",
    // Nikud, dagesh, meteg and cantillation.
    marks: /[֑-ׇ]/g,
    fade: true,
    word: /[א-ת][א-ת֑-ׇ]*/g,
    prefixes: HEBREW_PREFIXES,
  },
  ar: {
    code: "ar",
    name: "العربية",
    dir: "rtl",
    // Tashkīl, the dagger alif, and tatweel, which is decorative stretching.
    marks: /[ً-ْٰـ]/g,
    fade: true,
    word: /[ء-ي][ء-يً-ْٰـ]*/g,
    prefixes: ARABIC_PREFIXES,
  },
  en: {
    code: "en",
    name: "English",
    dir: "ltr",
    // No optional marks, so nothing to fade: the level still changes what is
    // glossed and how fast the audio runs, but never the spelling.
    fade: false,
    word: /[A-Za-z]+(?:'[A-Za-z]+)?/g,
    // English glues nothing to the front of a word. Its forms are few enough
    // that the corpus needs no normalization: 4,961 distinct forms in all.
    prefixes: [],
  },
};

export function rulesFor(code: LanguageCode): LanguageRules {
  return LANGUAGES[code];
}

/** Is this a language the engine has an index for? */
export function isLanguageCode(value: string): value is LanguageCode {
  return value === "he" || value === "ar" || value === "en";
}

/**
 * WHICH SCRIPT a piece of text is written in, asked of the registry's own word
 * patterns and of nothing else. Undefined when no pattern matches it.
 *
 * WHY THIS EXISTS. The corpus's `Page.imageAlt` is written by whoever made the
 * book, and on this library that is very often English prose on a Hebrew book
 * ("Cat, Dog, and Elephant wave."). An alt attribute is announced by a screen
 * reader in the voice of the element's `lang`, so marking that image `lang="he"`
 * — the BOOK's language, which is what every caller had — makes a synthesizer
 * read English words with Hebrew phonics. The fix is not to translate the alt
 * (that would be inventing content) but to label it with the language it is
 * actually in.
 *
 * WHAT IT CAN AND CANNOT ANSWER. It compares how many characters each
 * language's `word` pattern claims, so it separates the three SCRIPTS this
 * registry knows — Hebrew letters, Arabic letters, Latin letters — and nothing
 * finer. French alt text would come back "en", because "en" is the only Latin
 * row here. Callers must treat the answer as "which of our scripts", which is
 * exactly what `lang` on an image needs in order to pick a voice.
 *
 * No letter range is written here: the ranges are the rows above, which is the
 * whole point of asking the registry instead of testing a character.
 */
export function scriptOf(text: string): LanguageCode | undefined {
  let best: LanguageCode | undefined;
  let bestCovered = 0;
  for (const rules of Object.values(LANGUAGES)) {
    let covered = 0;
    // matchAll copies the regex, so the shared row never keeps a lastIndex.
    for (const match of text.matchAll(rules.word)) covered += match[0].length;
    if (covered > bestCovered) {
      bestCovered = covered;
      best = rules.code;
    }
  }
  return best;
}
