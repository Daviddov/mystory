/**
 * OFFLINE glossary builder.  `npm run gloss:build`  (tsx, never at request time)
 *
 * Derives a word-to-meaning table from the corpus's own aligned translations,
 * with no model call and no vendor, and writes what src/lib/gloss reads at
 * runtime:
 *
 *   src/lib/gloss/data/he-ar.json   GlossTable
 *   src/lib/gloss/data/he-en.json   GlossTable
 *
 * THE DATA THIS IS POSSIBLE AT ALL BECAUSE OF. mystory's books carry their
 * translations page by page: `pages[].translation.text`,
 * `pages[].extraTranslations[lang].text`, and `pages[].originalText` for the
 * ~300 books translated into Hebrew from an English original. Counted over
 * data/books with the filter this script applies — books whose own `language`
 * is "he" — that is 2,235 Hebrew-Arabic page pairs (48,275 Hebrew words
 * against 50,133 Arabic) and 2,959 Hebrew-English pairs (53,712 against
 * 72,364). Same page, same picture, one text a translation of the other. That
 * is a parallel corpus, and word-level correspondences fall out of it
 * statistically.
 *
 * THE METHOD, in the order the code runs it:
 *
 *  1. Collect page pairs. Hebrew is always the source side.
 *  2. Split each pair into sentence pairs where both sides have the same
 *     number of sentences, which they usually do in a picture book, and keep
 *     the whole page as one segment where they do not. Smaller segments mean
 *     fewer spurious co-occurrences per real one; this step alone is most of
 *     the difference between a usable table and noise.
 *  3. Count surface forms on each side over the WHOLE monolingual corpus, not
 *     just the aligned part, because the prefix heuristic's guard compares a
 *     candidate remainder against corpus frequency. For Hebrew this
 *     reproduces scripts/build-vocab.ts's table exactly, which is what makes
 *     the keys of this artifact the same strings as `learner_words.lemma`.
 *  4. Reduce every segment to a set of normalized keys per side.
 *  5. Count document frequency and co-occurrence over segments.
 *  6. Train IBM Model 1 by EM in both directions, EM_ITERATIONS rounds.
 *  7. Score with src/lib/gloss/score.ts and write the survivors.
 *
 * Deterministic: no randomness, no clock in the output but the build day, ties
 * broken on the string. A rebuild of an unchanged corpus is byte-identical.
 *
 * THE CORPUS SOURCE IS SWAPPABLE, on the same boundary scripts/build-vocab.ts
 * uses: GLOSS_SOURCE=local|supabase, and the Supabase one is a stub.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { LanguageCode } from "@learn/lib/lang";
import {
  type Evidence,
  type GlossCandidate,
  type GlossTable,
  EMIT_FLOOR,
  MIN_KEY_LENGTH,
  MIN_PAIRS,
  confidence,
  lookup,
  rankCandidates,
} from "@learn/lib/gloss/score";
import {
  type FrequencyTable,
  fold,
  glossKeyWith,
  surfaceTokens,
} from "@learn/lib/gloss/normalize";

// --------------------------------------------------------------------------
// The corpus source boundary
// --------------------------------------------------------------------------

/**
 * mystory's ON-DISK book.json, narrowed to the fields the alignment needs.
 *
 * NOT a redefinition of `Book`/`Page` from @/lib/types. The contract models
 * what this app serves — `Page.translations` is a
 * `Partial<Record<HelpLanguage, string>>` — and the stored JSON models what
 * mystory wrote, which is three differently shaped fields and a language code
 * that lives on the book rather than the page. Gap 3 in
 * docs/ARCHITECTURE.md is the work of mapping one onto the other in
 * src/lib/data; until that exists this script reads the file format directly,
 * which is what scripts/build-vocab.ts does too.
 */
interface StoredPage {
  text?: string;
  /** The English original, on books translated into Hebrew. */
  originalText?: string;
  /** The book's single translation, whose language is on the book. */
  translation?: { text?: string } | null;
  /** Further translations, keyed by language code. */
  extraTranslations?: Record<string, { text?: string } | undefined> | null;
}

interface StoredBook {
  id: string;
  language?: string | null;
  originalLanguage?: string | null;
  translation?: { language?: string | null } | null;
  pages?: StoredPage[] | null;
}

export type CorpusSource = () => Promise<StoredBook[]>;

const SCRIPT_DIR = resolve(fileURLToPath(import.meta.url), "..");
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_DIR = join(PROJECT_ROOT, "src", "lib", "gloss", "data");

/** Sibling mystory checkout by default; override with MYSTORY_DATA_DIR. */
const LOCAL_CORPUS_DIR =
  process.env.MYSTORY_DATA_DIR ?? resolve(PROJECT_ROOT, "..", "data", "books");

const fromLocalFiles: CorpusSource = async () => {
  if (!existsSync(LOCAL_CORPUS_DIR)) {
    throw new Error(
      `corpus not found at ${LOCAL_CORPUS_DIR} — point MYSTORY_DATA_DIR at the mystory checkout's data/books`,
    );
  }

  const books: StoredBook[] = [];
  const slugs = readdirSync(LOCAL_CORPUS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const slug of slugs) {
    const file = join(LOCAL_CORPUS_DIR, slug, "book.json");
    if (!existsSync(file)) continue;
    books.push(JSON.parse(readFileSync(file, "utf8")) as StoredBook);
  }

  return books;
};

/** Not implemented, exactly as in scripts/build-vocab.ts. */
const fromSupabase: CorpusSource = async () => {
  throw new Error("GLOSS_SOURCE=supabase is not implemented yet; use GLOSS_SOURCE=local");
};

const SOURCES: Record<string, CorpusSource> = { local: fromLocalFiles, supabase: fromSupabase };

// --------------------------------------------------------------------------
// Parameters
// --------------------------------------------------------------------------

/** The source side of every table. Hebrew is what the learner is reading. */
const SOURCE: LanguageCode = "he";

/** The help languages a table is built for. */
const TARGETS: readonly LanguageCode[] = ["ar", "en"];

/**
 * EM rounds. Model 1's likelihood is concave, so this converges and more
 * rounds cannot diverge; past about five the table stops moving on a corpus
 * this size and the extra rounds only sharpen probabilities that the Dice term
 * then overrules anyway.
 */
const EM_ITERATIONS = 5;

/** Stands in for "this target word corresponds to nothing on the Hebrew side". */
const NULL_SOURCE = "";

// --------------------------------------------------------------------------
// Pair extraction
// --------------------------------------------------------------------------

/** One aligned segment: parallel text, source side first. */
interface Segment {
  source: string;
  target: string;
}

/**
 * A sentence boundary on either side. Hebrew and Arabic both end sentences
 * with the Latin stops this corpus uses; Arabic adds U+061F ؟ and the corpus
 * also contains U+05C3 ׃ and an ellipsis. Quotes and brackets are allowed to
 * follow the stop before the space.
 */
const SENTENCE_BREAK = /(?<=[.!?؟׃…][)\]"'”»]?)\s+/u;

/** Whitespace, newlines included, collapsed so a poetic line break is not a split. */
function collapse(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

function sentences(text: string): string[] {
  return collapse(text)
    .split(SENTENCE_BREAK)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * One page pair, split into sentence pairs when and only when both sides agree
 * on how many sentences there are. Where they disagree — a translator merged
 * two sentences, or the page is one long rhyme — the page stays one segment
 * rather than being misaligned, because a misaligned segment pair does not add
 * noise evenly: it manufactures a specific wrong co-occurrence and repeats it.
 */
function segmentsOf(source: string, target: string): Segment[] {
  const left = sentences(source);
  const right = sentences(target);
  if (left.length > 1 && left.length === right.length) {
    return left.map((text, index) => ({ source: text, target: right[index] as string }));
  }
  return [{ source: collapse(source), target: collapse(target) }];
}

/** Every page pair in the corpus for one target language. */
function pagePairs(corpus: readonly StoredBook[], target: LanguageCode): Segment[] {
  const out: Segment[] = [];

  for (const book of corpus) {
    if (book.language !== SOURCE) continue;
    const bookTranslation = book.translation?.language ?? undefined;

    for (const page of book.pages ?? []) {
      const source = page.text ?? "";
      if (!source.trim()) continue;

      // The book's own translation, when it is in the language wanted.
      if (bookTranslation === target) {
        const text = page.translation?.text ?? "";
        if (text.trim()) out.push({ source, target: text });
      }

      // Further translations, keyed by language on the page.
      const extra = page.extraTranslations?.[target]?.text ?? "";
      if (extra.trim()) out.push({ source, target: extra });

      // The English original of a book translated into Hebrew. A translation
      // in the other direction, which is exactly as good for alignment.
      if (target === "en" && book.originalLanguage === "en") {
        const original = page.originalText ?? "";
        if (original.trim()) out.push({ source, target: original });
      }
    }
  }

  return out;
}

/**
 * The Hebrew side's monolingual text, counted the way scripts/build-vocab.ts
 * counts it and no other way: books whose own `language` is "he", and their
 * `pages[].text`.
 *
 * It is tempting to add the handful of Hebrew translations that live on
 * non-Hebrew books. Do not. The frequency table feeds the prefix heuristic,
 * and the heuristic's output depends on the table, so adding 225 running words
 * moved 13 forms to a different lemma — which would mean this artifact's keys
 * were not the strings in `learner_words.lemma`, and a lemma the knowledge
 * module holds would silently fail to look up. EXPECTED below pins it.
 */
function hebrewCorpusText(corpus: readonly StoredBook[]): string[] {
  const out: string[] = [];
  for (const book of corpus) {
    if (book.language !== SOURCE) continue;
    for (const page of book.pages ?? []) {
      if (page.text?.trim()) out.push(page.text);
    }
  }
  return out;
}

/** Every page of the corpus in one language, for the monolingual frequency table. */
function monolingualText(corpus: readonly StoredBook[], language: LanguageCode): string[] {
  const out: string[] = [];

  for (const book of corpus) {
    const bookTranslation = book.translation?.language ?? undefined;
    for (const page of book.pages ?? []) {
      if (book.language === language && page.text?.trim()) out.push(page.text);
      if (bookTranslation === language && page.translation?.text?.trim()) {
        out.push(page.translation.text);
      }
      const extra = page.extraTranslations?.[language]?.text;
      if (extra?.trim()) out.push(extra);
      if (language === "en" && book.originalLanguage === "en" && page.originalText?.trim()) {
        out.push(page.originalText);
      }
    }
  }

  return out;
}

// --------------------------------------------------------------------------
// Counting
// --------------------------------------------------------------------------

function bump<K>(counts: Map<K, number>, key: K, by = 1): void {
  counts.set(key, (counts.get(key) ?? 0) + by);
}

/** Folded surface counts over a whole monolingual side, for the prefix guard. */
function frequencyTable(texts: readonly string[], language: LanguageCode): FrequencyTable {
  const counts = new Map<string, number>();
  for (const text of texts) {
    for (const token of surfaceTokens(text, language)) bump(counts, fold(token, language));
  }
  const table: Record<string, number> = {};
  for (const form of [...counts.keys()].sort()) table[form] = counts.get(form) as number;
  return table;
}

/**
 * Which surface spellings each key was seen as, so a candidate can be shown
 * the way the corpus actually writes it. Marks are kept here on purpose.
 */
type SurfaceIndex = Map<string, Map<string, number>>;

function indexSurfaces(
  texts: readonly string[],
  language: LanguageCode,
  freq: FrequencyTable,
): SurfaceIndex {
  const index: SurfaceIndex = new Map();
  for (const text of texts) {
    for (const token of surfaceTokens(text, language)) {
      const key = glossKeyWith(token, language, freq);
      let spellings = index.get(key);
      if (!spellings) {
        spellings = new Map<string, number>();
        index.set(key, spellings);
      }
      bump(spellings, token);
    }
  }
  return index;
}

/**
 * The spelling to show for a key: the commonest surface the corpus reduces to
 * it, ties broken in favour of a spelling that differs from the key only by
 * marks, and then on the string so the build stays deterministic.
 *
 * WHY FREQUENCY WINS OVER THE EXACT MATCH. Prefix stripping is a frequency
 * heuristic on the target side too, so a key can be a fragment rather than a
 * word: Arabic كلب ("dog") loses its ك and becomes لب, and the corpus happens
 * to contain لُبّ ("core"), which folds to exactly لب. Preferring the exact
 * match showed the learner لُب where the aligner had in fact found كلب — the
 * alignment right and the word wrong, which is the worst of both. The
 * commonest spelling that reduces to the key is the word the evidence is
 * actually about.
 */
function displayFor(key: string, language: LanguageCode, index: SurfaceIndex): string {
  const spellings = index.get(key);
  if (!spellings || spellings.size === 0) return key;

  const ranked = [...spellings.entries()].sort(
    (a, b) =>
      b[1] - a[1] ||
      Number(fold(b[0], language) === key) - Number(fold(a[0], language) === key) ||
      (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
  );
  return (ranked[0] as [string, number])[0];
}

// --------------------------------------------------------------------------
// IBM Model 1
// --------------------------------------------------------------------------

/**
 * t(target | source) after `iterations` rounds of EM, restricted to pairs the
 * corpus actually shows. Keys of the outer map are source forms, NULL_SOURCE
 * included.
 *
 * Segments are sets rather than token lists: a word repeated inside one
 * segment adds no evidence about which target word it corresponds to, and
 * deduplicating makes the model's counts agree with the document-frequency
 * counts the Dice term uses. That is a deviation from textbook Model 1 and it
 * is the right one here, where a "sentence" can be a whole page of a rhyme
 * with a refrain in it.
 */
function trainModel1(
  segments: readonly { source: readonly string[]; target: readonly string[] }[],
  iterations: number,
): Map<string, Map<string, number>> {
  // Initialize uniformly over the targets each source form is ever seen with.
  const table = new Map<string, Map<string, number>>();
  for (const segment of segments) {
    for (const source of segment.source) {
      let row = table.get(source);
      if (!row) {
        row = new Map<string, number>();
        table.set(source, row);
      }
      for (const target of segment.target) row.set(target, 0);
    }
  }
  for (const row of table.values()) {
    const uniform = row.size === 0 ? 0 : 1 / row.size;
    for (const target of row.keys()) row.set(target, uniform);
  }

  for (let round = 0; round < iterations; round++) {
    const counts = new Map<string, Map<string, number>>();
    const totals = new Map<string, number>();

    for (const segment of segments) {
      for (const target of segment.target) {
        // Posterior over which source form produced this target form.
        let denominator = 0;
        for (const source of segment.source) {
          denominator += table.get(source)?.get(target) ?? 0;
        }
        if (denominator <= 0) continue;

        for (const source of segment.source) {
          const probability = table.get(source)?.get(target) ?? 0;
          if (probability <= 0) continue;
          const share = probability / denominator;
          let row = counts.get(source);
          if (!row) {
            row = new Map<string, number>();
            counts.set(source, row);
          }
          bump(row, target, share);
          bump(totals, source, share);
        }
      }
    }

    for (const [source, row] of table) {
      const total = totals.get(source) ?? 0;
      const observed = counts.get(source);
      if (total <= 0 || !observed) {
        for (const target of row.keys()) row.set(target, 0);
        continue;
      }
      for (const target of row.keys()) row.set(target, (observed.get(target) ?? 0) / total);
    }
  }

  return table;
}

// --------------------------------------------------------------------------
// The build
// --------------------------------------------------------------------------

/**
 * scripts/build-vocab.ts's figures for the Hebrew corpus. The source side of
 * every table has to reproduce them exactly — see `hebrewCorpusText`.
 */
const EXPECTED_HEBREW = { runningWords: 139_388, lemmas: 12_409 } as const;

/**
 * The floors the coverage table is reported at. EMIT_FLOOR first, then the
 * values the hand calibration compared — see src/lib/gloss/index.ts for what
 * was measured at 0.04, 0.30 and 0.50 and why the shipped floor is 0.50.
 */
const BANDS = [EMIT_FLOOR, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5] as const;

/**
 * TWO KEYINGS OF THE SOURCE SIDE, and the reason is not symmetry.
 *
 * Keyed by lemma, the table is dense: evidence for כלב, הכלב and ולכלב all
 * lands on one entry. It is also, on a measurable minority of entries, a
 * confident lie, because `normalize` over-strips. לב ("heart") is the lemma of
 * both לב and כלב ("dog"), the corpus says "dog" far more often, and a
 * lemma-keyed table therefore glosses לב as "dog" with high confidence. That
 * is exactly the failure the brief forbids: the learner does not get a vague
 * answer, they get a wrong one that looks certain. The same mechanism puts
 * "soup" on רק, "fast" on הר and "king" on לך.
 *
 * Keyed by the exact spelling, nikud stripped and nothing else removed, those
 * entries are right — כלב is "dog", לב is "heart" — but the table is sparser,
 * because a word's evidence is divided across its prefixed variants and more
 * of them fall below MIN_PAIRS.
 *
 * So both are built, and src/lib/gloss/index.ts prefers the exact spelling and
 * falls back to the lemma. The reader taps a real word and gets the precise
 * answer; the pre-teach card, which only holds a lemma out of
 * `learner_words`, gets the dense one and the confidence that goes with it.
 */
type KeyOf = (token: string) => string;

interface Aligned {
  /** Distinct source keys, scored or not. */
  sourceForms: number;
  targetForms: number;
  entries: Record<string, GlossCandidate[]>;
}

function alignOneKeying(
  keyed: readonly { source: readonly string[]; target: readonly string[] }[],
  target: LanguageCode,
  targetSurfaces: SurfaceIndex,
): Aligned {
  const dfSource = new Map<string, number>();
  const dfTarget = new Map<string, number>();
  const cooc = new Map<string, Map<string, number>>();

  for (const segment of keyed) {
    for (const source of segment.source) {
      if (source === NULL_SOURCE) continue;
      bump(dfSource, source);
      let row = cooc.get(source);
      if (!row) {
        row = new Map<string, number>();
        cooc.set(source, row);
      }
      for (const word of segment.target) bump(row, word);
    }
    for (const word of segment.target) bump(dfTarget, word);
  }

  const forward = trainModel1(keyed, EM_ITERATIONS);
  const backward = trainModel1(
    keyed.map((segment) => ({
      source: [NULL_SOURCE, ...segment.target],
      target: segment.source.filter((word) => word !== NULL_SOURCE),
    })),
    EM_ITERATIONS,
  );

  const entries: Record<string, GlossCandidate[]> = {};

  for (const key of [...cooc.keys()].sort()) {
    if (key.length < MIN_KEY_LENGTH) continue;
    const row = cooc.get(key) as Map<string, number>;
    const candidates: GlossCandidate[] = [];

    for (const [word, together] of row) {
      if (together < MIN_PAIRS) continue;
      if (word.length < MIN_KEY_LENGTH) continue;
      const evidence: Evidence = {
        cooc: together,
        dfSource: dfSource.get(key) ?? 0,
        dfTarget: dfTarget.get(word) ?? 0,
        forward: forward.get(key)?.get(word) ?? 0,
        backward: backward.get(word)?.get(key) ?? 0,
      };
      const score = confidence(evidence);
      if (score < EMIT_FLOOR) continue;
      candidates.push({
        word,
        display: displayFor(word, target, targetSurfaces),
        confidence: Math.round(score * 10_000) / 10_000,
        pairs: together,
      });
    }

    const ranked = rankCandidates(candidates);
    if (ranked.length > 0) entries[key] = ranked;
  }

  return { sourceForms: dfSource.size, targetForms: dfTarget.size, entries };
}

interface PairReport {
  from: LanguageCode;
  to: LanguageCode;
  pagePairs: number;
  segments: number;
  splitPages: number;
  lemmas: Aligned;
  forms: Aligned;
  /** For each band: distinct corpus spellings `lookup` answers at or above it. */
  spellingsAtBand: Map<number, number>;
  /** For each band: share of the Hebrew corpus's running words covered. */
  tokenShareAtBand: Map<number, number>;
  table: GlossTable;
}

/** What the Hebrew side of the corpus looks like, counted once for every pair. */
interface CorpusCounts {
  /** Running words. */
  tokens: number;
  /** Folded spelling -> how often it occurs in the corpus. */
  tokensBySpelling: ReadonlyMap<string, number>;
  /** Folded spelling -> the lemma `normalize` maps it to. */
  lemmaOfSpelling: ReadonlyMap<string, string>;
  /** Distinct lemmas. */
  lemmas: number;
}

function countCorpus(texts: readonly string[], freq: FrequencyTable): CorpusCounts {
  const tokensBySpelling = new Map<string, number>();
  const lemmaOfSpelling = new Map<string, string>();
  const lemmas = new Set<string>();
  let tokens = 0;

  for (const text of texts) {
    for (const token of surfaceTokens(text, SOURCE)) {
      const spelling = fold(token, SOURCE);
      bump(tokensBySpelling, spelling);
      const lemma = glossKeyWith(token, SOURCE, freq);
      lemmaOfSpelling.set(spelling, lemma);
      lemmas.add(lemma);
      tokens += 1;
    }
  }

  return { tokens, tokensBySpelling, lemmaOfSpelling, lemmas: lemmas.size };
}

function buildPair(
  corpus: readonly StoredBook[],
  target: LanguageCode,
  sourceFreq: FrequencyTable,
  hebrew: CorpusCounts,
): PairReport {
  const pages = pagePairs(corpus, target);
  const segments = pages.flatMap((pair) => segmentsOf(pair.source, pair.target));
  const splitPages = pages.filter(
    (pair) => segmentsOf(pair.source, pair.target).length > 1,
  ).length;

  const targetText = monolingualText(corpus, target);
  const targetFreq = frequencyTable(targetText, target);
  const targetSurfaces = indexSurfaces(targetText, target, targetFreq);

  const targetKey: KeyOf = (token) => glossKeyWith(token, target, targetFreq);
  const lemmaKey: KeyOf = (token) => glossKeyWith(token, SOURCE, sourceFreq);
  const formKey: KeyOf = (token) => fold(token, SOURCE);

  /**
   * Keys per segment, deduplicated. NULL_SOURCE rides along on the source side
   * so a target word with no Hebrew counterpart has somewhere to go.
   */
  const keyWith = (sourceKey: KeyOf) =>
    segments.map((segment) => ({
      source: [
        NULL_SOURCE,
        ...new Set(surfaceTokens(segment.source, SOURCE).map(sourceKey)),
      ],
      target: [...new Set(surfaceTokens(segment.target, target).map(targetKey))],
    }));

  const lemmas = alignOneKeying(keyWith(lemmaKey), target, targetSurfaces);
  const forms = alignOneKeying(keyWith(formKey), target, targetSurfaces);

  /**
   * Coverage is reported through `lookup`, the same rule src/lib/gloss/index.ts
   * serves with — exact spelling first, lemma only where it agrees with it —
   * because the lemma table's own band counts overstate what a caller gets and
   * the exact-spelling table's understate it.
   *
   * Counted over spellings, which is what a tap in the reading view actually
   * holds, and reported two ways. The share of distinct spellings says how
   * much of the language is covered; the share of running words says how often
   * a tap lands on something glossable. They differ by roughly a factor of
   * five, and quoting either one alone is misleading.
   */
  const partial = { entries: lemmas.entries, forms: forms.entries };
  const spellingsAtBand = new Map<number, number>(BANDS.map((band) => [band, 0]));
  const tokenShareAtBand = new Map<number, number>(BANDS.map((band) => [band, 0]));

  for (const [spelling, tokens] of hebrew.tokensBySpelling) {
    const lemma = hebrew.lemmaOfSpelling.get(spelling) ?? spelling;
    for (const band of BANDS) {
      if (lookup(partial, spelling, lemma, band) === undefined) continue;
      spellingsAtBand.set(band, (spellingsAtBand.get(band) as number) + 1);
      tokenShareAtBand.set(band, (tokenShareAtBand.get(band) as number) + tokens);
    }
  }

  for (const band of BANDS) {
    const tokens = tokenShareAtBand.get(band) as number;
    tokenShareAtBand.set(band, hebrew.tokens === 0 ? 0 : tokens / hebrew.tokens);
  }

  return {
    from: SOURCE,
    to: target,
    pagePairs: pages.length,
    segments: segments.length,
    splitPages,
    lemmas,
    forms,
    spellingsAtBand,
    tokenShareAtBand,
    table: {
      from: SOURCE,
      to: target,
      segments: segments.length,
      sourceForms: lemmas.sourceForms,
      emitFloor: EMIT_FLOOR,
      builtOn: new Date().toISOString().slice(0, 10),
      entries: lemmas.entries,
      forms: forms.entries,
    },
  };
}

function writeArtifact(name: string, value: unknown): void {
  const file = join(OUT_DIR, name);
  writeFileSync(file, `${JSON.stringify(value)}\n`, "utf8");
  console.log(`  wrote ${file}`);
}

async function main(): Promise<void> {
  const sourceName = process.env.GLOSS_SOURCE ?? "local";
  const source = SOURCES[sourceName];
  if (!source) {
    throw new Error(
      `unknown GLOSS_SOURCE=${sourceName}; expected ${Object.keys(SOURCES).join(" | ")}`,
    );
  }

  console.log(`source: ${sourceName}`);
  const corpus = await source();

  // The Hebrew side's frequency table is counted over the whole monolingual
  // corpus, which is what makes these keys the same strings as the vocab index.
  const hebrewText = hebrewCorpusText(corpus);
  const sourceFreq = frequencyTable(hebrewText, SOURCE);

  const counts = countCorpus(hebrewText, sourceFreq);
  console.log(
    `hebrew corpus:   ${counts.tokens} running words, ${counts.tokensBySpelling.size} spellings,` +
      ` ${counts.lemmas} lemmas (expected ${EXPECTED_HEBREW.runningWords} / ${EXPECTED_HEBREW.lemmas})`,
  );
  if (counts.tokens !== EXPECTED_HEBREW.runningWords || counts.lemmas !== EXPECTED_HEBREW.lemmas) {
    console.log(
      "\n  DRIFT: the Hebrew side no longer matches the vocab index, so the keys of" +
        "\n  this artifact are no longer `learner_words.lemma`. Fix that before shipping" +
        "\n  it, or rebuild the vocab index and update both expectations together.",
    );
  }

  mkdirSync(OUT_DIR, { recursive: true });

  for (const target of TARGETS) {
    const report = buildPair(
      corpus,
      target,
      sourceFreq,
      counts,
    );
    writeArtifact(`${report.from}-${report.to}.json`, report.table);

    console.log(`\n${report.from}-${report.to}`);
    console.log(`  page pairs:    ${report.pagePairs}  (${report.splitPages} split into sentences)`);
    console.log(`  segments:      ${report.segments}`);
    console.log(`  aligned:       ${report.lemmas.sourceForms} lemmas, ${report.forms.sourceForms} spellings, ${report.lemmas.targetForms} target forms`);
    console.log(`  glossed:       ${Object.keys(report.lemmas.entries).length} lemmas, ${Object.keys(report.forms.entries).length} spellings above the emit floor`);
    console.log("  what `lookup` answers, by threshold:");
    console.log("  floor  spellings   of all spellings   of running words");
    for (const band of BANDS) {
      const spellings = report.spellingsAtBand.get(band) as number;
      const typeShare = (spellings / counts.tokensBySpelling.size) * 100;
      const tokenShare = (report.tokenShareAtBand.get(band) as number) * 100;
      console.log(
        `  ${band.toFixed(2)}  ${String(spellings).padStart(9)}   ${`${typeShare.toFixed(1)}%`.padStart(16)}   ${`${tokenShare.toFixed(1)}%`.padStart(16)}`,
      );
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
