/**
 * The theme catalogue and the one thing in this module that is a product
 * decision rather than a measurement: the order the groups are taught in.
 *
 * Pure. No corpus, no `node:fs`, safe to import from a client component.
 *
 * WHY NOT FREQUENCY ORDER. The corpus-frequency list is the wrong first
 * hundred words for a beginner. The head of the Hebrew list is
 *
 *   את לא על הוא של אני היא כל אבל עם כמו זה מה אחד אמר היה יש שלי שלו לי
 *
 * and `npm run groups:build` prints what that is made of, every run. Of those
 * commonest thirty Hebrew forms, 15 are function words by the narrow
 * definition in ./function-words, 9 more are pronouns or question words, and
 * exactly ONE — אמא — belongs to a theme a learner could be shown a picture
 * of. Arabic is the same shape (في, من, أن, على) and so is English (the, and,
 * a, to). Twenty words of grammar before one noun.
 *
 * Function words are not skipped. They are met in every sentence of every book,
 * which is where they are learned; they are simply not flashcards. The
 * `concrete` flag below marks the themes whose words can be put on a card with
 * a picture and no translation, and it is a judgement, not a measurement.
 *
 * THE ORDERING RULE. Earlier = lets the learner build a sentence sooner, not
 * = more common. A pronoun and a handful of verbs produce a sentence; a
 * colour, however frequent, produces a label. So: who (pronouns), does what
 * (verbs), asking (question words), and the words a small child names first
 * (family, food, body, home) come before the decorative sets (colours,
 * numbers, clothes), and the frequency remainder comes last of all.
 */
import type { ThemeId } from "./types";

export interface Theme {
  id: ThemeId;
  /** English name. The per-language name is in the seed file. */
  name: string;
  /** One line on why it sits where it does. Shown in the build log. */
  why: string;
  /**
   * Can a word of this theme be taught with a picture and no translation? Used
   * to measure how much of the frequency head is learnable that way, which is
   * the number this module exists because of. Hand-set, like everything else
   * about the themes.
   */
  concrete?: true;
}

/**
 * In teaching order. The array index + 1 is `WordGroup.order`, so this array
 * IS the ordering — there is no second place to keep it in step with.
 */
export const THEMES: readonly Theme[] = [
  { id: "pronouns", name: "People and pointing", why: "Every sentence needs a subject; I/you/he/she is the shortest route to one." },
  { id: "core-verbs", name: "Everyday verbs", why: "A pronoun plus one of these is already a sentence." },
  { id: "question-words", name: "Asking", why: "Eight words that turn a reader into a participant." },
  { id: "social", name: "Hello and thank you", why: "Tiny, closed set, used from the first minute." },
  { id: "family", name: "Family", why: "The nouns a child names first, and the ones a picture book is full of.", concrete: true },
  { id: "food", name: "Food and drink", why: "Concrete, picturable, and on the table three times a day.", concrete: true },
  { id: "body", name: "The body", why: "Pointable without a word of translation.", concrete: true },
  { id: "home", name: "Home", why: "The setting of most of the corpus; furnishes a sentence with places and objects.", concrete: true },
  { id: "place", name: "Where things are", why: "On, under, beside: the words that connect two nouns into a described scene." },
  { id: "describe", name: "Describing", why: "Adjectives multiply what the nouns above can say." },
  { id: "animals", name: "Animals", why: "Enormously frequent in children's books, and the easiest words to picture.", concrete: true },
  { id: "colours", name: "Colours", why: "A small closed set, but it labels rather than builds.", concrete: true },
  { id: "numbers", name: "Numbers", why: "Closed, ordered, and learnable as a chant rather than as vocabulary." },
  { id: "time", name: "Time", why: "Day, night, morning: needed to follow a story, not to make one." },
  { id: "nature", name: "Outdoors", why: "Sun, tree, rain. Common, concrete, rarely load-bearing in a first sentence.", concrete: true },
  { id: "feelings", name: "Feelings", why: "Abstract, so later, though they are what the stories are about." },
  { id: "clothes", name: "Clothes", why: "Concrete and picturable, but a narrow set that few sentences need.", concrete: true },
  { id: "objects", name: "Things", why: "A grab bag of concrete nouns; useful, unstructured.", concrete: true },
  { id: "core", name: "Common words", why: "The frequency remainder, function words removed. Earns its place by being common and nothing else." },
];

const BY_ID: ReadonlyMap<ThemeId, Theme> = new Map(THEMES.map((theme) => [theme.id, theme]));

export function themeById(id: ThemeId): Theme | undefined {
  return BY_ID.get(id);
}

/** 1-based teaching order, or `undefined` for an id that is not a theme. */
export function themeOrder(id: ThemeId): number | undefined {
  const index = THEMES.findIndex((theme) => theme.id === id);
  return index < 0 ? undefined : index + 1;
}

/**
 * Words per stage. The competing app the user showed us uses 7-8; eight is a
 * round number and the groups are ordered by frequency within themselves, so a
 * stage is always the commonest words of its theme that the learner has not
 * met.
 */
export const STAGE_SIZE = 8;

/** Chunks an ordered word list into stages. Pure; the last stage may be short. */
export function stages<T>(words: readonly T[], size: number = STAGE_SIZE): T[][] {
  if (size < 1) throw new Error(`stage size must be at least 1, got ${size}`);
  const out: T[][] = [];
  for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size));
  return out;
}
