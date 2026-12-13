/**
 * OFFLINE meaning builder.  `npm run meanings:build`  (never at request time)
 *
 * Writes what src/lib/meaning reads:
 *
 *   src/lib/meaning/data/he.json   MeaningFile
 *   src/lib/meaning/data/ar.json
 *   src/lib/meaning/data/en.json
 *
 * WHAT PROBLEM THIS SOLVES. `src/lib/groups` knows which ~820 words per
 * language are worth teaching and in what order. `src/lib/components/lesson`
 * needs, for each of them, something true to put beside the word. Nothing
 * joined the two, and the glossary runs the wrong way: it was built `he -> ar`
 * and `he -> en`, and a Hebrew speaker learning Arabic needs `ar -> he`.
 *
 * FOUR SOURCES, IN DESCENDING ORDER OF TRUST, and the build records which one
 * answered for every single word so no screen can present the weakest as the
 * strongest.
 *
 *  1. THE FORWARD GLOSS, for `he -> ar` and `he -> en`. Read through
 *     `lookup()`, the same rule src/lib/gloss serves with, at the same
 *     GLOSS_MIN_CONFIDENCE. Hand-calibrated at 97% on 120 entries.
 *
 *  2. THE INVERTED GLOSS, for `ar -> he` and `en -> he`. The evidence that
 *     כלב means كلب is also evidence that كلب means כלב, and
 *     `confidence()` in src/lib/gloss/score.ts is SYMMETRIC — Dice is
 *     symmetric and the two Model 1 terms exchange places — so the score
 *     survives inversion unchanged. What does not survive is the competition:
 *     the forward artifact keeps at most MAX_CANDIDATES per Hebrew word, so
 *     inverting gives, for one Arabic word, only the Hebrew words that
 *     happened to name it, and a frequent Hebrew word is the top candidate for
 *     many Arabic ones. That is a real cost and it is measured, not assumed:
 *     `--sample` prints a stratified sample for hand-checking and the result
 *     is recorded in docs/ARCHITECTURE.md.
 *
 *     ONLY THE SPELLING-KEYED SIDE IS INVERTED unless `INVERT_LEMMAS=1`. The
 *     lemma-keyed index is the dense-but-sometimes-wrong one — `normalize`
 *     merges לב and כלב — and in the forward direction a wrong lemma entry
 *     costs a refused answer, while INVERTED it would land on the Hebrew word
 *     the learner memorizes. `lookup()`'s own rule is "the lemma may amplify
 *     what the spelling says, never supply it", and this is that rule read
 *     backwards.
 *
 *  3. THEME CORROBORATION. The three seed lists in src/lib/groups/seeds are
 *     parallel and hand-written: the Arabic and Hebrew words sit in the same
 *     19 themes. Where an inverted gloss lands on a Hebrew word that is in the
 *     SAME theme as the Arabic word being glossed, two unrelated witnesses
 *     agree — a statistical alignment and a person's judgement — and the
 *     meaning is marked `inverted-theme`. A DISAGREEMENT is not treated as
 *     evidence against the gloss, and the hand check says why: every
 *     theme-conflicting entry in the sample was still a correct meaning, and
 *     the conflicts are two hand-written lists filing the same word under
 *     different headings (هناك under verbs, שם under places).
 *
 *  4. THE CORPUS ILLUSTRATION. 6,373 of 6,426 pages carry one. For a concrete
 *     noun a picture conveys the meaning with no detour through the learner's
 *     first language at all, which is better teaching than a gloss AND the one
 *     thing a text-only competitor cannot copy. A word with a picture is
 *     teachable even with no gloss.
 *
 * NOT USED AS AN ANSWER: `GroupWord.alignedHe`. Its own author measured it as
 * about half junk (نجم~החרסינה, "star"~"the porcelain") and wrote that it must
 * not be shown to a learner as a translation. This build reads it only to
 * report how often it agrees with a gloss that came from somewhere else.
 *
 * Deterministic: no clock in the output but the build day, every tie broken on
 * a string. A rebuild of an unchanged corpus is byte-identical.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { type LanguageCode, isLanguageCode, rulesFor } from "@learn/lib/lang";
// Not from "@learn/lib/gloss": that module is `server-only` and throws under tsx.
import { GLOSS_MIN_CONFIDENCE } from "@learn/lib/gloss/score";
import { fold } from "@learn/lib/gloss/normalize";
import { type GlossCandidate, type GlossTable, lookup } from "@learn/lib/gloss/score";
import { THEMES } from "@learn/lib/groups/themes";
import type { GroupWord, GroupsFile, ThemeId } from "@learn/lib/groups/types";
import { SEEDS } from "@learn/lib/groups/seeds";
import { transliterateWord } from "@learn/lib/translit";
import type {
  Meaning,
  MeaningFile,
  MeaningSource,
  WordMeaning,
  WordPicture,
} from "@learn/lib/meaning/types";

// --------------------------------------------------------------------------
// Paths and parameters
// --------------------------------------------------------------------------

const SCRIPT_DIR = resolve(fileURLToPath(import.meta.url), "..");
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_DIR = join(PROJECT_ROOT, "src", "lib", "meaning", "data");
const GROUPS_DIR = join(PROJECT_ROOT, "src", "lib", "groups", "data");
const GLOSS_DIR = join(PROJECT_ROOT, "src", "lib", "gloss", "data");

/** Sibling mystory checkout by default; override with MYSTORY_DATA_DIR. */
const CORPUS_DIR =
  process.env.MYSTORY_DATA_DIR ?? resolve(PROJECT_ROOT, "..", "data", "books");

const LANGUAGES: readonly LanguageCode[] = ["he", "ar", "en"];

/** The directions a table exists for, as `<from>-<to>`. */
const FORWARD: readonly { from: LanguageCode; to: LanguageCode }[] = [
  { from: "he", to: "ar" },
  { from: "he", to: "en" },
];

/** See the header, source 2: off by default, on with INVERT_LEMMAS=1. */
const INVERT_LEMMAS = process.env.INVERT_LEMMAS === "1";

/**
 * Themes whose words can be taught from a picture alone. Hand-set in
 * src/lib/groups/themes.ts and read here rather than restated: a picture of a
 * page does not teach "after", "how" or "quietly", and offering one as the
 * meaning of an abstract word would be exactly the invented meaning the brief
 * forbids.
 */
const CONCRETE: ReadonlySet<string> = new Set(
  THEMES.filter((theme) => theme.concrete).map((theme) => theme.id),
);

/**
 * TWO PREFIXES NAMED PER LANGUAGE, AND THE MEASUREMENT THAT JUSTIFIES THEM.
 *
 * An inverted gloss hands back whatever Hebrew SPELLING the aligner matched,
 * article and all: قرد came back as הקוף, "the monkey". That is not wrong, but
 * קוף is the word, and 102 of the 593 inverted glosses arrived that way.
 *
 * The obvious fix — run `src/lib/lang`'s prefix list over the answer and keep
 * whatever bare word falls out — was built and MEASURED, and it is a disaster.
 * Against the hand-written word lists it turned "drink" into תות
 * (strawberry, from לשתות), "build" into בנות (girls, from לבנות) and
 * "immediately" into יד (hand, from מיד). That is the same failure
 * src/lib/groups/seeds/he.ts records for `normalize`: a Hebrew content word
 * very often begins with a letter that is also a particle.
 *
 * Restricted to the DEFINITE ARTICLE, and only where the remainder is itself a
 * word a person put in a seed list, all 102 strips are correct and none of the
 * three failures above happens: ב, ל, מ and כ change what a word means and ה
 * does not. So this table names the article and the conjunction, per language,
 * with that measurement behind it rather than a rule about letters — and
 * `src/lib/lang` stays the only place that knows about direction, word
 * patterns and marks. A `definiteArticle` field there would be the right home
 * for this eventually; that file is not this script's to edit, so it is
 * flagged in the report instead.
 *
 * The CONJUNCTION is here to reject rather than to strip. ו- glued to the
 * front of a Hebrew gloss produces "and she waited" where the learner asked
 * what "waited" means, and taking it off is the same gamble as above (ורוד is
 * "pink", not "and pink"). So a gloss that begins with it and is not itself a
 * hand-written word is DROPPED. It cost 3 entries of 346 and removed 3
 * sentences masquerading as words.
 */
// The ARTICLE half of the note above is enforced inside `tidy()`, which has
// the curated word list and the theme to judge with; there is no constant
// for it here, and there was one that nothing read.
const CONJUNCTION: Readonly<Partial<Record<LanguageCode, string>>> = { he: "ו", ar: "و" };

// --------------------------------------------------------------------------
// The corpus, as it sits on disk
// --------------------------------------------------------------------------

interface StoredPage {
  index?: number;
  text?: string;
  textNikud?: string;
  originalText?: string;
  image?: string | null;
  imageAlt?: string | null;
  translation?: { text?: string } | null;
  extraTranslations?: Record<string, { text?: string } | undefined> | null;
}

interface StoredBook {
  id: string;
  status?: string | null;
  language?: string | null;
  originalLanguage?: string | null;
  translation?: { language?: string | null } | null;
  pages?: StoredPage[] | null;
}

/**
 * `--no-pictures` builds the glosses alone, with no corpus in reach.
 *
 * It exists because the gloss tables and the group lists are IN this
 * repository and the corpus is a sibling checkout that may not be: a
 * contributor who only has this repo can still rebuild and typecheck the
 * artifact. It is not the normal path and the log says so, because without the
 * corpus there are no illustrations, no vocalized spellings and therefore no
 * transliteration — which is most of what makes a word teachable.
 */
const WITHOUT_PICTURES = process.argv.includes("--no-pictures");

function readCorpus(): StoredBook[] {
  if (WITHOUT_PICTURES) {
    console.log("--no-pictures: no corpus read; no illustrations, marks or transliteration.");
    return [];
  }
  if (!existsSync(CORPUS_DIR)) {
    throw new Error(
      `corpus not found at ${CORPUS_DIR} — point MYSTORY_DATA_DIR at the mystory checkout's` +
        " data/books, or pass --no-pictures to build the glosses alone",
    );
  }
  const books: StoredBook[] = [];
  for (const entry of readdirSync(CORPUS_DIR, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : 1,
  )) {
    if (!entry.isDirectory()) continue;
    const file = join(CORPUS_DIR, entry.name, "book.json");
    if (!existsSync(file)) continue;
    books.push(JSON.parse(readFileSync(file, "utf8")) as StoredBook);
  }
  return books;
}

/**
 * One language's text on one page, as `scripts/build-groups.ts` reads it —
 * same three places, same joining — so the forms this build sees are the forms
 * that artifact's words came from. Read that script's header before changing
 * this: English is not just `originalText`, and Arabic is not the `language`
 * column.
 */
function pageTexts(book: StoredBook, page: StoredPage, language: LanguageCode): string[] {
  const parallel = book.translation?.language === language;
  const original = book.originalLanguage === language;
  return [
    language === "he" ? page.text : undefined,
    original ? page.originalText : undefined,
    parallel ? page.translation?.text : undefined,
    page.extraTranslations?.[language]?.text,
  ].filter((text): text is string => typeof text === "string" && text.length > 0);
}

/**
 * The same page's text WITH its reading marks, where the corpus stores a
 * second, vocalized copy. Hebrew keeps the pointed text in its own column;
 * Arabic carries tashkīl inline in the text itself, so the ordinary text is
 * already the marked one. English has nothing to mark.
 */
function markedTexts(book: StoredBook, page: StoredPage, language: LanguageCode): string[] {
  if (language === "he") return page.textNikud ? [page.textNikud] : [];
  if (language === "en") return [];
  return pageTexts(book, page, language);
}

/**
 * Words of one string, using ONLY the patterns in src/lib/lang. Returns the
 * RAW match beside the bare key, so the commonest vocalized spelling can be
 * recovered. `scripts/build-groups.ts` keys the artifact on the bare form, so
 * that is what has to be the key here too.
 */
function wordsOf(text: string, language: LanguageCode): { raw: string; bare: string }[] {
  if (!text) return [];
  const rules = rulesFor(language);
  // A /g regex carries lastIndex; copy rather than reason about it.
  const pattern = new RegExp(rules.word.source, rules.word.flags);
  const marks = rules.marks ? new RegExp(rules.marks.source, rules.marks.flags) : undefined;
  const out: { raw: string; bare: string }[] = [];
  for (const raw of text.match(pattern) ?? []) {
    let bare = marks ? raw.replace(marks, "") : raw;
    if (language === "en") bare = bare.toLowerCase();
    if (bare.length > 0) out.push({ raw, bare });
  }
  return out;
}

// --------------------------------------------------------------------------
// What one pass over the corpus yields per language
// --------------------------------------------------------------------------

interface PictureCandidate extends WordPicture {
  /**
   * Distinct words on the page the picture illustrates. FEWER IS BETTER and it
   * is the primary ranking: one illustration beside four words is very likely
   * to be about one of them, and the same illustration beside sixty words is
   * about the story. Nothing here looks at the picture, so this is the only
   * signal available that the picture has anything to do with the word.
   */
  words: number;
}

interface LanguagePass {
  /** bare form -> commonest raw spelling that carries marks, if any. */
  marked: Map<string, string>;
  /** bare form -> the best illustration found for it. */
  picture: Map<string, PictureCandidate>;
  /** Pages that carried this language at all, for the report. */
  pages: number;
  /** Pages with both this language and an illustration. */
  illustrated: number;
}

function walk(corpus: readonly StoredBook[], language: LanguageCode): LanguagePass {
  const markedCounts = new Map<string, Map<string, number>>();
  const picture = new Map<string, PictureCandidate>();
  let pages = 0;
  let illustrated = 0;

  for (const book of corpus) {
    // A picture is served through /media, which refuses anything that is not
    // published. Offering one from an unpublished book would render a broken
    // image, so those pages are not candidates.
    const servable = book.status === "published";

    (book.pages ?? []).forEach((page, position) => {
      const texts = pageTexts(book, page, language);
      if (texts.length === 0) return;
      pages += 1;

      for (const text of markedTexts(book, page, language)) {
        for (const { raw, bare } of wordsOf(text, language)) {
          if (raw === bare) continue;
          let counts = markedCounts.get(bare);
          if (!counts) {
            counts = new Map<string, number>();
            markedCounts.set(bare, counts);
          }
          counts.set(raw, (counts.get(raw) ?? 0) + 1);
        }
      }

      const image = page.image ?? undefined;
      if (!image || !servable) return;
      illustrated += 1;

      const onPage = new Set(texts.flatMap((text) => wordsOf(text, language)).map((w) => w.bare));
      const alt = page.imageAlt ?? undefined;
      const candidate: PictureCandidate = {
        bookId: book.id,
        pageIndex: page.index ?? position,
        image,
        ...(alt ? { alt } : {}),
        words: onPage.size,
      };

      for (const word of onPage) {
        const held = picture.get(word);
        if (!held || better(candidate, held)) picture.set(word, candidate);
      }
    });
  }

  const marked = new Map<string, string>();
  for (const [bare, counts] of markedCounts) {
    const ranked = [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
    );
    const best = ranked[0];
    if (best) marked.set(bare, best[0]);
  }

  return { marked, picture, pages, illustrated };
}

/** Fewest words on the page, then a described picture, then a stable key. */
function better(a: PictureCandidate, b: PictureCandidate): boolean {
  if (a.words !== b.words) return a.words < b.words;
  const altDelta = Number(Boolean(a.alt)) - Number(Boolean(b.alt));
  if (altDelta !== 0) return altDelta > 0;
  const keyA = `${a.bookId}#${a.pageIndex}`;
  const keyB = `${b.bookId}#${b.pageIndex}`;
  return keyA < keyB;
}

// --------------------------------------------------------------------------
// The gloss tables, forwards and backwards
// --------------------------------------------------------------------------

function glossTable(from: LanguageCode, to: LanguageCode): GlossTable | undefined {
  const file = join(GLOSS_DIR, `${from}-${to}.json`);
  if (!existsSync(file)) return undefined;
  const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
  return parsed as GlossTable;
}

/** One inverted entry: a word of the target language and what it is evidence for. */
interface Inverted {
  /** The source-language word (Hebrew, in every table built so far). */
  word: string;
  confidence: number;
  pairs: number;
  /** True when it came from the lemma-keyed index rather than the spelling one. */
  fromLemma: boolean;
}

/**
 * The table read backwards, keyed two ways: by the target form the artifact
 * stores (folded and prefix-stripped, so a key can be a fragment — Arabic كلب
 * loses its ك) and by `fold(display)`, the real spelling the corpus writes,
 * which is what a curated seed actually looks like. The display key is tried
 * first for exactly that reason.
 */
function invert(table: GlossTable, to: LanguageCode): Map<string, Inverted[]> {
  const out = new Map<string, Inverted[]>();
  const add = (key: string, value: Inverted): void => {
    if (key.length === 0) return;
    const held = out.get(key);
    if (held) held.push(value);
    else out.set(key, [value]);
  };

  const sides: { index: Record<string, GlossCandidate[]>; fromLemma: boolean }[] = [
    { index: table.forms, fromLemma: false },
  ];
  if (INVERT_LEMMAS) sides.push({ index: table.entries, fromLemma: true });

  for (const side of sides) {
    for (const key of Object.keys(side.index).sort()) {
      for (const candidate of side.index[key] ?? []) {
        const value: Inverted = {
          word: key,
          confidence: candidate.confidence,
          pairs: candidate.pairs,
          fromLemma: side.fromLemma,
        };
        add(fold(candidate.display, to), value);
        add(candidate.word, value);
      }
    }
  }

  for (const list of out.values()) {
    list.sort(
      (a, b) =>
        b.confidence - a.confidence ||
        Number(a.fromLemma) - Number(b.fromLemma) ||
        (a.word < b.word ? -1 : a.word > b.word ? 1 : 0),
    );
  }
  return out;
}

// --------------------------------------------------------------------------
// The build
// --------------------------------------------------------------------------

function groupsFile(language: LanguageCode): GroupsFile {
  const file = join(GROUPS_DIR, `${language}.json`);
  if (!existsSync(file)) {
    throw new Error(`groups artifact missing: ${file} — run \`npm run groups:build\``);
  }
  const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
  return parsed as GroupsFile;
}

/** Every curated word of a language, in teaching order, with its theme. */
function teachingOrder(language: LanguageCode): { word: GroupWord; theme: ThemeId }[] {
  return groupsFile(language)
    .groups.slice()
    .sort((a, b) => a.order - b.order)
    .flatMap((group) => group.words.map((word) => ({ word, theme: group.id })));
}

/**
 * Which theme a word of `language` (or its lemma, or any of its corpus
 * spellings) belongs to, for corroborating an inverted gloss. Keyed on every
 * spelling because the gloss table answers with a spelling, not a seed.
 */
function themesOf(language: LanguageCode): Map<string, ThemeId> {
  const out = new Map<string, ThemeId>();
  for (const { word, theme } of teachingOrder(language)) {
    for (const key of [word.word, word.lemma, ...word.forms]) {
      if (!out.has(key)) out.set(key, theme);
    }
  }
  return out;
}

/**
 * A FINAL SHORT VOWEL OR TANWĪN: in this corpus's Arabic, an MSA inflection.
 *
 * WHY A WORD THAT CARRIES ONE GETS NO TRANSLITERATION. The vowels come from
 * the corpus, and the corpus's Arabic is Modern Standard — StoryWeaver's
 * imports are fully pointed MSA. So وَلَدٌ transliterates, faithfully, to
 * וַלַדֻן: *waladun*, with the nominative ending. Nobody says that in
 * Levantine, and src/lib/types.ts is explicit that MSA and the spoken variety
 * "are different sentences, not two encodings of one" and that a reader which
 * swapped one for the other "would teach a register nobody asked for".
 *
 * The test is the LAST written mark, because that is where the inflection
 * sits: وَلَدٌ, طائرُ and قَالَ are refused; كَلْب, بَيْت, طَعَام and
 * قَالَت keep their vowels, because nothing at the end of those is a case
 * ending. It costs the vowels of a handful of short words that are the same in
 * both varieties (هُوَ), which is a cheap price for not teaching *waladun*.
 *
 * Nothing here can turn waladun into walad — removing the ending is a guess
 * about how the word is said, which is exactly what src/lib/translit refuses
 * to do and what this build must not do either. So the reading aid is simply
 * not offered for those words, and the ones that remain (قَالَت, كَلْب,
 * بَيْت) carry no case ending to mislead anyone. The real fix is the
 * `ar-spoken` rewrite, which supplies Levantine text with its own tashkīl;
 * see docs/ARABIC-SPOKEN.md.
 */
const CASE_ENDING = /[\u064B-\u0650]$/;

/**
 * The Hebrew-letter reading aid, or nothing.
 *
 * Refused rather than guessed where the spelling does not carry its vowels —
 * see src/lib/translit's header, which measures that at 31.7% of Arabic words
 * — and refused where it does carry them but in the wrong register.
 */
function translitFor(language: LanguageCode, marked: string | undefined): string | undefined {
  if (language !== "ar" || !marked) return undefined;
  return transliterateWord(marked).hebrew ?? undefined;
}

/**
 * The vocalized spelling to SHOW, or nothing — the same register test as
 * above, applied to the Arabic itself and not only to its transliteration.
 *
 * كَعْكَةً is what the corpus writes and it is not false, but what it teaches
 * is *kaʿkatan*: a noun with its MSA indefinite accusative ending, which no
 * Levantine speaker says. The row falls back to the bare كعكة, which teaches
 * no vowels and teaches nothing wrong. Refusing it here rather than in the
 * component keeps one rule in one place, and keeps the word and its
 * transliteration from disagreeing about which Arabic this is.
 */
function markedFor(language: LanguageCode, marked: string | undefined): string | undefined {
  if (!marked) return undefined;
  if (language === "ar" && CASE_ENDING.test(marked)) return undefined;
  return marked;
}

/** One hand-written correction: a replacement gloss per help language, or nothing. */
type Override = Partial<Record<LanguageCode, string>> | null;

/**
 * THE OVERRIDES: the only place in this build where a meaning is asserted
 * rather than measured.
 *
 * Everything else here comes from alignment over the corpus, with a
 * confidence and a count behind it, and that is the right default: a gloss
 * nobody can trace is a gloss nobody can check. But alignment produces a
 * handful of meanings that are simply wrong and still score well --
 * كرة glossed "רעיון" (idea) at 0.61, قدم glossed "כדורגל" because كرة القدم
 * is football -- and a confident wrong meaning is the worst thing this
 * product can show. The learner memorizes it, and then finds out.
 *
 * So: a short, named list, each entry carrying the reason it exists, and a
 * word mapped to `null` withheld from the lessons altogether rather than
 * taught on a guess. Keeping it OUT of the artifact and in a file of its own
 * means a rebuild can never silently drop a correction, and a reader can see
 * at a glance exactly how much of this product is asserted: sixteen words.
 */
function overridesFor(language: LanguageCode): Map<string, Override> {
  const file = join(process.cwd(), "data", "meaning-overrides.json");
  const out = new Map<string, Override>();
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return out;
  }
  const section = raw[language];
  if (!section || typeof section !== "object") return out;
  for (const [word, value] of Object.entries(section as Record<string, unknown>)) {
    if (value === null) {
      out.set(word, null);
      continue;
    }
    if (!value || typeof value !== "object") continue;
    const replacement: Partial<Record<LanguageCode, string>> = {};
    for (const [help, text] of Object.entries(value as Record<string, unknown>)) {
      if (isLanguageCode(help) && typeof text === "string" && text.trim() !== "") {
        replacement[help] = text.trim();
      }
    }
    if (Object.keys(replacement).length > 0) out.set(word, replacement);
  }
  return out;
}

/**
 * THE ASSIGNED VOWELS: a hand-written pausal vocalization for a word the
 * corpus leaves bare, or vocalizes only with a case ending.
 *
 * This is the fix the note above calls for, arriving from the one direction
 * that is not a guess. The corpus cannot supply it: its Arabic is MSA, so
 * where it is vowelled at all it is vowelled with the inflection Levantine
 * does not say, and `markedFor` is right to refuse that. But a word said on
 * its own has no inflection in ANY register — a speaker stops on the last
 * consonant — and that pausal form is a fact about the word rather than a
 * choice between two Arabics. Measured here, it took Arabic from 77 vowelled
 * words to 312 and from 58 transliterable ones to 293.
 *
 * It is a FILL, never an override: a corpus spelling `markedFor` accepts wins,
 * because the corpus is evidence and this file is editorial. The file names
 * its own provenance and a word whose gloss and theme disagree is left out of
 * it rather than vowelled on a guess, so what is missing stays missing.
 *
 * Its consonantal skeleton is checked against the word here, not trusted: a
 * vocalization that changes a letter is a different word, and silently
 * teaching one for another is the failure this build exists to avoid.
 */
function assignedVowels(language: LanguageCode): Map<string, string> {
  const file = join(process.cwd(), "data", "narration", `vowels.${language}.json`);
  const out = new Map<string, string>();
  let raw: Record<string, string>;
  try {
    raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
  } catch {
    return out;
  }
  const marks = rulesFor(language).marks;
  for (const [word, marked] of Object.entries(raw)) {
    if (word.startsWith("_")) continue;
    const bare = marks ? marked.replace(marks, "") : marked;
    if (bare !== word) {
      console.warn(`  assigned vowels: ${word} -> ${marked} changes the letters; ignored`);
      continue;
    }
    out.set(word, marked);
  }
  return out;
}

/** The hand-written words of a language: the only list here anyone vouches for. */
function curatedWords(language: LanguageCode): ReadonlySet<string> {
  return new Set(teachingOrder(language).map(({ word }) => word.word));
}

/**
 * The gloss as it should be SHOWN: an attached particle taken off, but only
 * when what is left is a curated word OF THE SAME THEME as the word being
 * taught.
 *
 * This was the definite article alone, and widening it was tried twice.
 * Walking real lessons showed the article was not where the damage was: a
 * learner on the מילים screen was told نافذة means מהחלון and يد means ביד —
 * the right word with a preposition welded to its front, which is a different
 * word to anyone learning one.
 *
 * Stripping any prefix whose remainder is merely curated FIXES 19 glosses and
 * BREAKS 3, and the 3 are far worse than the 19 are good:
 *
 *   drink   לשתות → תות     "to drink" taught as "strawberry"
 *   build   לבנות → בנות    "to build" taught as "girls"
 *   الفور  מיד   → יד      "immediately" taught as "hand"
 *
 * A clumsy gloss that is true beats a clean one that is false, so the wide
 * rule was thrown away. The theme is what separates them: חלון is in `home`
 * and نافذة is being taught as `home`, while תות is in `food` and `drink` is a
 * `core-verbs` word. Measured over every gloss shipped: 13 strips, all
 * correct, and 9 refusals including all three above.
 *
 * Two guards remain from the article version: a form that is itself curated
 * is never touched, and the remainder must be at least two letters. The
 * prefixes come from the language registry, where what can attach to a word
 * already lives, per language. Where several fit, the longest remainder wins,
 * so a two-letter particle cannot jump over the real word.
 */
function tidy(
  form: string,
  help: LanguageCode,
  curated: ReadonlySet<string>,
  themes: ReadonlyMap<string, string>,
  theme: string,
): string {
  if (curated.has(form)) return form;

  let best: string | undefined;
  for (const prefix of rulesFor(help).prefixes) {
    if (!form.startsWith(prefix)) continue;
    const rest = form.slice(prefix.length);
    if (rest.length < 2 || themes.get(rest) !== theme) continue;
    if (best === undefined || rest.length > best.length) best = rest;
  }
  return best ?? form;
}

/** Proper names and tokenizer artifacts, hand-listed beside the seeds. */
function excluded(language: LanguageCode): ReadonlySet<string> {
  return new Set(SEEDS[language].exclude ?? []);
}

interface Row extends WordMeaning {
  /** Diagnostics for the report; not written to the artifact. */
  collisions: number;
  themeAgrees?: boolean;
  alignedAgrees?: boolean;
}

/** What the cleanup rules removed or changed, for the build log. */
interface Dropped {
  excluded: number;
  conjunction: number;
  tidied: number;
  /** Words a hand correction withholds outright — see `overridesFor`. */
  withheld: number;
  /** Words whose gloss a hand correction replaced. */
  corrected: number;
}

/** Everything about a help language this build needs in order to judge a gloss. */
interface HelpSide {
  themes: ReadonlyMap<string, ThemeId>;
  curated: ReadonlySet<string>;
  /** Proper names and tokenizer fragments: confident and useless. */
  excluded: ReadonlySet<string>;
}

function buildLanguage(
  language: LanguageCode,
  corpus: readonly StoredBook[],
  helpSides: ReadonlyMap<LanguageCode, HelpSide>,
): { file: MeaningFile; rows: Row[]; pass: LanguagePass; dropped: Dropped } {
  const pass = walk(corpus, language);
  const words = teachingOrder(language);
  const assigned = assignedVowels(language);
  const overrides = overridesFor(language);
  const dropped: Dropped = { excluded: 0, conjunction: 0, tidied: 0, withheld: 0, corrected: 0 };

  // Forward tables for this language as the SOURCE, inverted tables for this
  // language as the TARGET.
  const forward = new Map<LanguageCode, GlossTable>();
  const backward = new Map<LanguageCode, Map<string, Inverted[]>>();
  for (const pair of FORWARD) {
    const table = glossTable(pair.from, pair.to);
    if (!table) continue;
    if (pair.from === language) forward.set(pair.to, table);
    if (pair.to === language) backward.set(pair.from, invert(table, language));
  }

  const rows: Row[] = [];

  for (const { word, theme } of words) {
    const bare = word.word;
    const meanings: Partial<Record<LanguageCode, Meaning>> = {};
    let collisions = 0;
    let themeAgrees: boolean | undefined;

    // 1. Forward: this language is the one the table was built FROM.
    for (const [help, table] of forward) {
      const candidates = lookup(table, fold(bare, language), word.lemma, GLOSS_MIN_CONFIDENCE);
      const best = candidates?.[0];
      if (!best) continue;
      meanings[help] = {
        text: best.display,
        confidence: best.confidence,
        pairs: best.pairs,
        source: "forward",
      };
    }

    // 2/3. Inverted, cleaned up, with the theme as a second witness.
    for (const [help, index] of backward) {
      const side = helpSides.get(help);
      if (!side) continue;
      const list = index.get(fold(bare, language));
      const best = list?.[0];
      if (!best || best.confidence < GLOSS_MIN_CONFIDENCE) continue;

      if (side.excluded.has(best.word)) {
        dropped.excluded += 1;
        continue;
      }
      const conjunction = CONJUNCTION[help];
      if (conjunction && best.word.startsWith(conjunction) && !side.curated.has(best.word)) {
        dropped.conjunction += 1;
        continue;
      }
      const text = tidy(best.word, help, side.curated, side.themes, theme);
      if (text !== best.word) dropped.tidied += 1;

      collisions = (list ?? []).length;
      const landed = side.themes.get(text) ?? side.themes.get(best.word);
      themeAgrees = landed === undefined ? undefined : landed === theme;
      const source: MeaningSource = themeAgrees === true ? "inverted-theme" : "inverted";
      meanings[help] = {
        text,
        confidence: best.confidence,
        pairs: best.pairs,
        source,
      };
    }

    // 3b. The hand corrections, applied last so they beat every measured
    // source, and able to withhold a word outright.
    if (overrides.has(bare)) {
      const override = overrides.get(bare) ?? null;
      if (override === null) {
        dropped.withheld += 1;
        continue;
      }
      for (const [help, text] of Object.entries(override) as [LanguageCode, string][]) {
        const existing = meanings[help];
        meanings[help] = {
          text,
          // A corrected gloss keeps the evidence that produced the wrong one,
          // so the row still says how much alignment was behind it; only the
          // text is the human's.
          confidence: existing?.confidence ?? GLOSS_MIN_CONFIDENCE,
          pairs: existing?.pairs ?? 0,
          source: existing?.source ?? "inverted",
        };
      }
      dropped.corrected += 1;
    }

    // 4. The picture, for the themes a picture can carry.
    const found = CONCRETE.has(theme) ? pass.picture.get(bare) : undefined;
    const picture: WordPicture | undefined = found
      ? {
          bookId: found.bookId,
          pageIndex: found.pageIndex,
          image: found.image,
          ...(found.alt ? { alt: found.alt } : {}),
        }
      : undefined;

    // The assigned vowels fill two gaps, and only gaps: a word the corpus
    // leaves bare or vocalizes with a case ending (markedFor refuses both),
    // and a word the corpus vocalizes only PARTLY -- جدّة carries its shadda
    // and no vowels, which is true, passes the register test, and still
    // cannot be read aloud by anyone who does not already know the word. In
    // the second case the assigned form wins only when it actually yields a
    // reading aid and the corpus form does not, and the skeleton check above
    // has already established that the two spell the same word.
    const fromCorpus = markedFor(language, pass.marked.get(bare));
    const fromHand = assigned.get(bare);
    const marked =
      !fromCorpus || (fromHand && !translitFor(language, fromCorpus) && translitFor(language, fromHand))
        ? (fromHand ?? fromCorpus)
        : fromCorpus;
    const translit = translitFor(language, marked);

    const entry: Row = {
      word: bare,
      lemma: word.lemma,
      theme,
      count: word.count,
      meanings,
      ...(marked ? { marked } : {}),
      ...(translit ? { translit } : {}),
      ...(picture ? { picture } : {}),
      collisions,
      ...(themeAgrees === undefined ? {} : { themeAgrees }),
      ...(word.alignedHe && meanings.he
        ? { alignedAgrees: word.alignedHe.word === meanings.he.text }
        : {}),
    };
    rows.push(entry);
  }

  const helps = LANGUAGES.filter((code) => code !== language);
  const withMeaning: Partial<Record<LanguageCode, number>> = {};
  const teachableCount: Partial<Record<LanguageCode, number>> = {};
  for (const help of helps) {
    withMeaning[help] = rows.filter((row) => row.meanings[help]).length;
    teachableCount[help] = rows.filter((row) => row.meanings[help] || row.picture).length;
  }

  const out: Record<string, WordMeaning> = {};
  for (const row of rows) {
    // A word with nothing true to say about it is not written at all: the
    // artifact is the list of words that CAN be taught, so no caller has to
    // remember to filter.
    if (Object.keys(row.meanings).length === 0 && !row.picture) continue;
    const clean: WordMeaning = {
      word: row.word,
      lemma: row.lemma,
      theme: row.theme,
      count: row.count,
      meanings: row.meanings,
      ...(row.marked ? { marked: row.marked } : {}),
      ...(row.translit ? { translit: row.translit } : {}),
      ...(row.picture ? { picture: row.picture } : {}),
    };
    out[row.word] = clean;
  }

  const file: MeaningFile = {
    language,
    builtOn: new Date().toISOString().slice(0, 10),
    minConfidence: GLOSS_MIN_CONFIDENCE,
    counts: {
      words: rows.length,
      withMeaning,
      withPicture: rows.filter((row) => row.picture).length,
      teachable: teachableCount,
    },
    words: out,
  };

  return { file, rows, pass, dropped };
}

// --------------------------------------------------------------------------
// Reporting — the numbers the report has to quote
// --------------------------------------------------------------------------

function report(
  language: LanguageCode,
  rows: readonly Row[],
  pass: LanguagePass,
  dropped: Dropped,
): void {
  console.log(`\n### ${language}`);
  console.log(`  curated words:       ${rows.length}`);
  console.log(`  corpus pages seen:   ${pass.pages} (${pass.illustrated} with an illustration)`);
  console.log(`  distinct forms with a picture: ${pass.picture.size}`);
  console.log(`  with a vocalized spelling:     ${pass.marked.size} forms`);
  console.log(
    `  cleanup: ${dropped.excluded} dropped as proper names, ` +
      `${dropped.conjunction} dropped as conjunction-glued, ${dropped.tidied} had the article taken off, ` +
      `${dropped.withheld} withheld by hand, ${dropped.corrected} glosses corrected by hand`,
  );

  for (const help of LANGUAGES.filter((code) => code !== language)) {
    const withMeaning = rows.filter((row) => row.meanings[help]);
    const bySource = new Map<MeaningSource, number>();
    for (const row of withMeaning) {
      const source = (row.meanings[help] as Meaning).source;
      bySource.set(source, (bySource.get(source) ?? 0) + 1);
    }
    const picturesOnly = rows.filter((row) => !row.meanings[help] && row.picture).length;
    console.log(
      `  -> ${help}: ${withMeaning.length} with a meaning ` +
        `[${[...bySource].map(([k, v]) => `${k} ${v}`).join(", ") || "none"}]` +
        `, +${picturesOnly} picture-only, teachable ${withMeaning.length + picturesOnly}`,
    );
    if (help === "he") {
      const agreeing = withMeaning.filter((row) => row.themeAgrees === true).length;
      const conflicting = withMeaning.filter((row) => row.themeAgrees === false).length;
      const silent = withMeaning.filter((row) => row.themeAgrees === undefined).length;
      const aligned = withMeaning.filter((row) => row.alignedAgrees === true).length;
      console.log(
        `     theme: ${agreeing} agree, ${conflicting} conflict, ${silent} no signal; ` +
          `alignedHe names the same word for ${aligned}`,
      );
      const collided = withMeaning.filter((row) => row.collisions > 1).length;
      console.log(`     inversion collisions (>1 hebrew candidate): ${collided}`);
    }
  }
}

/**
 * A stratified sample for hand-checking, printed on `--sample`. Taken at a
 * fixed stride over the frequency-ordered rows so the sample is reproducible
 * and a later run can be compared with an earlier judgement.
 */
function sample(language: LanguageCode, rows: readonly Row[], help: LanguageCode): void {
  const withMeaning = rows
    .filter((row) => row.meanings[help])
    .sort((a, b) => b.count - a.count || (a.word < b.word ? -1 : 1));
  if (withMeaning.length === 0) return;
  const third = Math.ceil(withMeaning.length / 3);
  const bands: [string, readonly Row[]][] = [
    ["frequent", withMeaning.slice(0, third)],
    ["middling", withMeaning.slice(third, 2 * third)],
    ["rare", withMeaning.slice(2 * third)],
  ];
  const perBand = 15;
  console.log(`\n--- sample ${language} -> ${help} (${withMeaning.length} entries) ---`);
  for (const [name, band] of bands) {
    const stride = Math.max(1, Math.floor(band.length / perBand));
    console.log(`  [${name}, ${band.length}]`);
    for (let i = 0; i < perBand && i * stride < band.length; i += 1) {
      const row = band[i * stride] as Row;
      const meaning = row.meanings[help] as Meaning;
      console.log(
        `   ${row.word}\t${meaning.text}\t${meaning.confidence}\tp${meaning.pairs}` +
          `\tn${row.collisions}\t${row.theme}\t${meaning.source}`,
      );
    }
  }
}

function main(): void {
  const wantSample = process.argv.includes("--sample");
  console.log(`corpus: ${CORPUS_DIR}`);
  console.log(`floor:  ${GLOSS_MIN_CONFIDENCE}  (lemma inversion ${INVERT_LEMMAS ? "ON" : "off"})`);

  const corpus = readCorpus();
  console.log(`books:  ${corpus.length}`);

  const helpSides = new Map<LanguageCode, HelpSide>(
    LANGUAGES.map((code) => [
      code,
      { themes: themesOf(code), curated: curatedWords(code), excluded: excluded(code) },
    ]),
  );
  mkdirSync(OUT_DIR, { recursive: true });

  for (const language of LANGUAGES) {
    if (!isLanguageCode(language)) continue;
    const { file, rows, pass, dropped } = buildLanguage(language, corpus, helpSides);
    const out = join(OUT_DIR, `${language}.json`);
    writeFileSync(out, `${JSON.stringify(file)}\n`, "utf8");
    console.log(`\nwrote ${out}  (${Object.keys(file.words).length} words)`);
    report(language, rows, pass, dropped);
    if (wantSample) {
      for (const help of LANGUAGES.filter((code) => code !== language)) {
        sample(language, rows, help);
      }
    }
  }
}

main();
