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
import { bookEvidence } from "@learn/lib/lessons/story";
import { stepAfter, type FlowStep } from "@learn/components/lesson/flow";
import LessonReadBar from "@learn/components/lesson/LessonReadBar";
import MarkStep from "@learn/components/lesson/MarkStep";
import { isWordGroupId } from "@learn/components/lesson/types";
import type { Lesson } from "@learn/components/lesson/types";
import { markLessonStep } from "../../lesson/actions";
import { loadFlow } from "../../lesson/flow";
import { loadLesson } from "../../lesson/load";
import type { ReactNode } from "react";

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

  const { page, lesson: lessonParam, step: stepParam } = await searchParams;
  const fromLesson =
    learner && typeof lessonParam === "string" && isWordGroupId(lessonParam)
      ? await lessonContext(lessonParam, book.slug, stepParam === "reading" ? "reading" : "story")
      : undefined;
  const startAt = typeof page === "string" ? Number.parseInt(page, 10) - 1 : 0;
  const initialPage = Number.isFinite(startAt) ? startAt : 0;

  // A learner of Arabic or English reads the story IN that language, with the
  // Hebrew original as its translation. The Hebrew reader below is for
  // learners of Hebrew only.
  if (learner && isStudyLanguage(learner.learning)) {
    const ui = isLanguageCode(learner.uiLanguage) ? learner.uiLanguage : "he";
    const listed = await listStudyBooks(learner.learning).catch(() => []);
    const targetTitle = listed.find((b) => b.slug === book.slug)?.targetTitle;
    return withLesson(
      fromLesson,
      book.id,
      <StudyReader
        book={book}
        targetTitle={targetTitle}
        pages={studyPages(book, learner.learning, ui)}
        learning={learner.learning}
        ui={ui}
        initialPage={initialPage}
        lessonForms={fromLesson?.forms}
      />,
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

  return withLesson(
    fromLesson,
    book.id,
    <Reader
      book={book}
      nikudLevel={learner?.nikudLevel ?? DEFAULT_NIKUD_LEVEL}
      helpLanguage={learner?.helpLanguage ?? DEFAULT_HELP_LANGUAGE}
      knownWords={known}
      initialPage={initialPage}
    />,
  );
}

/**
 * A book opened from a lesson (`?lesson=<slug>&step=story|reading`): the
 * lesson's words that this book uses, their surface forms here so the reader
 * can mark them, and the next step of the lesson path.
 */
interface FromLesson {
  lesson: Lesson;
  step: "story" | "reading";
  words: string[];
  forms: string[];
  next?: FlowStep;
}

async function lessonContext(
  slug: string,
  bookSlug: string,
  step: "story" | "reading",
): Promise<FromLesson | undefined> {
  const result = await loadLesson(slug);
  if (result.kind !== "ok" || !isWordGroupId(slug)) return undefined;
  const { lesson, record } = result;
  const shown = new Map<string, string>();
  for (const stage of lesson.stages) {
    for (const word of stage.words) shown.set(word.target, word.targetMarked ?? word.target);
  }
  const evidence = bookEvidence(lesson.targetLanguage, slug, [...shown.keys()]).find(
    (candidate) => candidate.slug === bookSlug,
  );
  const next = stepAfter(loadFlow(result.request.learnerId, lesson, record), step);
  return {
    lesson,
    step,
    words: (evidence?.words ?? []).map((word) => shown.get(word) ?? word),
    forms: evidence ? Object.values(evidence.forms).flat() : [],
    ...(next ? { next } : {}),
  };
}

function withLesson(from: FromLesson | undefined, bookId: string, reader: ReactNode): ReactNode {
  if (!from) return reader;
  const bar = {
    slug: from.lesson.slug,
    number: from.lesson.number,
    title: from.lesson.title,
    words: from.words,
    next: from.next,
    targetLanguage: from.lesson.targetLanguage,
    uiLanguage: from.lesson.uiLanguage,
  };
  return (
    <>
      <MarkStep mark={markLessonStep.bind(null, from.lesson.slug, from.step, bookId)} />
      <LessonReadBar {...bar} />
      {reader}
      <LessonReadBar {...bar} compact />
    </>
  );
}
