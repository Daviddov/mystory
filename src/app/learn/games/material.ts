/**
 * The corpus material a game round is built from.
 *
 * One loader for the whole section, because every screen here needs the same
 * three things out of the same books and loading them twice would double the
 * cost of a menu.
 *
 * COST, and why it is bounded the way it is. Architecture gap 14 is that
 * /learn queries all 505 books on every render, "the same shape of load that
 * got mystory paused". So: ONE listing query (`listBooks` is React-cached and
 * selects no page text), then at most MAX_BOOKS full book reads. Nothing here
 * walks the library. Reading the learner's cookie makes every caller
 * per-request by construction, which is why no page in this section sets
 * `force-dynamic` — it would be redundant and it would hide that fact.
 *
 * WHICH BOOKS. The learner's own, most recently started first: a cloze
 * sentence has to be a sentence they have actually read. The picture games
 * need pictures from at least four DIFFERENT books (see
 * src/components/games/pictures.ts), and a learner two books in does not have
 * four, so the rest is filled from the library. That is sound for pictures —
 * the illustration carries the meaning, so an unseen page is still answerable
 * — and it is why cloze and the picture games draw from different subsets
 * here.
 *
 * LANGUAGE. THE BUG THIS FILE WAS CARRYING. Every item used to be built from
 * `Book.language` — the language the book is WRITTEN in, which on this corpus
 * is Hebrew — and the listening game keyed its answers off
 * `Learner.helpLanguage`, which is the parallel-text key and not the language
 * anybody is learning. For a Hebrew speaker learning Arabic that meant the
 * cloze blanked a word in the HEBREW sentence: the games drilled the learner's
 * own language and called it practice.
 *
 * So the one question this module asks of a page is `textIn(page, lang)`: the
 * page's own text when the book is written in that language, the matching
 * entry of `Page.translations` when it is not, and NOTHING when the corpus does
 * not carry that page in that language. Nothing falls back to another
 * language — falling back is precisely the bug. What the material cannot fill,
 * it reports, and the card says so in the learner's own words.
 *
 * `rulesFor` still answers what a word is, which direction the text runs and
 * whether the language has optional marks to fade. No letter range and no
 * direction is written here.
 */
import "server-only";
import { getBook, listBooks, listLearnerBooks } from "@learn/lib/data";
import { isLanguageCode, rulesFor, type LanguageCode } from "@learn/lib/lang";
import { describedBookIds } from "@learn/lib/stories";
import type { Book, BookSummary, Learner, Page, PageText, TextVariety, WordState } from "@learn/lib/types";
import { firstSentences, sentencesOf, wordCount } from "@learn/components/games/text";
import { CHOICES } from "@learn/components/games/types";
import type { ClozeSentence, PicturePage } from "@learn/components/games/types";
import type { ListenSource } from "@learn/components/games/listen";
import { MIN_CONTEXT_WORDS, MAX_SENTENCE_CHARS } from "@learn/components/games/cloze";
import { MIN_PICTURE_WORDS } from "@learn/components/games/pictures";

/** Never open more than this many books to build one round. */
export const MAX_BOOKS = 6;

/** Pages taken from any one book, so no single story floods the board. */
export const MAX_PAGES_PER_BOOK = 4;

/** A page's text, trimmed to whole sentences, for a picture item. */
export const MAX_PICTURE_CHARS = 160;

/**
 * What one language of the material came to, page by page, as the material was
 * read. Reported rather than summarised: "the Arabic side of these six books
 * has 41 pages, 38 of them illustrated and 12 of those described" is a fact
 * somebody can act on, and "the game is empty" is not.
 */
export interface LanguageTally {
  lang: LanguageCode;
  /** Pages that carry text in this language at all. */
  pages: number;
  /** Of those, pages that also carry an illustration. */
  illustrated: number;
  /** Of those, pages whose illustration the corpus describes (`imageAlt`). */
  described: number;
  /** Of those, pages whose text is long enough to be a picture item's caption. */
  pictureItems: number;
}

export interface GameMaterial {
  /** The language the learner is learning: what every item is built in. */
  learning: LanguageCode;
  /** The language the learner reads the app in: what the answers are in. */
  help: LanguageCode;
  /** Sentences from books this learner has read. Cloze's whole input. */
  clozeSentences: ClozeSentence[];
  /** Pages that carry a DESCRIBED illustration and a caption in `learning`. */
  picturePages: PicturePage[];
  /** How many different books contributed pictures. Four is the minimum. */
  pictureBooks: number;
  /**
   * Illustrated pages that were refused because the corpus does not describe
   * the picture. Reported, never filled in: see src/components/games/pictures.
   */
  picturePagesWithoutAlt: number;
  /** Sentence pairs for the listening game: `learning` heard, `help` chosen. */
  listenSources: ListenSource[];
  /** How many pages carried narration at all. */
  narratedPages: number;
  /** Books in `learner_books`, whether or not they were opened here. */
  booksRead: number;
  /** Of the books opened here, how many carried text in `learning` at all. */
  booksWithLearningText: number;
  /** Of the books the learner has READ, how many carried text in `learning`. */
  readBooksWithLearningText: number;
  /** One row per language that appeared in the material. */
  tallies: LanguageTally[];
  /**
   * True when the library could not be read at all. The games then say so
   * instead of reporting an empty corpus, which would be a different and
   * false statement.
   */
  libraryError: boolean;
}

function empty(learning: LanguageCode, help: LanguageCode, libraryError = false): GameMaterial {
  return {
    learning,
    help,
    clozeSentences: [],
    picturePages: [],
    pictureBooks: 0,
    picturePagesWithoutAlt: 0,
    listenSources: [],
    narratedPages: 0,
    booksRead: 0,
    booksWithLearningText: 0,
    readBooksWithLearningText: 0,
    tallies: [],
    libraryError,
  };
}

function languageOf(book: BookSummary | Book): LanguageCode {
  return isLanguageCode(book.language) ? book.language : "he";
}

/** `Learner.learning`/`uiLanguage` are `BookLanguage`; narrowed, never cast. */
function codeOf(value: string, fallback: LanguageCode): LanguageCode {
  return isLanguageCode(value) ? value : fallback;
}

/**
 * One page, in ONE language, or undefined when the corpus does not have it.
 *
 * Three cases and no fourth:
 *   - the book is written in that language: the page's own text, pointed when
 *     the language has optional marks, the page carries them and the learner's
 *     level has not faded them (nikud follows the learner, never the book —
 *     architecture rule 3). The narration on the page is of this text.
 *   - the page carries that language as a variety: `Page.translations[lang]`,
 *     with its own transliteration and its own narration, which belong to THAT
 *     text and to nothing else.
 *   - neither: undefined. Hebrew is never a variety key (the corpus is Hebrew
 *     books with translations hanging off them), so a learner learning Hebrew
 *     gets Hebrew books and nothing from an Arabic one — which is correct.
 */
export function textIn(
  page: Page,
  bookLanguage: LanguageCode,
  lang: LanguageCode,
  nikud: Learner["nikudLevel"],
): PageText | undefined {
  if (lang === bookLanguage) {
    const pointed = rulesFor(lang).fade && nikud !== "none" ? page.textNikud : undefined;
    const text = (pointed ?? page.text).trim();
    if (!text) return undefined;
    const own: PageText = { text };
    if (page.audio) own.audio = page.audio;
    if (page.wordTimings) own.wordTimings = page.wordTimings;
    return own;
  }
  // `TextVariety` is "en" | "ar" | "ar-spoken"; "he" is deliberately not one.
  const variety = page.translations?.[lang as TextVariety];
  const text = variety?.text.trim();
  if (!variety || !text) return undefined;
  return { ...variety, text };
}

/** Evenly spread picks, so the filler books are not six versions of "A". */
function spread<T>(items: readonly T[], count: number, offset: number): T[] {
  if (items.length === 0 || count <= 0) return [];
  const step = Math.max(1, Math.floor(items.length / count));
  const picked: T[] = [];
  for (let i = 0; i < count; i += 1) {
    picked.push(items[(offset + i * step) % items.length]);
  }
  return picked;
}

class Tally {
  private readonly rows = new Map<LanguageCode, LanguageTally>();

  row(lang: LanguageCode): LanguageTally {
    const existing = this.rows.get(lang);
    if (existing) return existing;
    const fresh: LanguageTally = { lang, pages: 0, illustrated: 0, described: 0, pictureItems: 0 };
    this.rows.set(lang, fresh);
    return fresh;
  }

  all(): LanguageTally[] {
    return [...this.rows.values()];
  }
}

/**
 * Everything the games in this section can be built from right now, in the
 * language the learner is LEARNING.
 *
 * `states` supplies the practice set: a cloze blank is preferred on a word the
 * learner already has a row for. The match has to be exact — `src/lib/vocab`'s
 * normalizer is Hebrew-only and heuristic by its own documentation, so a
 * near-match here would blank one word and schedule another.
 */
export async function loadMaterial(
  learner: Learner,
  states: readonly WordState[],
): Promise<GameMaterial> {
  const learning = codeOf(learner.learning, "he");
  const help = codeOf(learner.uiLanguage, "he");

  let summaries: BookSummary[];
  let readRows: Awaited<ReturnType<typeof listLearnerBooks>>;
  try {
    summaries = await listBooks();
    readRows = await listLearnerBooks(learner.id);
  } catch (error) {
    // A library that cannot be read is a fault at our end, and the cards say
    // exactly that. It is NOT reported as "no books", which would be false.
    console.error("[games] could not read the library", error);
    return empty(learning, help, true);
  }
  if (summaries.length === 0) return empty(learning, help);

  const byId = new Map(summaries.map((book): [string, BookSummary] => [book.id, book]));

  const readSummaries: BookSummary[] = [];
  for (const row of readRows) {
    const summary = byId.get(row.bookId);
    if (summary) readSummaries.push(summary);
  }

  const readIds = new Set(readSummaries.map((book) => book.id));

  // THE FILLERS ARE NOT SAMPLED BLINDLY, and this is the whole reason the
  // picture games had no material. They need a picture that has a
  // DESCRIPTION: 6,373 pages of this corpus are illustrated and only 2,430 are
  // described, concentrated in 140 published books out of 522. Six books taken
  // evenly across the library hit about two of them, so the games reported
  // "no material" about a corpus that has plenty. The stories index already
  // knows which books those are, so they go first and the rest of the library
  // fills in behind them. Cloze is unaffected either way: it only ever reads
  // books the learner has read, which are chosen above.
  const described = new Set(describedBookIds(learning));
  const unread = summaries.filter((book) => !readIds.has(book.id));
  // A stable offset per learner: two learners get different filler books, and
  // the same learner gets the same ones on a re-render (no hydration drift).
  const offset = learner.id.length + learner.id.charCodeAt(0);
  // Sampled SEPARATELY. Spreading one list of "described first, then the rest"
  // evenly across ~500 books threw that order away: the picks landed on about
  // one described book, and both picture games said "1 of 4 books".
  const fillers = [
    ...spread(unread.filter((book) => described.has(book.id)), MAX_BOOKS, offset),
    ...spread(unread.filter((book) => !described.has(book.id)), MAX_BOOKS, offset),
  ];

  // Read books come first (cloze needs them), but not all six slots: enough
  // are kept for the picture games' four described books, counting the read
  // books that are described already.
  const readDescribed = readSummaries.filter((book) => described.has(book.id)).length;
  const reserve = Math.max(0, Math.min(CHOICES - readDescribed, MAX_BOOKS - 1));
  const chosen: BookSummary[] = [...readSummaries.slice(0, MAX_BOOKS - reserve)];
  for (const filler of fillers) {
    if (chosen.length >= MAX_BOOKS) break;
    if (chosen.some((book) => book.id === filler.id)) continue;
    chosen.push(filler);
  }

  const practice: ReadonlySet<string> = new Set(states.map((state) => state.lemma));

  const clozeSentences: ClozeSentence[] = [];
  const picturePages: PicturePage[] = [];
  const listenSources: ListenSource[] = [];
  const pictureBooks = new Set<string>();
  const tally = new Tally();
  let withoutAlt = 0;
  let narrated = 0;
  let booksWithLearningText = 0;
  let readBooksWithLearningText = 0;

  for (const summary of chosen) {
    let book: Book | null;
    try {
      book = await getBook(summary.slug);
    } catch (error) {
      console.error(`[games] could not read the book ${summary.slug}`, error);
      return empty(learning, help, true);
    }
    if (!book) continue;
    const bookLanguage = languageOf(book);
    const wasRead = readIds.has(book.id);
    let taken = 0;
    let hasLearningText = false;

    for (const page of book.pages) {
      // The one language question, asked once per page. Everything below is
      // built from `target` or not built at all.
      const target = textIn(page, bookLanguage, learning, learner.nikudLevel);
      if (page.audio) narrated += 1;
      if (!target) continue;

      hasLearningText = true;
      const row = tally.row(learning);
      row.pages += 1;
      if (page.image) row.illustrated += 1;
      if (page.image && page.imageAlt) row.described += 1;

      // Cloze: only from a book the learner has read, one sentence at a time,
      // in the language being learned.
      if (wasRead) {
        for (const sentence of sentencesOf(target.text)) {
          if (sentence.length > MAX_SENTENCE_CHARS) continue;
          if (wordCount(sentence, learning) < MIN_CONTEXT_WORDS) continue;
          clozeSentences.push({
            text: sentence,
            lang: learning,
            practice,
            source: { bookSlug: book.slug, bookTitle: book.title, pageIndex: page.index },
          });
        }
      }

      // Pictures: any book, because the illustration carries the meaning — but
      // only a picture the corpus DESCRIBES can be one of four answers, and
      // only a caption in the language being learned can be the question.
      const caption = firstSentences(target.text, MAX_PICTURE_CHARS);
      const longEnough = wordCount(caption, learning) >= MIN_PICTURE_WORDS;
      if (page.image && longEnough) {
        if (page.imageAlt) {
          if (taken < MAX_PAGES_PER_BOOK) {
            row.pictureItems += 1;
            picturePages.push({
              id: `${book.id}:${page.index}`,
              bookId: book.id,
              bookSlug: book.slug,
              bookTitle: book.title,
              pageIndex: page.index,
              lang: learning,
              text: caption,
              image: page.image,
              // Used verbatim or not at all. A generic string here would be
              // read out as the description of an answer option.
              imageAlt: page.imageAlt,
            });
            pictureBooks.add(book.id);
            taken += 1;
          }
        } else {
          withoutAlt += 1;
        }
      }

      // Listening: the sentence HEARD is in the language being learned, and the
      // answers are in the language the learner reads the app in. That pair is
      // the game; `helpLanguage` — the parallel-text key — used to stand in for
      // both and was neither.
      if (help !== learning) {
        const answer = textIn(page, bookLanguage, help, learner.nikudLevel);
        const translation = answer?.text;
        if (answer && translation) {
          const sentence = firstSentences(target.text, MAX_SENTENCE_CHARS);
          const source: ListenSource = {
            id: `${book.id}:${page.index}:listen`,
            lang: learning,
            help,
            sentence,
            translation,
            source: { bookSlug: book.slug, bookTitle: book.title, pageIndex: page.index },
          };
          // The narration that belongs to the sentence being HEARD, which is
          // the one in the language being learned. `answer.audio` belongs to
          // the ANSWER text — playing it would read the answer out loud.
          if (target.audio) source.audio = target.audio;
          if (answer.translit) source.translationTranslit = answer.translit;
          listenSources.push(source);
        }
      }
    }

    if (hasLearningText) {
      booksWithLearningText += 1;
      if (wasRead) readBooksWithLearningText += 1;
    }
  }

  return {
    learning,
    help,
    clozeSentences,
    picturePages,
    pictureBooks: pictureBooks.size,
    picturePagesWithoutAlt: withoutAlt,
    listenSources,
    narratedPages: narrated,
    booksRead: readRows.length,
    booksWithLearningText,
    readBooksWithLearningText,
    tallies: tally.all(),
    libraryError: false,
  };
}

/** Four pictures need four books. Stated once, used by the status and the page. */
export const MIN_PICTURE_BOOKS = CHOICES;
