/**
 * OFFLINE thematic-group builder.  `npm run groups:build`  (tsx, never at request time)
 *
 * Reads the mystory corpus for one or more languages, admits and orders the
 * curated seed lists in src/lib/groups/seeds against it, derives the `core`
 * frequency group, and writes one artifact per language:
 *
 *   src/lib/groups/data/he.json   GroupsFile
 *   src/lib/groups/data/ar.json   GroupsFile
 *   src/lib/groups/data/en.json   GroupsFile
 *
 *   npm run groups:build            all three
 *   npm run groups:build -- he ar   just those
 *
 * WHY IT EXISTS. scripts/build-vocab.ts produces the corpus ranked by raw
 * frequency, which is the right answer to "what is common" and the wrong
 * answer to "what should a beginner learn first". The head of that list is
 * grammar: this script prints the measurement every time it runs, so the claim
 * stays checked rather than remembered.
 *
 * WHAT IS DERIVED AND WHAT IS WRITTEN BY HAND is set out at the top of
 * src/lib/groups/build.ts and summarized in this script's output. Short
 * version: the themes and their membership are hand-written, and the corpus
 * decides admission, ordering and the whole of the `core` group.
 *
 * WHERE EACH LANGUAGE'S TEXT COMES FROM. One corpus, three languages, because
 * these books are translations of one another:
 *
 *   he   `pages[].text`                    — the Hebrew the library is in
 *   ar   `pages[].translation.text` where  — the Arabic parallel text
 *        `book.translation.language` is
 *        "ar", plus
 *        `pages[].extraTranslations.ar`
 *   en   `pages[].originalText`            — the English the book was
 *                                            translated from
 *
 * Only two books in the corpus carry `language: "ar"`, so taking Arabic from
 * the `language` column would yield a 2-book corpus. Taken from the parallel
 * text it is 190 books and ~52k running words, which is what src/lib/lang's
 * header records.
 *
 * THE CORPUS SOURCE IS SWAPPABLE, on the same boundary scripts/build-vocab.ts
 * uses: everything below `CorpusSource` only ever sees `{ id, pages[] }`. The
 * local-files source is implemented; Supabase is a stub that throws. Pick one
 * with GROUPS_SOURCE=local|supabase.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { CorpusIndex, CorpusWord, Normalizer } from "@learn/lib/groups/build";
import { alignmentAgreement, buildGroups, headComposition } from "@learn/lib/groups/build";
import { FUNCTION_WORDS } from "@learn/lib/groups/function-words";
import { seedsFor } from "@learn/lib/groups/seeds";
import type { GroupsFile, WordGroup } from "@learn/lib/groups/types";
import type { LanguageCode } from "@learn/lib/lang";
import { isLanguageCode, rulesFor } from "@learn/lib/lang";
import { type FrequencyTable, normalizeWith } from "@learn/lib/vocab/prefix";

// --------------------------------------------------------------------------
// The corpus source boundary
// --------------------------------------------------------------------------

/**
 * The only thing this builder needs from a book. Deliberately NOT a narrowing
 * of the shared `Book`/`Page` contract: the fields it reads — `translation`,
 * `extraTranslations`, `originalText` — are mystory columns that
 * src/lib/types.ts does not model. `Page.translations` exists in the contract
 * but is a different shape (`Partial<Record<HelpLanguage, string>>`) and
 * nothing fills it yet; see gap 3 in docs/ARCHITECTURE.md. When the data layer
 * starts selecting those columns this type should be deleted in favour of the
 * contract's.
 */
interface CorpusBook {
  id: string;
  /** The language `pages[].originalText` is in, where there is any. */
  originalLanguage?: string | null;
  translation?: { language?: string } | null;
  pages?: {
    text?: string;
    originalText?: string;
    translation?: { text?: string } | null;
    extraTranslations?: Record<string, { text?: string } | undefined> | null;
  }[];
}

/** Swap this out to build from somewhere else. */
type CorpusSource = () => Promise<CorpusBook[]>;

const SCRIPT_DIR = resolve(fileURLToPath(import.meta.url), "..");
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_DIR = join(PROJECT_ROOT, "src", "lib", "groups", "data");
const SURFACE_FREQ = join(PROJECT_ROOT, "src", "lib", "vocab", "data", "surface-freq.json");

/** Sibling mystory checkout's on-disk corpus. Override with MYSTORY_DATA_DIR. */
const LOCAL_CORPUS_DIR =
  process.env.MYSTORY_DATA_DIR ?? resolve(PROJECT_ROOT, "..", "data", "books");

const fromLocalFiles: CorpusSource = async () => {
  if (!existsSync(LOCAL_CORPUS_DIR)) {
    throw new Error(
      `corpus not found at ${LOCAL_CORPUS_DIR} — point MYSTORY_DATA_DIR at the mystory checkout's data/books`,
    );
  }
  const books: CorpusBook[] = [];
  const slugs = readdirSync(LOCAL_CORPUS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const slug of slugs) {
    const file = join(LOCAL_CORPUS_DIR, slug, "book.json");
    if (!existsSync(file)) continue;
    books.push(JSON.parse(readFileSync(file, "utf8")) as CorpusBook);
  }
  return books;
};

/** Not implemented; see the same stub in scripts/build-vocab.ts. */
const fromSupabase: CorpusSource = async () => {
  throw new Error("GROUPS_SOURCE=supabase is not implemented yet; use GROUPS_SOURCE=local");
};

const SOURCES: Record<string, CorpusSource> = { local: fromLocalFiles, supabase: fromSupabase };

// --------------------------------------------------------------------------
// Tokenizing, source-agnostic from here down
// --------------------------------------------------------------------------

/**
 * One language's running text out of one book, page by page. Pages are kept
 * separate because the Arabic alignment below needs to know which page a word
 * was on.
 *
 * THREE PLACES A PAGE CAN HOLD A LANGUAGE, and a page can hold the same one
 * twice. Measured on this corpus:
 *
 *   `pages[].text`                      the Hebrew the library is written in,
 *                                       520 books
 *   `pages[].originalText`              the language the book was translated
 *                                       FROM, named by `book.originalLanguage`
 *                                       — English on all 158 books that have
 *                                       it, though 144 more say they were
 *                                       translated from Arabic and carry no
 *                                       original text at all
 *   `pages[].translation.text`          one parallel version, its language in
 *                                       `book.translation.language`: Arabic on
 *                                       184 books, English on 100, Hebrew on 1
 *   `pages[].extraTranslations[lang]`   further parallel versions; Arabic on
 *                                       70 pages
 *
 * So English is NOT just `originalText`: taking it from there alone gives 158
 * books and 36k running words, and adding the 100 books translated into
 * English gives 223 books and 72k, which is what src/lib/lang's header
 * records. Where a page carries two versions of the same language they are
 * joined rather than chosen between: both are real text a learner could meet,
 * and the word counts should see both.
 *
 * Only 2 books in the corpus carry `language: "ar"`, so taking Arabic from the
 * `language` column instead would yield a 2-book corpus.
 */
function pagesOf(book: CorpusBook, language: LanguageCode): string[] {
  const parallel = book.translation?.language === language;
  const original = book.originalLanguage === language;
  return (book.pages ?? []).map((page) =>
    [
      language === "he" ? page.text : undefined,
      original ? page.originalText : undefined,
      parallel ? page.translation?.text : undefined,
      page.extraTranslations?.[language]?.text,
    ]
      .filter((text): text is string => typeof text === "string" && text.length > 0)
      .join("\n"),
  );
}

/**
 * Words of one string in one language, using ONLY the patterns in
 * src/lib/lang — the word pattern to cut, the mark range to strip. Nothing
 * about any script is restated here.
 *
 * English is lowercased so "The" and "the" are one form; Hebrew and Arabic
 * have no case. This matches how src/lib/vocab keys the Hebrew index (bare
 * consonantal spellings) so the two artifacts agree on what a form is.
 */
function wordsOf(text: string, language: LanguageCode): string[] {
  if (!text) return [];
  const rules = rulesFor(language);
  // A /g regex carries lastIndex, so match() on a shared literal is only safe
  // because match() with /g resets it. Copy anyway: cheap, and obviously safe.
  const pattern = new RegExp(rules.word.source, rules.word.flags);
  const raw = text.match(pattern) ?? [];
  const marks = rules.marks;
  const stripped = marks
    ? raw.map((word) => word.replace(new RegExp(marks.source, marks.flags), ""))
    : raw;
  return stripped
    .map((word) => (language === "en" ? word.toLowerCase() : word))
    .filter((word) => word.length > 0);
}

interface Counted {
  index: CorpusIndex;
  books: number;
  runningWords: number;
  /** form -> the pages it appeared on, as "<bookId>#<pageIndex>". */
  pages: Map<string, Set<string>>;
  /** Forms ranked by raw frequency, commonest first. The wrong lesson order. */
  ranked: string[];
}

function countCorpus(corpus: CorpusBook[], language: LanguageCode): Counted {
  const index = new Map<string, { count: number; books: Set<string> }>();
  const pages = new Map<string, Set<string>>();
  let books = 0;
  let runningWords = 0;

  for (const book of corpus) {
    const texts = pagesOf(book, language);
    if (!texts.some((text) => text.length > 0)) continue;
    let contributed = false;
    texts.forEach((text, pageIndex) => {
      const key = `${book.id}#${pageIndex}`;
      for (const word of wordsOf(text, language)) {
        contributed = true;
        runningWords += 1;
        let stats = index.get(word);
        if (!stats) {
          stats = { count: 0, books: new Set<string>() };
          index.set(word, stats);
        }
        stats.count += 1;
        stats.books.add(book.id);
        let seen = pages.get(word);
        if (!seen) {
          seen = new Set<string>();
          pages.set(word, seen);
        }
        seen.add(key);
      }
    });
    if (contributed) books += 1;
  }

  const ranked = [...index.entries()]
    .sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1))
    .map(([word]) => word);

  return { index: index as ReadonlyMap<string, CorpusWord>, books, runningWords, pages, ranked };
}

// --------------------------------------------------------------------------
// The one genuinely cross-lingual signal available: page alignment
// --------------------------------------------------------------------------

/**
 * Every Arabic page in this corpus is a translation of the Hebrew page with
 * the same index in the same book, which gives one real measurement with no
 * lexicon behind it: which Hebrew word most often shares a page with a given
 * Arabic one. Scored with the Dice coefficient over page sets,
 *
 *   dice = 2 |A ∩ H| / (|A| + |H|)
 *
 * so a word that is merely common does not win by being everywhere.
 *
 * DIAGNOSTIC ONLY. A high score usually means the two words correspond and
 * sometimes means only that both belong to the same kind of story. It is not
 * a glossary (docs/ARCHITECTURE.md gap 12), it is not checked by anyone who
 * reads Arabic, and per rule 2 of that document it must not be shown to a
 * learner as a translation. It is here because it is the only honest check
 * available on whether a curated Arabic seed means what the curator thought,
 * and because it makes the gap it does not fill measurable.
 */
function aligner(
  arabicPages: ReadonlyMap<string, Set<string>>,
  hebrewPages: ReadonlyMap<string, Set<string>>,
  minPages: number,
): (word: string) => { word: string; dice: number } | undefined {
  return (word) => {
    const mine = arabicPages.get(word);
    if (!mine || mine.size < minPages) return undefined;
    // Candidates: Hebrew words on at least two of those pages. Counting only
    // over the word's own pages keeps this linear in the word's spread rather
    // than in the size of the Hebrew vocabulary.
    const shared = new Map<string, number>();
    for (const [hebrew, where] of hebrewPages) {
      if (where.size > mine.size * 8) continue; // far too common to be informative
      let both = 0;
      for (const page of mine) if (where.has(page)) both += 1;
      if (both >= 2) shared.set(hebrew, both);
    }
    let best: { word: string; dice: number } | undefined;
    for (const [hebrew, both] of shared) {
      const size = hebrewPages.get(hebrew)?.size ?? 0;
      const dice = (2 * both) / (mine.size + size);
      if (!best || dice > best.dice || (dice === best.dice && hebrew < best.word)) {
        best = { word: hebrew, dice: Math.round(dice * 1000) / 1000 };
      }
    }
    return best && best.dice >= 0.1 ? best : undefined;
  };
}

// --------------------------------------------------------------------------
// The build
// --------------------------------------------------------------------------

/**
 * Hebrew is the only language with a normalizer: src/lib/vocab's prefix
 * heuristic, read from the index scripts/build-vocab.ts already wrote. Without
 * that file Hebrew still builds, with `lemma` equal to `word` throughout and a
 * warning, because the groups are useful before the vocab index exists and the
 * two scripts should not need an order.
 */
function normalizerFor(language: LanguageCode): { normalize: Normalizer; note: string } {
  if (language !== "he") {
    return { normalize: (word) => word, note: "none (lemma = surface form)" };
  }
  if (!existsSync(SURFACE_FREQ)) {
    return {
      normalize: (word) => word,
      note: "NONE — src/lib/vocab/data/surface-freq.json is missing; run `npm run vocab:build` first",
    };
  }
  const freq = JSON.parse(readFileSync(SURFACE_FREQ, "utf8")) as FrequencyTable;
  return { normalize: (word) => normalizeWith(word, freq), note: "src/lib/vocab prefix heuristic" };
}

/** Occurrences of a word's Arabic page spread below which alignment is noise. */
const ALIGN_MIN_PAGES = 3;

function buildLanguage(
  corpus: CorpusBook[],
  language: LanguageCode,
  hebrew: Counted,
  hebrewGroups: readonly WordGroup[],
): GroupsFile {
  const counted = language === "he" ? hebrew : countCorpus(corpus, language);
  const { normalize, note } = normalizerFor(language);

  const report = buildGroups({
    language,
    corpus: counted.index,
    seeds: seedsFor(language),
    normalize,
    alignedHe:
      language === "ar" ? aligner(counted.pages, hebrew.pages, ALIGN_MIN_PAGES) : undefined,
  });

  const file: GroupsFile = {
    language,
    // Date only: the artifact should be byte-identical for an unchanged corpus
    // so a rebuild is not a diff.
    builtOn: new Date().toISOString().slice(0, 10),
    corpus: {
      books: counted.books,
      runningWords: counted.runningWords,
      forms: counted.index.size,
    },
    functionWords: [...FUNCTION_WORDS[language]],
    groups: report.groups,
  };

  // ---- the log, which is the point of running this by hand ----
  const head30 = headComposition(language, counted.ranked, 30, report.groups);
  const head100 = headComposition(language, counted.ranked, 100, report.groups);
  const taught = report.groups.reduce((sum, group) => sum + group.words.length, 0);
  const curated = report.groups
    .filter((group) => group.method === "curated")
    .reduce((sum, group) => sum + group.words.length, 0);

  console.log(`\n=== ${language} ===`);
  console.log(`corpus:        ${counted.books} books, ${counted.runningWords} running words, ${counted.index.size} forms`);
  console.log(`normalizer:    ${note}`);
  const composition = (c: typeof head30): string =>
    `${c.functionWords} function words, ${c.grammarTaught} pronoun/question, ` +
    `${c.concrete} picturable, ${c.other} other`;
  console.log(`the problem:   of the commonest ${head30.head} forms: ${composition(head30)}`);
  console.log(`               of the commonest ${head100.head} forms: ${composition(head100)}`);
  console.log(`head of the raw frequency list: ${counted.ranked.slice(0, 12).join(" ")}`);
  console.log(`taught:        ${taught} words — ${curated} curated, ${taught - curated} frequency-derived`);
  console.log(`function list: ${FUNCTION_WORDS[language].length} words, hand-written`);

  for (const group of file.groups) {
    const head = group.words.slice(0, 8).map((word) => word.word).join(" ");
    console.log(
      `  ${String(group.order).padStart(2)}. ${group.id.padEnd(15)} ${String(group.words.length).padStart(4)} ` +
        `${group.method === "curated" ? "curated   " : "frequency "} ${head}`,
    );
  }

  const byReason = new Map<string, string[]>();
  for (const drop of report.dropped) {
    const key = drop.reason === "duplicate" ? `duplicate (held by ${drop.heldBy})` : drop.reason;
    const list = byReason.get(key) ?? [];
    list.push(`${drop.word}[${drop.theme}]`);
    byReason.set(key, list);
  }
  for (const [reason, words] of [...byReason.entries()].sort()) {
    console.log(`  dropped, ${reason}: ${words.length}`);
    console.log(`    ${words.join(" ")}`);
  }

  if (report.mangled.length > 0) {
    console.log(
      `  normalize() changes the spelling of ${report.mangled.length} taught words, so coverage ` +
        `credits a different key than the learner studied:`,
    );
    console.log(`    ${report.mangled.map((m) => `${m.word}->${m.lemma}`).join("  ")}`);
  }

  if (language === "ar") {
    const all = file.groups.reduce((sum, group) => sum + group.words.length, 0);
    const aligned = file.groups.flatMap((group) => group.words).filter((word) => word.alignedHe);
    const agree = alignmentAgreement(file.groups, hebrewGroups);
    console.log(
      `  page alignment: a Hebrew co-occurrent for ${aligned.length}/${all} words ` +
        `(diagnostic only, not a glossary)`,
    );
    console.log(
      `  of the ${agree.aligned} curated ones, ${agree.partnerTaught} align to a word Hebrew also ` +
        `teaches, and ${agree.sameTheme} of those into the SAME theme — the only check on the ` +
        `curation that does not come from the curator`,
    );
  }

  return file;
}

async function main(): Promise<void> {
  const sourceName = process.env.GROUPS_SOURCE ?? "local";
  const source = SOURCES[sourceName];
  if (!source) {
    throw new Error(
      `unknown GROUPS_SOURCE=${sourceName}; expected ${Object.keys(SOURCES).join(" | ")}`,
    );
  }

  const asked = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
  const languages: LanguageCode[] = asked.length > 0 ? asked.filter(isLanguageCode) : ["he", "ar", "en"];
  const unknown = asked.filter((arg) => !isLanguageCode(arg));
  if (unknown.length > 0) throw new Error(`not a language this engine indexes: ${unknown.join(" ")}`);

  console.log(`source: ${sourceName}`);
  const corpus = await source();
  console.log(`read ${corpus.length} books`);

  // Hebrew is counted once whatever was asked for: the Arabic alignment needs
  // its page index, and `he` itself reuses the same count.
  const hebrew = countCorpus(corpus, "he");

  // Hebrew's groups are needed whatever was asked for, to score the Arabic
  // alignment against. Pure and cheap once the corpus is counted.
  const hebrewGroups = buildGroups({
    language: "he",
    corpus: hebrew.index,
    seeds: seedsFor("he"),
  }).groups;

  mkdirSync(OUT_DIR, { recursive: true });
  for (const language of languages) {
    const file = buildLanguage(corpus, language, hebrew, hebrewGroups);
    const out = join(OUT_DIR, `${language}.json`);
    writeFileSync(out, `${JSON.stringify(file)}\n`, "utf8");
    console.log(`  wrote ${out}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
