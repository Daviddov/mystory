/**
 * Function words: the grammatical glue, per language.
 *
 * HAND-WRITTEN. Every word in this file was chosen by a person. There is no
 * part-of-speech tagger in this project and no semantic lexicon, so there is no
 * honest way to derive these from the corpus — frequency alone cannot tell של
 * from שמש. What the corpus does do is confirm the shape of the problem: run
 * `npm run groups:build` and it prints how much of the frequency head this list
 * accounts for in each language.
 *
 * PURE. No corpus, no `node:fs`. Safe to import from a client component, which
 * ./index is not.
 *
 * WHAT THEY ARE FOR. Two things:
 *
 *  1. They are excluded from the thematic groups and from the frequency
 *     remainder, so no early lesson is a drill on את or on "the".
 *  2. A frequency ranking can filter through `isFunctionWord` to get a list
 *     whose head is learnable.
 *
 * WHAT THEY ARE NOT. Not a skip list for the reader, and not a claim that the
 * learner does not need them. They are the most frequent words in the language
 * and the learner meets them in every sentence of every book, which is exactly
 * where they are learned: in context, with the sentence supplying the meaning.
 * Drilling them as flashcards is both duller and less effective than reading
 * them two hundred times. Nothing here should ever be hidden, greyed out or
 * glossed away in the reading view.
 *
 * THE LINE THIS FILE DRAWS, and it is a judgement call, not a fact:
 *
 *  - IN: determiners, conjunctions, complementizers, auxiliaries, degree and
 *    quantity adverbs, bare case/role prepositions, and the attached
 *    pronoun-clitic forms (לו, לה, به, لها) — anything whose job is to join
 *    two other words.
 *  - OUT, although a grammar book would call them function words:
 *      * free-standing personal pronouns and demonstratives (אני, هو, this),
 *        which are in the `pronouns` group — they are the subject of the
 *        learner's first sentence;
 *      * question words (איפה, كيف, where), which are the `question-words`
 *        group;
 *      * prepositions with a picturable spatial meaning (על, تحت, under),
 *        which are the `place` group. A beginner course teaches these with a
 *        picture of a cat and a table, and rightly;
 *      * yes and please (כן, نعم, yes), which are in `social`.
 *    Each of those is a word a learner can be shown and asked about. The rest
 *    are not.
 *
 * COLLISIONS ARE REAL AND ARE NOT RESOLVED HERE. Hebrew את is both the
 * accusative marker (rank 1 in this corpus) and "you" feminine; Arabic من is
 * both "from" and "who"; ما is both the negator/relativizer and "what". One
 * spelling, two jobs, and no tagger to tell them apart, so each is listed here
 * once, as the function word, and its content sense is simply not taught as a
 * flashcard. scripts/build-groups.ts prints every seed it dropped for that
 * reason so the choice stays visible rather than silent.
 */
import type { LanguageCode } from "@learn/lib/lang";

/**
 * Hebrew. Includes the bare one-letter prefixes, which the tokenizer leaves
 * behind as words of their own (ה and ש are both entries in the shipped
 * index), and the inflected preposition forms, which are a closed paradigm
 * rather than vocabulary.
 */
const HEBREW = [
  // Prefixes the tokenizer strands as standalone tokens.
  "ה", "ו", "ב", "ל", "כ", "מ", "ש", "שה", "וה", "כש", "לכש",
  // Case and role markers, and the bare prepositions with no spatial sense.
  "את", "של", "אל", "עם", "עד", "אצל", "בלי", "בשביל", "כמו", "כדי", "לפי",
  "בעד", "נגד", "אודות", "מתוך", "בתור",
  // Negation. יש and אין ("there is", "there is not") are in `core-verbs`:
  // they are the shortest complete sentence Hebrew has.
  "לא",
  // Conjunctions and complementizers.
  "כי", "אם", "אבל", "או", "אשר", "אלא", "למרות", "בגלל", "כאשר", "מפני",
  "ואם", "ולא", "וגם", "וכל", "ואז", "אז", "כך", "ככה", "לכן", "אחרת",
  // Degree, quantity and focus.
  "גם", "רק", "כבר", "עוד", "ועוד", "מאוד", "יותר", "הכי", "פחות", "הרבה",
  "קצת", "ממש", "בדיוק", "בעצם", "לפחות", "אפילו", "בכלל", "כלל", "כל",
  "בכל", "שום", "אף", "אי", "הנה", "משהו", "מישהו", "כלום", "אחר", "שוב",
  "הכול", "מן", "די", "כמעט", "מספיק", "מדי", "עדיין", "כאילו", "קודם",
  // Hedges.
  "אולי", "בטח", "כנראה", "בוודאי", "למעשה", "באמת", "נו", "בסדר",
  // Inflected prepositions: closed paradigms, learned with the preposition.
  "לי", "לך", "לו", "לה", "לנו", "לכם", "לכן", "להם", "להן",
  "אותי", "אותך", "אותו", "אותה", "אותנו", "אותכם", "אותם", "אותן",
  "בו", "בה", "בהם", "בהן", "בי", "בך", "בנו",
  "ממני", "ממך", "ממנו", "ממנה", "מהם", "מהן",
  "עליי", "עליך", "עליו", "עליה", "עלינו", "עליהם", "עליהן",
  "אליי", "אליך", "אליו", "אליה", "אלינו", "אליהם", "אליהן",
  "איתי", "איתך", "איתו", "איתה", "איתנו", "איתם", "איתן",
  // Clitic-plus-pronoun spellings that survive the tokenizer as one word.
  "שהוא", "שהיא", "שהם", "שלא", "שיש", "והוא", "והיא", "והם", "שזה", "שאני",
] as const;

/**
 * Arabic. The article ال is a prefix rather than a token, so it is not here;
 * src/lib/lang lists it as a prefix and the builder matches ال-forms through
 * that.
 */
const ARABIC = [
  // Bare prepositions and case/role markers with no spatial sense.
  "في", "من", "إلى", "عن", "مع", "ل", "ب", "ك", "عند", "لدى", "منذ", "خلال",
  "بسبب", "دون", "بدون", "غير", "مثل", "حسب", "نحو", "ضد",
  // Complementizers, conjunctions, relativizers.
  "أن", "إن", "أنه", "أنها", "أنك", "أنني", "إنه", "إنها", "و", "ف", "أو",
  "لكن", "ولكن", "بل", "لأن", "لأنه", "حتى", "إذا", "لو", "إذ", "أما", "كي",
  "لكي", "كما", "الذي", "التي", "الذين", "اللذان", "اللاتي", "ثم", "عندما",
  "بينما", "كلما", "إذن", "لذلك", "وفي", "ومن", "وقد",
  // Negation, tense and mood particles.
  "لا", "ما", "لم", "لن", "ليس", "ليست", "قد", "فقد", "سوف", "س", "ما",
  // Degree, quantity and focus.
  "كل", "جدا", "للغاية", "فقط", "أكثر", "أقل", "الكثير", "كثيرا", "بعض",
  "أي", "نفس", "أيضا", "تقريبا", "ربما", "حقا", "بالفعل", "لقد", "ها", "يا",
  "أخرى", "آخر", "أخر", "جميع", "قليلا", "تماما", "حسنا", "أيها", "ذات",
  "حيث", "كذلك", "المزيد", "أفضل", "حين", "يكن", "تكن", "معا", "ألا",
  "لكنها", "لكنه", "هيا", "العديد",
  // Inflected prepositions: closed paradigms.
  "لي", "لك", "له", "لها", "لهم", "لنا", "لكم",
  "به", "بها", "بهم", "بي", "بك", "بنا",
  "منه", "منها", "منهم", "مني", "منك", "منا",
  "عنه", "عنها", "عنهم",
  "إليه", "إليها", "إليهم", "إلي",
  "معه", "معها", "معهم", "معي", "معك",
  "عليه", "عليها", "عليهم", "علي", "عليك", "علينا",
  "لديه", "لديها", "لدي", "فيها", "فيه", "فيهم",
] as const;

/**
 * English. The hard cases are the words that are glue and content at once:
 * be/have/do are in `core-verbs` because a learner needs "is" immediately, and
 * in/on/under/over/up/down are in `place` because they are picturable. Only the
 * senses with no picture are here.
 */
const ENGLISH = [
  // Determiners and quantifiers.
  "the", "a", "an", "all", "some", "any", "every", "each", "both", "no",
  "none", "more", "most", "less", "much", "many", "few", "such", "same",
  "other", "another", "own", "enough", "several",
  // Conjunctions and complementizers.
  "and", "or", "but", "if", "so", "because", "that", "than", "then", "though",
  "although", "while", "unless", "whether", "since", "as", "yet", "nor",
  "however", "therefore", "besides",
  // Bare prepositions with no spatial sense.
  "of", "to", "for", "with", "from", "at", "by", "about", "without",
  "against", "among", "during", "per", "via", "upon", "onto", "unto",
  "into", "off", "through", "across", "along", "toward", "towards", "until",
  "till", "past",
  // Auxiliaries and the negator. be/have/do are in core-verbs. The contracted
  // forms are single tokens: src/lib/lang's English word pattern keeps the
  // apostrophe, so "don't" is one word and "don" + "t" never occur.
  "will", "would", "shall", "should", "could", "might", "may", "must",
  "been", "being", "am", "not", "can",
  "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't",
  "won't", "can't", "couldn't", "shouldn't", "wouldn't", "haven't", "hasn't",
  "hadn't", "it's", "that's", "there's", "i'm", "he's", "she's", "let's",
  "i'll", "we'll", "you'll", "he'll", "she'll", "they'll", "i've", "we've",
  "you've", "they've", "i'd", "we'd", "you'd", "he'd", "she'd", "they'd",
  // Degree, focus and hedges.
  "very", "too", "also", "just", "only", "still", "again", "quite", "almost",
  "rather", "even", "ever", "already", "indeed", "perhaps", "maybe", "else",
  "anyway", "somewhat", "really", "actually", "well", "ok", "okay",
  "never", "soon", "suddenly", "finally", "instead", "anymore", "away",
  // Pronoun forms that are never a lesson of their own. The subject pronouns
  // are in `pronouns`.
  "myself", "yourself", "himself", "herself", "itself", "ourselves",
  "themselves", "someone", "something", "anyone", "anything", "everyone",
  "everything", "nobody", "nothing",
] as const;

const SETS: Readonly<Record<LanguageCode, ReadonlySet<string>>> = {
  he: new Set(HEBREW),
  ar: new Set(ARABIC),
  en: new Set(ENGLISH),
};

/** The hand-written list for one language. Sorted, deduplicated, frozen. */
export const FUNCTION_WORDS: Readonly<Record<LanguageCode, readonly string[]>> = {
  he: Object.freeze([...SETS.he].sort()),
  ar: Object.freeze([...SETS.ar].sort()),
  en: Object.freeze([...SETS.en].sort()),
};

/**
 * Is this word grammatical glue in this language?
 *
 * The word is compared as given: strip marks and lowercase first if the caller
 * has raw text. Hebrew and Arabic are compared without nikud/tashkīl because
 * that is how the corpus index is keyed; English is compared lowercase.
 */
export function isFunctionWord(language: LanguageCode, word: string): boolean {
  return SETS[language].has(language === "en" ? word.toLowerCase() : word);
}

/**
 * The same ranking with the glue taken out, order preserved. This is the one
 * call a frequency-ordered lesson needs: everything else in this module is
 * about what to teach instead.
 */
export function withoutFunctionWords<T>(
  language: LanguageCode,
  entries: readonly T[],
  wordOf: (entry: T) => string,
): T[] {
  return entries.filter((entry) => !isFunctionWord(language, wordOf(entry)));
}
