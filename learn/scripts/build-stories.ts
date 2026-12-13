/**
 * OFFLINE story-page builder.  `npm run stories:build`  (tsx, never at request time)
 *
 * Answers one question and writes the answer down:
 *
 *   FOR A GIVEN LESSON, WHICH CORPUS PAGES USE THAT LESSON'S WORDS?
 *
 *   src/lib/stories/data/he.json   StoriesFile
 *   src/lib/stories/data/ar.json
 *   src/lib/stories/data/en.json
 *
 *   npm run stories:build            all three
 *   npm run stories:build -- ar      just Arabic
 *
 * WHY IT EXISTS. The app teaches ~820 curated words per language in 19 themed
 * lessons (src/lib/groups) and it owns a library of illustrated picture books,
 * which is the whole reason the product exists. Until this artifact the two
 * were unconnected: a learner finished a stage and there was nothing to read.
 *
 * WHAT IT DOES *NOT* CLAIM, which is the design constraint the whole module is
 * shaped by. These are not graded readers. No book in this corpus reaches the
 * 95% known-word coverage that independent reading needs — measured earlier in
 * this project, and it held for no book at any level — so nothing here may say
 * or imply "you can read this now". The claim this artifact supports is the
 * narrower true one: "this page uses N words you have learned." That is
 * retrieval practice in a real sentence beside a real illustration, it is
 * worth offering from lesson 1, and it is all that is offered. See the header
 * of src/lib/stories/types.ts for the fields that are deliberately missing so
 * that a caller cannot accidentally make the false claim.
 *
 * MATCHING IS ON THE SURFACE FORMS ALREADY IN THE GROUPS ARTIFACT
 * (`GroupWord.forms`), not on a normalizer written here. Those arrays are the
 * spellings scripts/build-groups.ts found in this very corpus for each word,
 * prefixed variants included, and a second normalizer would only disagree with
 * the first. All of the matching lives in src/lib/stories/match.ts, which is
 * pure and tested; all of the ordering lives in src/lib/stories/rank.ts, which
 * defends its weights at length. This file is the corpus reader and the report.
 *
 * NO IMPORT FROM "@learn/lib/stories" OR "@learn/lib/groups" — the index files pull in
 * `server-only`, which throws under tsx and has twice bitten this project.
 * The pure modules are imported from their own paths, exactly as
 * scripts/build-meanings.ts does.
 *
 * EVERY NUMBER THIS SCRIPT PRINTS IS COUNTED FROM THE CORPUS IT JUST READ.
 * There is no expected-value table and no constant standing in for a
 * measurement. Point MYSTORY_DATA_DIR at a 46-book subset and the log says 46;
 * point it at the owner's 522-book library and the log says 522 and every
 * figure moves with it.
 *
 * WHERE EACH LANGUAGE'S TEXT COMES FROM. One corpus, three languages, because
 * these books are translations of one another — the same three places
 * scripts/build-groups.ts and scripts/build-meanings.ts read, so the forms
 * this build sees are the forms the group words came from:
 *
 *   he   `pages[].text`
 *   ar   `pages[].translation.text` where `book.translation.language` is "ar",
 *        plus `pages[].extraTranslations.ar.text`
 *   en   `pages[].originalText` where `book.originalLanguage` is "en"
 *
 * ONE TEXT PER PAGE PER LANGUAGE, unlike those two scripts. They count words
 * and may add up every source they find; this one hands a sentence to a
 * reading screen, so it picks a single source in the documented order above
 * and matches against the same string it emits. A page whose evidence came
 * from text the screen does not show would be a lie of a quieter kind. The log
 * prints how many pages had more than one source so the choice stays visible.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { GroupsFile, ThemeId } from "@learn/lib/groups/types";
import { THEMES } from "@learn/lib/groups/themes";
import { type LanguageCode, isLanguageCode } from "@learn/lib/lang";
import { type FormCollision, formIndex, lessonWord, matchPage } from "@learn/lib/stories/match";
import {
  MIN_MATCHES,
  RANKING,
  isGlueOnly,
  pageKey,
  rankPages,
  scoreOf,
  weightBearingCount,
} from "@learn/lib/stories/rank";
import type {
  StoriesFile,
  StoryBook,
  StoryLesson,
  StoryMatch,
  StoryPageText,
} from "@learn/lib/stories/types";

// --------------------------------------------------------------------------
// Paths
// --------------------------------------------------------------------------

const SCRIPT_DIR = resolve(fileURLToPath(import.meta.url), "..");
const PROJECT_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_DIR = join(PROJECT_ROOT, "src", "lib", "stories", "data");
const GROUPS_DIR = join(PROJECT_ROOT, "src", "lib", "groups", "data");

/** Sibling mystory checkout by default; override with MYSTORY_DATA_DIR. */
const CORPUS_DIR =
  process.env.MYSTORY_DATA_DIR ?? resolve(PROJECT_ROOT, "..", "data", "books");

const ALL_LANGUAGES: readonly LanguageCode[] = ["he", "ar", "en"];

// --------------------------------------------------------------------------
// The corpus, as it sits on disk
// --------------------------------------------------------------------------

/**
 * The fields this build reads. Deliberately NOT a narrowing of the shared
 * `Book`/`Page` contract: `status`, `translation`, `extraTranslations` and
 * `originalText` are mystory columns that src/lib/types.ts does not model, and
 * `Page.translations` in the contract is a different shape that nothing fills
 * yet. Same situation, and the same note, as scripts/build-groups.ts.
 */
interface StoredPage {
  index?: number;
  text?: string;
  originalText?: string;
  image?: string | null;
  imageAlt?: string | null;
  translation?: { text?: string } | null;
  extraTranslations?: Record<string, { text?: string } | undefined> | null;
}

interface StoredBook {
  id: string;
  slug?: string;
  title?: string;
  status?: string | null;
  language?: string | null;
  originalLanguage?: string | null;
  translation?: { language?: string | null } | null;
  pages?: StoredPage[] | null;
}

function readCorpus(): StoredBook[] {
  if (!existsSync(CORPUS_DIR)) {
    throw new Error(
      `corpus not found at ${CORPUS_DIR} — point MYSTORY_DATA_DIR at the mystory checkout's data/books`,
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
 * Every place one language's text could sit on one page, in the order this
 * build trusts them. See the header on why only the first is used.
 */
function pageSources(book: StoredBook, page: StoredPage, language: LanguageCode): string[] {
  const parallel = book.translation?.language === language;
  const original = book.originalLanguage === language;
  return [
    language === "he" ? page.text : undefined,
    original ? page.originalText : undefined,
    parallel ? page.translation?.text : undefined,
    page.extraTranslations?.[language]?.text,
  ].filter((text): text is string => typeof text === "string" && text.trim().length > 0);
}

// --------------------------------------------------------------------------
// The groups artifact: what each lesson teaches
// --------------------------------------------------------------------------

function groupsFile(language: LanguageCode): GroupsFile {
  const file = join(GROUPS_DIR, `${language}.json`);
  if (!existsSync(file)) {
    throw new Error(`groups artifact missing: ${file} — run \`npm run groups:build\``);
  }
  return JSON.parse(readFileSync(file, "utf8")) as GroupsFile;
}

/**
 * ONE LESSON PER THEME, numbered by the theme's place in the teaching order —
 * the same rule src/lib/lessons/index.ts applies, so lesson 17 here is lesson
 * 17 there. A theme the groups artifact has no words for produces no lesson
 * rather than an empty one.
 */
interface Lesson {
  theme: ThemeId;
  order: number;
  name: string;
  words: string[];
  index: ReturnType<typeof formIndex>;
}

function lessonsOf(language: LanguageCode): Lesson[] {
  const groups = groupsFile(language);
  const out: Lesson[] = [];
  THEMES.forEach((theme, position) => {
    const group = groups.groups.find((candidate) => candidate.id === theme.id);
    if (!group || group.words.length === 0) return;
    out.push({
      theme: theme.id,
      order: position + 1,
      name: theme.name,
      words: group.words.map((word) => word.word),
      index: formIndex(group.words.map(lessonWord)),
    });
  });
  return out;
}

// --------------------------------------------------------------------------
// The build, one language at a time
// --------------------------------------------------------------------------

/** Per-lesson figures, all counted, for the log and the report. */
interface LessonReport {
  theme: ThemeId;
  order: number;
  name: string;
  words: number;
  pages: number;
  /** Pages carrying two or more of the lesson's words. */
  pagesMulti: number;
  /** Pages carrying an illustration. */
  pagesIllustrated: number;
  /** Pages from a published book: what /media will actually serve. */
  pagesPublished: number;
  /** Published AND illustrated: the pages a story card can really render. */
  pagesServable: number;
  books: number;
  glueOnlyDropped: number;
  collisions: readonly FormCollision[];
  /** The top-ranked page, for the log. */
  best?: { key: string; score: number; words: string[] };
}

interface LanguageBuild {
  file: StoriesFile;
  lessons: LessonReport[];
  /** Pages where more than one source carried this language. */
  multiSource: number;
}

/**
 * `--cap=N` trims each lesson's list to its best N pages.
 *
 * UNCAPPED BY DEFAULT, on purpose. The artifact is evidence, and the screens
 * that will read it do not agree on how much they want: a lesson card wants
 * twelve pages, a revision screen wants the ones whose words are due, and a UI
 * that can only render a published book's illustration may have to walk a long
 * way down the list to find one (on the subset read here, 4.7% of matches come
 * from a published book). Capping by rank would silently decide that for all
 * of them. The flag is here because the owner's library is eleven times this
 * one and the log prints the size, so whoever rebuilds can see what an uncapped
 * artifact costs and set a cap with a number in front of them rather than a
 * guess.
 */
function capFlag(): number | undefined {
  const flag = process.argv.find((argument) => argument.startsWith("--cap="));
  if (!flag) return undefined;
  const value = Number(flag.slice("--cap=".length));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`--cap must be a positive integer, got ${flag}`);
  }
  return value;
}

function buildLanguage(language: LanguageCode, corpus: readonly StoredBook[]): LanguageBuild {
  const lessons = lessonsOf(language);

  const books: Record<string, StoryBook> = {};
  const pages: Record<string, StoryPageText> = {};
  const matches = new Map<ThemeId, StoryMatch[]>();
  const glueOnly = new Map<ThemeId, number>();
  for (const lesson of lessons) {
    matches.set(lesson.theme, []);
    glueOnly.set(lesson.theme, 0);
  }

  const corpusCounts = {
    books: corpus.length,
    booksWithLanguage: 0,
    booksPublished: 0,
    pages: 0,
    pagesIllustrated: 0,
    pagesDescribed: 0,
    pagesPublished: 0,
  };
  let multiSource = 0;

  for (const book of corpus) {
    const published = book.status === "published";
    if (published) corpusCounts.booksPublished += 1;

    let carried = false;

    (book.pages ?? []).forEach((page, position) => {
      const sources = pageSources(book, page, language);
      if (sources.length === 0) return;
      if (sources.length > 1) multiSource += 1;
      const text = sources[0] as string;

      carried = true;
      corpusCounts.pages += 1;
      const image = page.image ?? undefined;
      const imageAlt = page.imageAlt ?? undefined;
      if (image) corpusCounts.pagesIllustrated += 1;
      if (image && imageAlt) corpusCounts.pagesDescribed += 1;
      if (published) corpusCounts.pagesPublished += 1;

      const pageIndex = page.index ?? position;
      const key = pageKey(book.id, pageIndex);
      let stored = false;

      for (const lesson of lessons) {
        const words = matchPage(text, language, lesson.index);
        if (words.length === 0) continue;
        if (isGlueOnly(words)) {
          glueOnly.set(lesson.theme, (glueOnly.get(lesson.theme) ?? 0) + 1);
          continue;
        }
        const bearing = weightBearingCount(words);
        if (bearing < MIN_MATCHES) continue;

        if (!stored) {
          pages[key] = {
            bookId: book.id,
            pageIndex,
            text,
            ...(image ? { image } : {}),
            ...(image && imageAlt ? { imageAlt } : {}),
          };
          stored = true;
        }
        (matches.get(lesson.theme) as StoryMatch[]).push({
          page: key,
          words,
          matchCount: words.length,
          weightBearingCount: bearing,
          score: scoreOf(words, { illustrated: Boolean(image), described: Boolean(image && imageAlt) }),
        });
      }

      if (stored && !books[book.id]) {
        books[book.id] = {
          id: book.id,
          slug: book.slug ?? book.id,
          title: book.title ?? "",
          status: book.status ?? "",
          published,
        };
      }
    });

    if (carried) corpusCounts.booksWithLanguage += 1;
  }

  const reports: LessonReport[] = [];
  const emitted: StoryLesson[] = [];
  let glueOnlyTotal = 0;
  const cap = capFlag();

  for (const lesson of lessons) {
    const all = rankPages(matches.get(lesson.theme) as StoryMatch[], (match) => match.page);
    const ranked = cap === undefined ? all : all.slice(0, cap);
    const dropped = glueOnly.get(lesson.theme) ?? 0;
    glueOnlyTotal += dropped;

    let illustrated = 0;
    let publishedPages = 0;
    let servable = 0;
    let multi = 0;
    const lessonBooks = new Set<string>();
    for (const match of ranked) {
      const page = pages[match.page] as StoryPageText;
      const book = books[page.bookId] as StoryBook;
      lessonBooks.add(page.bookId);
      if (page.image) illustrated += 1;
      if (book.published) publishedPages += 1;
      if (page.image && book.published) servable += 1;
      if (match.matchCount >= 2) multi += 1;
    }

    const best = ranked[0];
    reports.push({
      theme: lesson.theme,
      order: lesson.order,
      name: lesson.name,
      words: lesson.words.length,
      pages: ranked.length,
      pagesMulti: multi,
      pagesIllustrated: illustrated,
      pagesPublished: publishedPages,
      pagesServable: servable,
      books: lessonBooks.size,
      glueOnlyDropped: dropped,
      collisions: lesson.index.collisions,
      ...(best
        ? { best: { key: best.page, score: best.score, words: best.words.map((hit) => hit.word) } }
        : {}),
    });

    // A lesson with no matched page is still emitted, with an empty list. The
    // API answering "no pages" from data beats it answering "no such lesson"
    // from a missing key, and the report has to be able to name the lesson
    // that starved.
    emitted.push({
      theme: lesson.theme,
      order: lesson.order,
      name: lesson.name,
      words: lesson.words,
      pages: ranked,
    });
  }

  // Nothing unreferenced ships. Without `--cap` every stored page is cited by
  // the lesson that stored it; with it, a page that only a trimmed match cited
  // would otherwise be left behind as dead weight in the artifact.
  const cited = new Set(emitted.flatMap((lesson) => lesson.pages.map((match) => match.page)));
  const keptPages: Record<string, StoryPageText> = {};
  const keptBooks: Record<string, StoryBook> = {};
  for (const key of cited) {
    const page = pages[key] as StoryPageText;
    keptPages[key] = page;
    keptBooks[page.bookId] = books[page.bookId] as StoryBook;
  }

  const file: StoriesFile = {
    language,
    builtOn: new Date().toISOString().slice(0, 10),
    corpus: corpusCounts,
    ranking: { ...RANKING, glueOnlyDropped: glueOnlyTotal },
    books: sortedRecord(keptBooks),
    pages: sortedRecord(keptPages),
    lessons: emitted,
  };

  return { file, lessons: reports, multiSource };
}

/** Key order fixed, so a rebuild of an unchanged corpus is byte-identical. */
function sortedRecord<T>(record: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const key of Object.keys(record).sort()) out[key] = record[key] as T;
  return out;
}

// --------------------------------------------------------------------------
// The report
// --------------------------------------------------------------------------

function pad(value: string | number, width: number): string {
  return String(value).padStart(width);
}

function padEnd(value: string, width: number): string {
  return value.length > width ? `${value.slice(0, width - 1)}…` : value.padEnd(width);
}

function reportLanguage(build: LanguageBuild): void {
  const { file, lessons } = build;
  const c = file.corpus;

  console.log(`\n=== ${file.language} ===`);
  console.log(
    `corpus: ${c.books} book folders read, ${c.booksWithLanguage} carry ${file.language}, ` +
      `${c.booksPublished} published`,
  );
  console.log(
    `pages in ${file.language}: ${c.pages}  illustrated ${c.pagesIllustrated}  ` +
      `described ${c.pagesDescribed}  in a published book ${c.pagesPublished}`,
  );
  if (build.multiSource > 0) {
    console.log(
      `${build.multiSource} pages had more than one ${file.language} source; the first was used`,
    );
  }

  if (c.pages === 0) {
    console.log(
      `NO ${file.language} TEXT IN THIS CORPUS. Every lesson is empty — not because the ` +
        `lessons are thin but because this subset carries no ${file.language} at all.`,
    );
  }

  console.log(
    `\n  # lesson                 words   pages   >=2w  illus   pub  servable  books`,
  );
  for (const lesson of lessons) {
    console.log(
      `  ${pad(lesson.order, 2)} ${padEnd(lesson.name, 22)} ${pad(lesson.words, 5)} ` +
        `${pad(lesson.pages, 7)} ${pad(lesson.pagesMulti, 6)} ${pad(lesson.pagesIllustrated, 6)} ` +
        `${pad(lesson.pagesPublished, 5)} ${pad(lesson.pagesServable, 9)} ${pad(lesson.books, 6)}`,
    );
  }

  const starving = lessons.filter((lesson) => lesson.pages === 0);
  const thin = lessons.filter((lesson) => lesson.pages > 0 && lesson.pages < 5);
  console.log(
    starving.length === 0
      ? "\nno lesson starves: every lesson matched at least one page"
      : `\nSTARVING (0 pages): ${starving.map((l) => `${l.order} ${l.name}`).join(", ")}`,
  );
  if (thin.length > 0) {
    console.log(
      `THIN (<5 pages): ${thin.map((l) => `${l.order} ${l.name} (${l.pages})`).join(", ")}`,
    );
  }

  // What the published-only filter costs, counted rather than asserted: these
  // are the pages a UI that filters on `published` would have to drop.
  const total = lessons.reduce((sum, lesson) => sum + lesson.pages, 0);
  const published = lessons.reduce((sum, lesson) => sum + lesson.pagesPublished, 0);
  const servable = lessons.reduce((sum, lesson) => sum + lesson.pagesServable, 0);
  const emptyAfter = lessons.filter(
    (lesson) => lesson.pages > 0 && lesson.pagesPublished === 0,
  );
  console.log(
    `\npublished-only filter: ${published} of ${total} lesson-page matches survive ` +
      `(${share(published, total)}), ${servable} of those also carry an illustration`,
  );
  if (emptyAfter.length > 0) {
    console.log(
      `  it empties ${emptyAfter.length} of ${lessons.length} lessons: ` +
        `${emptyAfter.map((l) => `${l.order} ${l.name}`).join(", ")}`,
    );
  }

  console.log(
    `glue-only pages dropped (every matched word is a function word): ` +
      `${file.ranking.glueOnlyDropped}`,
  );
  const collisions = lessons.flatMap((lesson) =>
    lesson.collisions.map((collision) => `${lesson.order}:${collision.form} ${collision.kept}>${collision.lost}`),
  );
  console.log(
    collisions.length === 0
      ? "no surface form claimed by two words of one lesson"
      : `form collisions (earlier word kept): ${collisions.slice(0, 12).join(", ")}` +
          (collisions.length > 12 ? ` … ${collisions.length} in all` : ""),
  );
}

function share(part: number, whole: number): string {
  if (whole === 0) return "n/a";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

/**
 * WHAT THE RANKING ACTUALLY DID, so a person can see what floats to the top
 * rather than taking src/lib/stories/rank.ts's word for it. For the three
 * lessons with the most matches: the top three pages with their evidence, and
 * the page that would have been first under the rival rule "most words,
 * ignore the picture".
 */
function reportRanking(build: LanguageBuild): void {
  const { file } = build;
  const byPages = [...file.lessons]
    .filter((lesson) => lesson.pages.length > 0)
    .sort((a, b) => b.pages.length - a.pages.length)
    .slice(0, 3);
  if (byPages.length === 0) return;

  console.log(`\nwhat the ranking floats to the top (${file.language}):`);
  for (const lesson of byPages) {
    console.log(`  lesson ${lesson.order} ${lesson.name} — ${lesson.pages.length} pages`);
    for (const match of lesson.pages.slice(0, 3)) {
      const page = file.pages[match.page] as StoryPageText;
      const book = file.books[page.bookId] as StoryBook;
      const marks = [
        page.image ? "illustrated" : "no picture",
        page.imageAlt ? "described" : undefined,
        book.published ? "published" : `status=${book.status}`,
      ].filter((mark): mark is string => mark !== undefined);
      console.log(
        `    score ${pad(match.score, 3)}  ${match.matchCount} words ` +
          `[${match.words.map((hit) => hit.word).join(" ")}]  ${marks.join(", ")}`,
      );
      console.log(`      ${match.page}  ${oneLine(page.text)}`);
    }
    // The same list under the rival rule — "most words, ignore the picture" —
    // so the illustration weight is seen earning its place, or not.
    const rivalOrder = [...lesson.pages].sort(
      (a, b) => b.matchCount - a.matchCount || (a.page < b.page ? -1 : 1),
    );
    const rival = rivalOrder[0];
    const top = lesson.pages[0];
    if (rival && top) {
      console.log(
        rival.page === top.page
          ? `    ignoring the illustration would not change the top page`
          : `    ignoring the illustration would put ${rival.page} first instead ` +
              `(${rival.matchCount} words, ${file.pages[rival.page]?.image ? "illustrated" : "no picture"})`,
      );
    }
    const moved = lesson.pages.filter(
      (match, position) => rivalOrder[position]?.page !== match.page,
    ).length;
    console.log(
      `    the illustration and description weights move ${moved} of ${lesson.pages.length} ` +
        `pages out of pure word-count order`,
    );
  }
}

// --------------------------------------------------------------------------
// main
// --------------------------------------------------------------------------

function writeArtifact(file: StoriesFile): void {
  const path = join(OUT_DIR, `${file.language}.json`);
  writeFileSync(path, `${JSON.stringify(file)}\n`, "utf8");
  const bytes = readFileSync(path).length;
  const kept = Object.keys(file.pages).length;
  console.log(
    `\nwrote ${path}  ${(bytes / 1024).toFixed(0)} KiB  ` +
      `${kept} of ${file.corpus.pages} ${file.language} pages matched some lesson, ` +
      `${file.lessons.reduce((sum, lesson) => sum + lesson.pages.length, 0)} lesson-page matches`,
  );
  // Stated per book read rather than projected to any particular library size:
  // the only honest way to say what a bigger corpus will cost from here.
  console.log(
    `  that is ${(bytes / 1024 / Math.max(file.corpus.books, 1)).toFixed(1)} KiB per book ` +
      `read — scale it by your own library and pass --cap=N if it is too much`,
  );
}

function main(): void {
  const asked = process.argv.slice(2).filter((argument) => !argument.startsWith("-"));
  const languages = asked.length > 0 ? asked.filter(isLanguageCode) : ALL_LANGUAGES;
  const unknown = asked.filter((argument) => !isLanguageCode(argument));
  if (unknown.length > 0) {
    throw new Error(`not a language this engine has an index for: ${unknown.join(", ")}`);
  }

  console.log(`corpus: ${CORPUS_DIR}`);
  const corpus = readCorpus();
  console.log(`read ${corpus.length} book folders`);
  if (corpus.length === 0) {
    throw new Error(`no book.json under ${CORPUS_DIR}`);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  for (const language of languages) {
    const build = buildLanguage(language, corpus);
    reportLanguage(build);
    reportRanking(build);
    writeArtifact(build.file);
  }

  console.log(
    `\nTokenizing and marks come from src/lib/lang; matching from ` +
      `src/lib/stories/match.ts; ordering from src/lib/stories/rank.ts. ` +
      `Every figure above was counted from ${CORPUS_DIR}.`,
  );
  console.log(
    `Nothing here says a learner can READ a book. The only claim the artifact ` +
      `supports is "this page uses N words you have learned".`,
  );
}

/** A page of text on one log line. */
function oneLine(text: string): string {
  const flat = text.replace(/\s+/gu, " ").trim();
  return flat.length > 90 ? `${flat.slice(0, 89)}…` : flat;
}

try {
  main();
} catch (error: unknown) {
  console.error(error);
  process.exitCode = 1;
}
