/**
 * The grouping itself. PURE: no `node:fs`, no corpus reading, no clock. Given
 * a corpus summary and the curated seeds it returns the groups, so the whole
 * thing is testable without a 500-book corpus on disk. scripts/build-groups.ts
 * supplies the corpus and writes the result; this file decides what goes where.
 *
 * WHAT IS MEASURED AND WHAT IS NOT. Honest accounting, because the output
 * looks far more derived than it is:
 *
 *   hand-written   which words belong to which theme (../seeds), which words
 *                  are glue (../function-words), and the order of the themes
 *                  (../themes).
 *   measured       whether a seed occurs in the corpus at all, how often, in
 *                  how many books, which prefixed spellings it occurs as, the
 *                  order of words inside a group, and the entire membership of
 *                  the `core` group.
 *
 * So: eighteen curated groups whose admission and ordering are data-driven, and
 * one group that is nothing but data.
 *
 * THE PREFIX TRICK, which is the one place a curated list gets real help from
 * the corpus. A seed is written bare — מים, ماء, water — but the corpus writes
 * it with particles glued on: המים, ובמים, الماء, وبالماء. Rather than list
 * every spelling by hand, `admit` tries the seed plus each attachable prefix
 * from src/lib/lang and counts every variant the corpus actually contains.
 * That is why the Arabic seeds can be written without ال. It is a frequency
 * union, not morphology: وبال on a word that merely starts with those letters
 * would be counted too, and the recorded `forms` make that visible.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { rulesFor } from "@learn/lib/lang";
import type { Lemma } from "@learn/lib/types";

import { FUNCTION_WORDS, isFunctionWord } from "./function-words";
import type { SeedSet } from "./seeds/set";
import { THEMES } from "./themes";
import type { GroupWord, ThemeId, WordGroup } from "./types";

/** What the builder needs to know about the corpus. One entry per surface form. */
export interface CorpusWord {
  /** Occurrences across the corpus. */
  count: number;
  /** Ids of the books it occurs in. */
  books: ReadonlySet<string>;
}

/** Surface form -> its corpus statistics. Marks already stripped. */
export type CorpusIndex = ReadonlyMap<string, CorpusWord>;

/** Turns a surface form into the key coverage counts. Identity where there is
 *  no normalizer; for Hebrew, src/lib/vocab's prefix heuristic. */
export type Normalizer = (word: string) => Lemma;

export interface BuildOptions {
  language: LanguageCode;
  corpus: CorpusIndex;
  seeds: SeedSet;
  /** Defaults to the identity function. */
  normalize?: Normalizer;
  /**
   * A word joins the `core` frequency group only if it appears in at least
   * this many books. The guard is against proper nouns and one-book oddities:
   * on the Hebrew corpus שנטי, غوم and משה all rank inside the first 150 forms
   * on the strength of one or two books each. It does not catch a name that is
   * genuinely spread across the library, and nothing here can.
   */
  coreMinBooks?: number;
  /** How many words the `core` group holds. */
  coreSize?: number;
  /**
   * Hand-written words the frequency group must never teach: proper names the
   * book-spread guard does not catch, and tokenizer artifacts. Seeds are
   * checked against it too, so a name cannot be smuggled in by hand either.
   * Defaults to the list in the language's seed file.
   */
  exclude?: readonly string[];
  /**
   * Looks up the Hebrew word that most often shares a page with an Arabic one.
   * Optional and diagnostic; see `GroupWord.alignedHe`.
   */
  alignedHe?: (word: string) => { word: string; dice: number } | undefined;
}

/**
 * The shortest admissible word, per language. In Hebrew and Arabic a one-letter
 * "word" is a particle the tokenizer stranded — ה, ש and ג are all entries in
 * the shipped Hebrew index — so two is the floor. English has two real
 * one-letter words, "I" and "a", and "I" is the pronoun a first sentence needs
 * most, so the floor there is one. Keyed off whether the language glues
 * particles onto words at all, which src/lib/lang already records.
 */
function minWordLength(language: LanguageCode): number {
  return rulesFor(language).prefixes.length > 0 ? 2 : 1;
}

export const DEFAULT_CORE_MIN_BOOKS = 8;
export const DEFAULT_CORE_SIZE = 200;

/** Why a seed did not make it into a group. */
export type DropReason = "absent" | "function-word" | "duplicate" | "too-short" | "excluded";

export interface DroppedSeed {
  theme: ThemeId;
  word: string;
  reason: DropReason;
  /** For "duplicate": the theme that got it first. */
  heldBy?: ThemeId;
}

export interface BuildReport {
  groups: WordGroup[];
  dropped: DroppedSeed[];
  /** Hebrew: seeds whose coverage key is not their own spelling. */
  mangled: { word: string; lemma: Lemma }[];
}

/**
 * Every spelling of `word` the corpus contains: the word itself plus each
 * attachable prefix from the language registry. Longest prefixes are tried
 * first there, but order does not matter here because every match is counted.
 */
function spellings(
  word: string,
  language: LanguageCode,
  corpus: CorpusIndex,
  reserved: ReadonlySet<string>,
): string[] {
  const found: string[] = [];
  if (corpus.has(word)) found.push(word);
  for (const prefix of rulesFor(language).prefixes) {
    const variant = `${prefix}${word}`;
    if (!corpus.has(variant)) continue;
    // A spelling that is a word in its own right is not a spelling of this
    // one. Hebrew makes this bite hard, because so many of its content words
    // begin with a particle letter: without this guard יד swallows ליד
    // ("beside"), בן swallows לבן ("white"), לב swallows כלב ("dog") and מה
    // swallows למה ("why") — four real words lost to the heuristic, and the
    // frequency of each wrongly added to an unrelated one.
    if (reserved.has(variant)) continue;
    found.push(variant);
  }
  return found;
}

/**
 * The bare words `form` could be, if one attachable prefix were taken off it.
 * A frequency union in reverse, and wrong in the same way `spellings` is: ושוב
 * really is ו + שוב, and שולחן merely begins with ש. The callers below only
 * use it to decide whether a form adds anything the learner is not already
 * being taught, where a false positive costs one word of the `core` group and
 * a false negative costs a duplicate.
 */
function prefixBases(form: string, language: LanguageCode): string[] {
  const out: string[] = [];
  for (const prefix of rulesFor(language).prefixes) {
    if (!form.startsWith(prefix)) continue;
    const base = form.slice(prefix.length);
    if (base.length >= 2) out.push(base);
  }
  return out;
}

/**
 * Admits one seed, or reports why not. The returned word carries the union of
 * its spellings' counts and books, so a noun that the corpus only ever writes
 * with the article still gets in with a true frequency.
 */
function admit(
  word: string,
  language: LanguageCode,
  corpus: CorpusIndex,
  normalize: Normalizer,
  reserved: ReadonlySet<string>,
): GroupWord | DropReason {
  if (word.length < minWordLength(language)) return "too-short";
  if (isFunctionWord(language, word)) return "function-word";

  const forms = spellings(word, language, corpus, reserved);
  if (forms.length === 0) return "absent";

  let count = 0;
  const books = new Set<string>();
  for (const form of forms) {
    const stats = corpus.get(form);
    if (!stats) continue;
    count += stats.count;
    for (const book of stats.books) books.add(book);
  }

  const lemma = normalize(word);
  const entry: GroupWord = {
    word,
    lemma,
    count,
    bookCount: books.size,
    books: [...books].sort(),
    // `word` first, then the prefixed variants in a stable order.
    forms: [word, ...forms.filter((form) => form !== word).sort()],
  };
  if (lemma !== word) entry.lemmaDiffers = true;
  return entry;
}

/** Commonest first; ties broken on the spelling so a rebuild is byte-stable. */
function byFrequency(a: GroupWord, b: GroupWord): number {
  return b.count - a.count || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0);
}

/**
 * The groups for one language, in teaching order.
 *
 * A word belongs to exactly one group: the earliest theme in ../themes that
 * claims it. "yesterday" is time, not a describing word, because time comes
 * first — and every such collision is in the returned `dropped` list rather
 * than being silently resolved.
 */
export function buildGroups(options: BuildOptions): BuildReport {
  const {
    language,
    corpus,
    seeds,
    normalize = (word) => word,
    coreMinBooks = DEFAULT_CORE_MIN_BOOKS,
    coreSize = DEFAULT_CORE_SIZE,
    exclude = seeds.exclude ?? [],
    alignedHe,
  } = options;

  const excluded = new Set(exclude);
  /**
   * Every spelling that belongs to something else: all the seeds of every
   * theme, the excluded names, and the function words. `spellings` will not
   * hand any of these to a different word as a prefixed variant of it, which
   * makes admission independent of the order the themes happen to be in.
   */
  const reserved = new Set<string>([
    ...Object.values(seeds.words).flatMap((list) => [...(list ?? [])]),
    ...excluded,
    ...FUNCTION_WORDS[language],
  ]);

  const dropped: DroppedSeed[] = [];
  const mangled: { word: string; lemma: Lemma }[] = [];
  const claimedBy = new Map<string, ThemeId>();
  const groups: WordGroup[] = [];

  THEMES.forEach((theme, index) => {
    const order = index + 1;
    const nativeName = seeds.nativeNames[theme.id] ?? theme.name;

    if (theme.id === "core") {
      groups.push({
        id: "core",
        name: theme.name,
        nativeName,
        order,
        method: "frequency",
        words: coreWords({
          language,
          corpus,
          normalize,
          claimedBy,
          excluded,
          minBooks: coreMinBooks,
          size: coreSize,
        }),
      });
      return;
    }

    const list = seeds.words[theme.id];
    if (!list) return;

    const words: GroupWord[] = [];
    for (const seed of list) {
      const held = claimedBy.get(seed);
      if (held) {
        dropped.push({ theme: theme.id, word: seed, reason: "duplicate", heldBy: held });
        continue;
      }
      if (excluded.has(seed)) {
        dropped.push({ theme: theme.id, word: seed, reason: "excluded" });
        continue;
      }
      const result = admit(seed, language, corpus, normalize, reserved);
      if (typeof result === "string") {
        dropped.push({ theme: theme.id, word: seed, reason: result });
        continue;
      }
      // Claim every spelling that was counted towards this word, not just the
      // seed. Without this the article-ful form re-enters the frequency group
      // as if it were a new word: ماء is taught in `food` and الماء, whose 98
      // occurrences were already counted into it, came back as the second
      // commonest thing left to learn.
      for (const form of result.forms) claimedBy.set(form, theme.id);
      if (result.lemmaDiffers) mangled.push({ word: result.word, lemma: result.lemma });
      if (alignedHe) {
        const aligned = alignedHe(result.word);
        if (aligned) result.alignedHe = aligned;
      }
      words.push(result);
    }

    words.sort(byFrequency);
    groups.push({ id: theme.id, name: theme.name, nativeName, order, method: "curated", words });
  });

  return { groups, dropped, mangled };
}

/**
 * The only group the corpus chooses by itself: the commonest words that are
 * neither glue nor already taught. No theme, no claim to coherence — it is
 * the frequency list with the two things wrong with it removed, and it is
 * taught last for that reason.
 */
/**
 * The only group the corpus chooses by itself: the commonest words that are
 * neither glue nor already taught, nor one particle away from either. No
 * theme, no claim to coherence — it is the frequency list with the two things
 * wrong with it removed, and it is taught last for that reason.
 *
 * WHAT IT STILL GETS WRONG, because nothing here can fix it without a lexicon:
 *
 *  - PROPER NAMES. The book-spread guard catches a name confined to one or two
 *    books (شانتي, غوم), and misses one that is spread across the library: משה
 *    appears 139 times in 31 books and ranks seventh. Those are in the
 *    hand-written `exclude` list, which is a patch and reads like one.
 *  - INFLECTION. קרא, קראה, קראו, קוראים and לקרוא are five entries for one
 *    verb, and nothing in this project can merge them. The Hebrew prefix
 *    heuristic strips particles, not morphology.
 */
interface CoreOptions {
  language: LanguageCode;
  corpus: CorpusIndex;
  normalize: Normalizer;
  claimedBy: ReadonlyMap<string, ThemeId>;
  excluded: ReadonlySet<string>;
  minBooks: number;
  size: number;
}

function coreWords(options: CoreOptions): GroupWord[] {
  const { language, corpus, normalize, claimedBy, excluded, minBooks, size } = options;

  const uninteresting = (word: string): boolean =>
    claimedBy.has(word) || excluded.has(word) || isFunctionWord(language, word);

  const candidates: GroupWord[] = [];
  const shortest = minWordLength(language);
  for (const [form, stats] of corpus) {
    if (form.length < shortest) continue;
    if (stats.books.size < minBooks) continue;
    if (uninteresting(form)) continue;
    // ...and nor is a form that is one particle away from something already
    // taught or deliberately excluded: ואת is את, השמיים is שמיים, بصفرו is a
    // name. Measured on the Hebrew corpus this drops 31 of the first 200.
    if (prefixBases(form, language).some(uninteresting)) continue;

    const lemma = normalize(form);
    // A form that normalizes onto a word already taught, or onto glue, adds
    // nothing: coverage would credit it to that lemma anyway.
    if (lemma !== form && uninteresting(lemma)) continue;

    const entry: GroupWord = {
      word: form,
      lemma,
      count: stats.count,
      bookCount: stats.books.size,
      books: [...stats.books].sort(),
      forms: [form],
    };
    if (lemma !== form) entry.lemmaDiffers = true;
    candidates.push(entry);
  }
  candidates.sort(byFrequency);

  // Second pass, now that the candidate set is known: keep the bare form and
  // drop the particle-ful one, so ופתאום does not follow פתאום into the list.
  const chosen = new Set(candidates.map((entry) => entry.word));
  return candidates
    .filter((entry) => !prefixBases(entry.word, language).some((base) => chosen.has(base)))
    .slice(0, size);
}

/**
 * What the head of a raw frequency ranking is actually made of. The
 * measurement this whole module rests on, so the build script prints it every
 * run rather than leaving it as an assertion in a comment.
 *
 * `groups` must be the built groups for the same language, because the only
 * way to say "this word is a picturable noun" here is to look up which theme
 * claimed it — which is a hand-written answer, honestly labelled as one by
 * `Theme.concrete` and `WordGroup.method`.
 */
export interface HeadComposition {
  /** Forms examined. May be shorter than asked for on a small corpus. */
  head: number;
  /** In the hand-written function-word list. */
  functionWords: number;
  /** Pronouns and question words: grammar a learner is still taught. */
  grammarTaught: number;
  /** In a theme marked `concrete`: teachable with a picture and no words. */
  concrete: number;
  /** Everything else — verbs, adverbs, names, the frequency remainder. */
  other: number;
}

export function headComposition(
  language: LanguageCode,
  ranked: readonly string[],
  head: number,
  groups: readonly WordGroup[],
): HeadComposition {
  const themeOf = new Map<string, ThemeId>();
  for (const group of groups) {
    for (const word of group.words) {
      for (const form of word.forms) themeOf.set(form, group.id);
    }
  }
  const concreteThemes = new Set(
    THEMES.filter((theme) => theme.concrete).map((theme) => theme.id),
  );
  const grammarThemes = new Set<ThemeId>(["pronouns", "question-words"]);

  const slice = ranked.slice(0, head);
  const composition: HeadComposition = {
    head: slice.length,
    functionWords: 0,
    grammarTaught: 0,
    concrete: 0,
    other: 0,
  };
  for (const word of slice) {
    const theme = themeOf.get(word);
    if (isFunctionWord(language, word)) composition.functionWords += 1;
    else if (theme && grammarThemes.has(theme)) composition.grammarTaught += 1;
    else if (theme && concreteThemes.has(theme)) composition.concrete += 1;
    else composition.other += 1;
  }
  return composition;
}

/**
 * How well the Arabic curation and the Hebrew curation agree, judged by page
 * alignment and nothing else.
 *
 * This is the closest thing in the project to an independent check on a
 * hand-written seed list. Two people — the same person, in fact — wrote the
 * Arabic lists and the Hebrew lists. The page alignment was computed from the
 * corpus with no reference to either. So for each Arabic word, asking whether
 * its page-aligned Hebrew partner was ALSO curated, and into the SAME theme,
 * tests the two lists against each other through a third thing that knows
 * about neither.
 *
 * Measured on this corpus: of 329 curated Arabic words that have an alignment,
 * 178 point at a Hebrew word that is also taught, and 138 of those 178 (77%)
 * land in the same theme. That is evidence the curation is not arbitrary. It
 * is NOT evidence that the alignment is a translation — the 151 whose partner
 * is not a taught word include نجم ("star") aligned to החרסינה ("the
 * porcelain"), two words that happen to share one book.
 */
export interface AlignmentAgreement {
  /** Curated words carrying an alignment. */
  aligned: number;
  /** Of those, how many align to a word the reference language also teaches. */
  partnerTaught: number;
  /** Of those, how many align into the same theme. */
  sameTheme: number;
}

export function alignmentAgreement(
  groups: readonly WordGroup[],
  reference: readonly WordGroup[],
): AlignmentAgreement {
  const themeOf = new Map<string, ThemeId>();
  for (const group of reference) {
    for (const word of group.words) {
      for (const form of word.forms) if (!themeOf.has(form)) themeOf.set(form, group.id);
    }
  }
  const result: AlignmentAgreement = { aligned: 0, partnerTaught: 0, sameTheme: 0 };
  for (const group of groups) {
    // The frequency group is not curated, so it says nothing about agreement.
    if (group.method !== "curated") continue;
    for (const word of group.words) {
      if (!word.alignedHe) continue;
      result.aligned += 1;
      const theme = themeOf.get(word.alignedHe.word);
      if (!theme) continue;
      result.partnerTaught += 1;
      if (theme === group.id) result.sameTheme += 1;
    }
  }
  return result;
}

/**
 * How much of a frequency ranking's head the function-word list accounts for.
 * The narrow version of the above, kept because it needs no built groups.
 */
export function functionWordShare(
  language: LanguageCode,
  ranked: readonly string[],
  head: number,
): { head: number; functionWords: number } {
  const slice = ranked.slice(0, head);
  return {
    head: slice.length,
    functionWords: slice.filter((word) => isFunctionWord(language, word)).length,
  };
}
