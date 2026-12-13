/**
 * OFFLINE corpus index builder.  `npm run vocab:build`  (tsx, never at request time)
 *
 * Reads the mystory corpus, tokenizes every Hebrew page, counts surface forms,
 * runs the prefix heuristic over them and writes the prebuilt index that
 * src/lib/vocab reads at runtime:
 *
 *   src/lib/vocab/data/surface-freq.json  Record<string, number>  (see note)
 *   src/lib/vocab/data/lemmas.json        VocabEntry[]
 *   src/lib/vocab/data/books.json         BookVocab[]
 *
 * NOTE on surface-freq.json: normalize() needs the *surface-form* counts, not
 * the lemma counts, because the heuristic's own guard compares a candidate
 * remainder against the frequency of the form it is being stripped from. On
 * this corpus 637 of the 19,043 surface forms normalize differently if the
 * lemma table is substituted, so lemmas.json cannot stand in for it and the
 * index is three files rather than the two named in the module brief.
 *
 * THE CORPUS SOURCE IS SWAPPABLE. Everything below the `CorpusSource` boundary
 * is source-agnostic: it only ever sees `{ id, language, pages[].text }`. The
 * local-files source is implemented; the Supabase source is a stub that throws,
 * and wiring it up means filling in one function and nothing else. Pick one
 * with VOCAB_SOURCE=local|supabase.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { Book, BookVocab, Lemma, Page, VocabEntry } from "@learn/lib/types";
import { type FrequencyTable, normalizeWith } from "@learn/lib/vocab/prefix";
import { tokenize } from "@learn/lib/vocab/tokenize";

// --------------------------------------------------------------------------
// The corpus source boundary
// --------------------------------------------------------------------------

/**
 * The only thing the builder needs from a book. A narrowing of the shared
 * `Book`/`Page` contract, not a redefinition of it.
 */
export type CorpusBook = Pick<Book, "id" | "language"> & {
  pages: Pick<Page, "text">[];
};

/** Swap this out to build from somewhere else. */
export type CorpusSource = () => Promise<CorpusBook[]>;

const SCRIPT_DIR = resolve(fileURLToPath(import.meta.url), "..");
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_DIR = join(PROJECT_ROOT, "src", "lib", "vocab", "data");

/**
 * The mystory checkout's on-disk corpus: data/books/<slug>/book.json. Sibling
 * of this project by default; override with MYSTORY_DATA_DIR.
 */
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

/**
 * Not implemented. mystory's books live in the same Supabase project this app
 * reads from; when the corpus moves there, select books/pages here and return
 * the same shape. Nothing else in this file changes.
 */
const fromSupabase: CorpusSource = async () => {
  throw new Error("VOCAB_SOURCE=supabase is not implemented yet; use VOCAB_SOURCE=local");
};

const SOURCES: Record<string, CorpusSource> = {
  local: fromLocalFiles,
  supabase: fromSupabase,
};

// --------------------------------------------------------------------------
// The build, source-agnostic from here down
// --------------------------------------------------------------------------

/** Books the learner layer indexes. mystory also holds Arabic and untagged rows. */
const CORPUS_LANGUAGE = "he";

interface BuildResult {
  books: number;
  runningWords: number;
  surfaceForms: number;
  lemmas: VocabEntry[];
  bookVocabs: BookVocab[];
  surfaceFrequencies: Record<string, number>;
}

function bump(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

/**
 * Frequency-ranked, most frequent first. Ties break on the form itself (UTF-16
 * code-unit order) so a rebuild of an unchanged corpus is byte-identical.
 */
function rank(counts: Map<Lemma, number>): VocabEntry[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([lemma, count], index) => ({ rank: index + 1, lemma, count }));
}

function build(corpus: CorpusBook[]): BuildResult {
  const hebrew = corpus.filter((book) => book.language === CORPUS_LANGUAGE);

  // Pass 1 — tokenize once, keep each book's tokens, count surface forms.
  const surface = new Map<string, number>();
  const tokensByBook = new Map<string, string[]>();
  let runningWords = 0;

  for (const book of hebrew) {
    const tokens: string[] = [];
    for (const page of book.pages ?? []) {
      tokens.push(...tokenize(page.text ?? ""));
    }
    for (const token of tokens) bump(surface, token);
    runningWords += tokens.length;
    tokensByBook.set(book.id, tokens);
  }

  const surfaceFrequencies: Record<string, number> = {};
  for (const form of [...surface.keys()].sort()) {
    surfaceFrequencies[form] = surface.get(form) as number;
  }
  const freq: FrequencyTable = surfaceFrequencies;

  // Pass 2 — normalize each distinct surface form exactly once, then fold the
  // corpus and the per-book counts onto the resulting lemmas.
  const lemmaOf = new Map<string, Lemma>();
  for (const form of surface.keys()) lemmaOf.set(form, normalizeWith(form, freq));

  const corpusLemmas = new Map<Lemma, number>();
  for (const [form, count] of surface) {
    const lemma = lemmaOf.get(form) as Lemma;
    corpusLemmas.set(lemma, (corpusLemmas.get(lemma) ?? 0) + count);
  }

  const bookVocabs: BookVocab[] = hebrew.map((book) => {
    const tokens = tokensByBook.get(book.id) ?? [];
    const counts = new Map<Lemma, number>();
    for (const token of tokens) bump(counts, lemmaOf.get(token) as Lemma);

    const lemmas: Record<Lemma, number> = {};
    for (const [lemma, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
      lemmas[lemma] = count;
    }
    return { bookId: book.id, tokens: tokens.length, lemmas };
  });

  return {
    books: hebrew.length,
    runningWords,
    surfaceForms: surface.size,
    lemmas: rank(corpusLemmas),
    bookVocabs,
    surfaceFrequencies,
  };
}

function writeArtifact(name: string, value: unknown): void {
  const file = join(OUT_DIR, name);
  writeFileSync(file, `${JSON.stringify(value)}\n`, "utf8");
  console.log(`  wrote ${file}`);
}

/**
 * The figures this build is expected to reproduce, and a tripwire: a silent
 * change here means the artifacts no longer agree with `learner_words.lemma`.
 *
 * Updated 2026-12-07, with what moved and why, because a tripwire nobody can
 * explain gets ignored:
 *
 *   runningWords 139,388 → 139,403 (+15) and surfaceForms 19,043 → 19,038 (−5)
 *     The corpus itself changed; the library is still being edited. Verified
 *     independent of the code by rebuilding with the previous normalizer on
 *     the current corpus, which gives exactly these two numbers.
 *
 *   lemmas 12,409 → 12,471 (+62)
 *     The lexical guard in src/lib/vocab/prefix.ts. 64 words this course
 *     teaches had been merged into unrelated ones (לחם into חם, כלב into לב)
 *     and now keep their own lemma. Isolated the same way: the previous
 *     normalizer on this corpus gives 12,408, so the guard accounts for +63
 *     and corpus drift for −1.
 *
 *   top 12 — מה and לי left it, אבל and כמו entered
 *     Not a regression, the point of the change. מה had been counting למה
 *     (why) and כמה (how many) as itself, which is what inflated it to rank 7.
 */
const EXPECTED = {
  runningWords: 139_403,
  surfaceForms: 19_038,
  lemmas: 12_471,
  top: "את לא על כל הוא אני של היא זה עם אבל כמו",
};

async function main(): Promise<void> {
  const sourceName = process.env.VOCAB_SOURCE ?? "local";
  const source = SOURCES[sourceName];
  if (!source) {
    throw new Error(`unknown VOCAB_SOURCE=${sourceName}; expected ${Object.keys(SOURCES).join(" | ")}`);
  }

  console.log(`source: ${sourceName}`);
  const corpus = await source();
  const result = build(corpus);

  mkdirSync(OUT_DIR, { recursive: true });
  writeArtifact("surface-freq.json", result.surfaceFrequencies);
  writeArtifact("lemmas.json", result.lemmas);
  writeArtifact("books.json", result.bookVocabs);

  const top = result.lemmas.slice(0, 12).map((entry) => entry.lemma).join(" ");
  console.log(`\nbooks (${CORPUS_LANGUAGE}):    ${result.books} of ${corpus.length}`);
  console.log(`running words:   ${result.runningWords}  (expected ${EXPECTED.runningWords})`);
  console.log(`surface forms:   ${result.surfaceForms}  (expected ${EXPECTED.surfaceForms})`);
  console.log(`lemmas:          ${result.lemmas.length}  (expected ${EXPECTED.lemmas})`);
  console.log(`top 12:          ${top}`);
  console.log(`expected top 12: ${EXPECTED.top}`);
  console.log(`top 12 counts:   ${result.lemmas.slice(0, 12).map((e) => e.count).join(" ")}`);

  const drift = [
    result.runningWords !== EXPECTED.runningWords && "runningWords",
    result.surfaceForms !== EXPECTED.surfaceForms && "surfaceForms",
    result.lemmas.length !== EXPECTED.lemmas && "lemmas",
    top !== EXPECTED.top && "top12",
  ].filter((x): x is string => typeof x === "string");

  console.log(drift.length === 0 ? "\nmatches the Python original." : `\nDRIFT: ${drift.join(", ")}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
