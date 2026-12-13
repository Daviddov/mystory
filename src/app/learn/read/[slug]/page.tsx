import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Reader } from "@learn/components/reader/Reader";
import type { HelpLanguage } from "@learn/components/reader/labels";
import { getBook, getCurrentLearner, getWordStates } from "@learn/lib/data";
import { knownLemmas } from "@learn/lib/knowledge";
import type { NikudLevel } from "@learn/lib/types";
import { knownBookWords } from "./knownWords";
import { StudyReader } from "@learn/components/reader/StudyReader";
import { isLanguageCode } from "@learn/lib/lang";
import { isStudyLanguage, studyPages } from "./study";
import { listStudyBooks } from "@learn/lib/data/study-books";

/**
 * The reading view: one book, one learner.
 *
 * CACHING. This page reads the learner's session cookie, so it renders per
 * request by its nature — which is exactly right for a learner page and is NOT
 * `force-dynamic`. Nothing here opts a public, learner-independent page out of
 * caching; if a public book page is ever added it gets `revalidate`. (mystory
 * was paused by Vercel for uncached dynamic rendering of public pages under
 * crawler traffic; this page is never served to a crawler as a public page.)
 *
 * THE LEVEL FOLLOWS THE LEARNER. The nikud level and the help language come
 * from the learner's profile, never from the book: a book has no opinion about
 * how much nikud this reader still needs.
 */

/**
 * WHO THE LEARNER IS. `getCurrentLearner()` in src/lib/data/session.ts. The
 * reading view and the learn screens had each grown their own copy of the
 * cookie logic; one helper now serves both, so they cannot disagree about who
 * is reading.
 */

/** What a visitor with no learner profile yet sees. */
const DEFAULT_NIKUD_LEVEL: NikudLevel = "full";
const DEFAULT_HELP_LANGUAGE: HelpLanguage = "en";

interface ReadPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The book's own title in the browser tab. `getBook` is cached per request. */
export async function generateMetadata({ params }: Pick<ReadPageProps, "params">): Promise<Metadata> {
  const { slug } = await params;
  const book = await getBook(slug);
  return book ? { title: book.title } : {};
}

export default async function ReadPage({ params, searchParams }: ReadPageProps) {
  const { slug } = await params;
  const book = await getBook(slug);
  if (!book) notFound();

  const learner = await getCurrentLearner();

  const { page } = await searchParams;
  const startAt = typeof page === "string" ? Number.parseInt(page, 10) - 1 : 0;
  const initialPage = Number.isFinite(startAt) ? startAt : 0;

  // A learner of Arabic or English reads the story IN that language, with the
  // Hebrew original as its translation. The Hebrew reader below is for
  // learners of Hebrew only.
  if (learner && isStudyLanguage(learner.learning)) {
    const ui = isLanguageCode(learner.uiLanguage) ? learner.uiLanguage : "he";
    const listed = await listStudyBooks(learner.learning).catch(() => []);
    const targetTitle = listed.find((b) => b.slug === book.slug)?.targetTitle;
    return (
      <StudyReader
        book={book}
        targetTitle={targetTitle}
        pages={studyPages(book, learner.learning, ui)}
        learning={learner.learning}
        ui={ui}
        initialPage={initialPage}
      />
    );
  }

  // The learner's vocabulary is resolved here, on the server, and handed to
  // the reading view as a prop: the client never queries it and never runs the
  // lemma heuristic (src/lib/vocab is server-only — see ./knownWords.ts).
  let known: string[] = [];
  if (learner) {
    const states = await getWordStates(learner.id);
    known = knownBookWords(book, knownLemmas(states));
  }

  return (
    <Reader
      book={book}
      nikudLevel={learner?.nikudLevel ?? DEFAULT_NIKUD_LEVEL}
      helpLanguage={learner?.helpLanguage ?? DEFAULT_HELP_LANGUAGE}
      knownWords={known}
      initialPage={initialPage}
    />
  );
}
