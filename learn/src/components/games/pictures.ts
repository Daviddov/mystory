/**
 * Building the picture items: read a sentence and pick the illustration it
 * belongs to, or look at an illustration and pick the sentence.
 *
 * WHY PICTURES AND NOT TRANSLATIONS. An illustration maps the sentence onto
 * the thing it describes with no detour through the learner's first language,
 * which is both the stronger exercise and the one the corpus can actually
 * supply today: nearly every page carries a picture, while `Page.translations`
 * is still empty and narration is rare.
 *
 * THE DISTRACTOR RULE THAT MATTERS, and it is enforced here rather than
 * recommended: **every wrong picture comes from a different book, and from a
 * different book from each other.** Inside one book the palette, the line and
 * the cast are identical, so four pictures from one book test visual memory of
 * which page was which — and the learner who reads the sentence carefully is
 * no better off than the one who does not. An item that cannot find three
 * other books to draw from is dropped, never filled in from the same book.
 *
 * WHAT THIS MODULE REFUSES TO JUDGE, AND THE ONE SIGNAL IT NOW USES. Whether
 * a picture is distinctive — busy versus a plain background, an illustration
 * versus a page of lettering — is not in the data. There is no size, no
 * palette, no complexity and no tag, the image files are not reachable from
 * the server that builds these items, and any "quality score" written here
 * would be invented. So this module used to filter answer options on "the
 * caption has at least three words", which lets a blank background be one of
 * four things to choose between, and leaves the learner picking between
 * pictures that do not differ.
 *
 * `Page.imageAlt` IS REQUIRED ON EVERY PICTURE THIS MODULE USES. It is not a
 * judgement this module invented: a page somebody troubled to describe is a
 * page whose illustration shows something describable, and the description is
 * written by a person about that page. It settles the accessibility problem in
 * the same move — the description is the option button's accessible name,
 * instead of "picture 3, no description", which is a label and not an answer.
 * 2,430 of the corpus's 6,373 illustrated pages carry one, so this is a real
 * filter and some pairings will not fill a board; a game that cannot be built
 * honestly says so rather than lowering the bar.
 *
 * A picture with no description may still illustrate a word in a LESSON, where
 * it sits beside the word and its meaning and nothing is being chosen.
 *
 * The other thing refused on sight is a picture that is literally the same
 * file as another option, which would put two right answers on the board.
 *
 * Pure: pages arrive as props. Nothing here fetches, and no image URL is
 * built — `PicturePage.image` is what the data layer already resolved through
 * `mediaUrl()`, served by the media route that gates on published status.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { CHOICES, PICTURE_MAX_ITEMS } from "./types";
import type {
  Choice,
  PictureOption,
  PicturePage,
  PicturePickItem,
  SentencePickItem,
} from "./types";
import { shuffled, seeded } from "./shuffle";
import { wordCount } from "./text";

/** One round of the matching game, in whichever direction it runs. */
export type PictureRound =
  | { kind: "picture"; item: PicturePickItem }
  | { kind: "sentence"; item: SentencePickItem };

/** A caption of one or two words is not a sentence to comprehend. */
export const MIN_PICTURE_WORDS = 3;

/**
 * Can this page be one of four pictures to choose between?
 *
 * Both halves are necessary and neither is sufficient: a caption long enough
 * to be a question, and a description written by a person, which is the only
 * evidence available that the illustration shows anything in particular.
 * Exported because this rule is the point of the module and has a test.
 */
export function answerable(page: PicturePage): boolean {
  return (
    page.image.length > 0 &&
    page.imageAlt.trim().length > 0 &&
    wordCount(page.text, page.lang) >= MIN_PICTURE_WORDS
  );
}

/** Of some pages, the ones that can carry an item, and the ones that cannot. */
export function describedPictures(pages: readonly PicturePage[]): {
  usable: PicturePage[];
  refused: number;
} {
  const usable = pages.filter(answerable);
  return { usable, refused: pages.length - usable.length };
}

export interface PictureOptions {
  /** Pictures on offer per item, the right one included. Default CHOICES. */
  options?: number;
  /** Default PICTURE_MAX_ITEMS. */
  maxItems?: number;
}

/** Pages grouped by the book they belong to, insertion order preserved. */
function byBook(pages: readonly PicturePage[]): Map<string, PicturePage[]> {
  const books = new Map<string, PicturePage[]>();
  for (const page of pages) {
    const existing = books.get(page.bookId);
    if (existing) existing.push(page);
    else books.set(page.bookId, [page]);
  }
  return books;
}

/**
 * One page from each of `count` books other than `exceptBook`, chosen with a
 * seeded pick so the server and the browser agree.
 *
 * Returns undefined when there are not enough other books. That is the whole
 * point of the function: the caller must drop the item rather than reach back
 * into the answer's own book.
 */
function foreignPages(
  books: ReadonlyMap<string, PicturePage[]>,
  exceptBook: string,
  count: number,
  seed: string,
  usedImages: ReadonlySet<string>,
): PicturePage[] | undefined {
  const others = [...books.keys()].filter((bookId) => bookId !== exceptBook);
  if (others.length < count) return undefined;

  const random = seeded(`${seed}:books`);
  const picked: PicturePage[] = [];
  const taken = new Set(usedImages);

  for (const bookId of shuffled(others, `${seed}:order`)) {
    if (picked.length >= count) break;
    const candidates = (books.get(bookId) ?? []).filter(
      (page) => page.image.length > 0 && !taken.has(page.image),
    );
    if (candidates.length === 0) continue;
    const page = candidates[Math.floor(random() * candidates.length)] ?? candidates[0];
    picked.push(page);
    taken.add(page.image);
  }

  return picked.length === count ? picked : undefined;
}

/** Read the sentence, pick the picture. */
export function buildPicturePickItems(
  pages: readonly PicturePage[],
  { options = CHOICES, maxItems = PICTURE_MAX_ITEMS }: PictureOptions = {},
): PicturePickItem[] {
  const pool = pages.filter(answerable);
  const books = byBook(pool);
  const items: PicturePickItem[] = [];

  for (const page of pool) {
    if (items.length >= maxItems) break;

    const wrong = foreignPages(books, page.bookId, options - 1, page.id, new Set([page.image]));
    if (!wrong) continue;

    const all: PictureOption[] = [
      toOption(page, true),
      ...wrong.map((other) => toOption(other, false)),
    ];

    items.push({
      id: page.id,
      lang: page.lang,
      text: page.text,
      options: shuffled(all, page.id),
      source: { bookSlug: page.bookSlug, bookTitle: page.bookTitle, pageIndex: page.pageIndex },
    });
  }

  return items;
}

function toOption(page: PicturePage, correct: boolean): PictureOption {
  // `imageAlt` is required on a PicturePage and `answerable` has already
  // refused an empty one, so an option always carries the corpus's own
  // description — never one this module made up, and never none at all.
  return {
    id: page.id,
    image: page.image,
    imageAlt: page.imageAlt,
    lang: page.lang,
    correct,
  };
}

/**
 * Look at the picture, pick the sentence.
 *
 * The wrong sentences come from other books for the same reason the wrong
 * pictures do: inside one book the same characters recur sentence after
 * sentence, so a sentence from the same story is often not actually wrong
 * about the picture.
 */
export function buildSentencePickItems(
  pages: readonly PicturePage[],
  { options = CHOICES, maxItems = PICTURE_MAX_ITEMS }: PictureOptions = {},
): SentencePickItem[] {
  const pool = pages.filter(answerable);
  const books = byBook(pool);
  const items: SentencePickItem[] = [];

  for (const page of pool) {
    if (items.length >= maxItems) break;

    const id = `${page.id}:text`;
    const wrong = foreignPages(books, page.bookId, options - 1, id, new Set([page.image]));
    if (!wrong) continue;

    // A sentence identical to the answer, or in another language than the
    // answer, would make the item either unanswerable or trivially answerable.
    const texts = new Set<string>([page.text]);
    const choices: Choice[] = [{ text: page.text, correct: true }];
    for (const other of wrong) {
      if (other.lang !== page.lang || texts.has(other.text)) continue;
      texts.add(other.text);
      choices.push({ text: other.text, correct: false });
    }
    if (choices.length < options) continue;

    const picture: SentencePickItem["picture"] = {
      id: page.id,
      image: page.image,
      imageAlt: page.imageAlt,
      lang: page.lang,
    };

    items.push({
      id,
      picture,
      lang: page.lang,
      choices: shuffled(choices, id),
      source: { bookSlug: page.bookSlug, bookTitle: page.bookTitle, pageIndex: page.pageIndex },
    });
  }

  return items;
}

/**
 * Both directions, alternating, so one round asks the learner to go from words
 * to picture and from picture to words rather than settling into one habit.
 *
 * The two lists are built from the same pages, so they are walked from
 * opposite ends: without that, item 2 would show the picture whose sentence
 * item 1 had just printed, and the learner would answer from memory of the
 * previous screen instead of from the words.
 */
export function buildPictureRounds(
  pages: readonly PicturePage[],
  opts: PictureOptions = {},
): PictureRound[] {
  const maxItems = opts.maxItems ?? PICTURE_MAX_ITEMS;
  const forward = buildPicturePickItems(pages, { ...opts, maxItems });
  const backward = buildSentencePickItems(pages, { ...opts, maxItems });

  const rounds: PictureRound[] = [];
  const used = new Set<string>();

  for (let i = 0; i < maxItems && rounds.length < maxItems; i += 1) {
    const a = forward[i];
    if (a && !used.has(a.id)) {
      used.add(a.id);
      rounds.push({ kind: "picture", item: a });
    }
    const b = backward[backward.length - 1 - i];
    if (b && rounds.length < maxItems && !used.has(b.picture.id)) {
      used.add(b.picture.id);
      rounds.push({ kind: "sentence", item: b });
    }
  }

  return rounds.slice(0, maxItems);
}

/** Languages present in the material, for the module report and for labels. */
export function languagesOf(pages: readonly PicturePage[]): LanguageCode[] {
  return [...new Set(pages.map((page) => page.lang))];
}
