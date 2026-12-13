import "server-only";

/**
 * MATERIAL FOR A LEARNER WHO HAS ONLY JUST STARTED.
 *
 * The cloze game was built from books the learner has READ and the word board
 * from words the learner has LEARNED, and a learner on day one has neither. The
 * gates were worse than slow: the reader records no reading at all (only
 * pre-teach calls `markBookStarted`, and the study reader for Arabic and
 * English learners records nothing by design), so "read one book and the game
 * opens" was a promise no learner could keep.
 *
 * The honest source for both is the lesson the learner is on:
 *
 *  - CLOZE: the story pages that lesson's own words appear on, in the language
 *    being learned, from `src/lib/stories` — the same pages the lesson screen
 *    offers under "books". The blank prefers the lesson's words, so the round
 *    practises what the lesson teaches. No query: the stories index is on disk.
 *  - WORDS: the lesson's words, with the meanings `src/lib/meaning` stands
 *    behind — the same words the lesson shows with the same meanings, so the
 *    board teaches nothing the lesson would not.
 *
 * WHICH LESSON. The latest one, in teaching order, in which the learner already
 * has a word; with none, the first lesson. Both answers come from the content
 * source's own listing, so "the lesson you are on" here is the lesson /lesson
 * would show.
 *
 * Nothing here writes. Scoring a round still only touches words the learner
 * already has a row for (see ./cloze/actions and ./words/actions), so meeting a
 * lesson word in a game does not invent vocabulary rows.
 */
import { lessonSource, lessonRequestFor } from "@/app/learn/lesson/content";
import type { LessonOutline } from "@learn/components/lesson/types";
import { MIN_CONTEXT_WORDS, MAX_SENTENCE_CHARS } from "@learn/components/games/cloze";
import { sentencesOf, stripMarks, wordCount } from "@learn/components/games/text";
import type { ClozeSentence } from "@learn/components/games/types";
import { isWordGroupId } from "@learn/components/lesson/types";
import type { LanguageCode } from "@learn/lib/lang";
import { lessonPages } from "@learn/lib/stories";
import type { StoryPage } from "@learn/lib/stories/types";
import type { Learner, WordState } from "@learn/lib/types";

/** Story pages read for one starter round. Ranked best first by the index. */
export const STARTER_PAGES = 30;

/** Sentences taken from one page, so one long page does not fill the round. */
export const STARTER_SENTENCES_PER_PAGE = 2;

/** Lessons tried, from the learner's own onward, before giving up. */
const LESSONS_TRIED = 3;

export interface StarterLesson {
  slug: string;
  number: number;
  title: string;
  /** The lesson's words as running text spells them, in teaching order. */
  words: string[];
}

/**
 * The lesson to draw from, then the few after it: a lesson whose words appear
 * on no servable page should not leave the cloze empty when the next one
 * would fill it.
 */
export function starterOrder(
  outlines: readonly LessonOutline[],
  known: ReadonlySet<string>,
): LessonOutline[] {
  const ordered = [...outlines].sort((a, b) => a.number - b.number);
  if (ordered.length === 0) return [];
  let at = 0;
  ordered.forEach((outline, index) => {
    if (outline.lemmas.some((lemma) => known.has(lemma))) at = index;
  });
  return ordered.slice(at, at + LESSONS_TRIED);
}

/** The learner's lesson and the next few, with their words. Empty without lessons. */
export async function starterLessons(
  learner: Learner,
  states: readonly WordState[],
): Promise<StarterLesson[]> {
  const source = lessonSource();
  if (!source) return [];
  const request = lessonRequestFor(learner);
  try {
    const outlines = await source.listLessons(request);
    const known = new Set(states.map((state) => state.lemma));
    const out: StarterLesson[] = [];
    for (const outline of starterOrder(outlines, known)) {
      const lesson = await source.getLesson(outline.slug, request);
      if (!lesson) continue;
      const words = lesson.stages.flatMap((stage) => stage.words.map((word) => word.target));
      out.push({
        slug: lesson.slug,
        number: lesson.number,
        title: lesson.title,
        words: [...new Set(words)],
      });
    }
    return out;
  } catch (error) {
    // A side source for a side feature: the games fall back to waiting.
    console.error("[games] could not read the lessons", error);
    return [];
  }
}

/**
 * Cloze sentences from story pages, in `lang`. Pure.
 *
 * `practice` is what the blank should prefer: the learner's own lemmas and the
 * lesson's words, compared the way the cloze builder compares them (marks
 * stripped, exact spelling).
 */
export function starterClozeSentences(
  pages: readonly Pick<StoryPage, "bookSlug" | "bookTitle" | "pageIndex" | "text">[],
  lang: LanguageCode,
  practice: ReadonlySet<string>,
): ClozeSentence[] {
  const out: ClozeSentence[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    let taken = 0;
    for (const sentence of sentencesOf(page.text)) {
      if (taken >= STARTER_SENTENCES_PER_PAGE) break;
      if (sentence.length > MAX_SENTENCE_CHARS) continue;
      if (wordCount(sentence, lang) < MIN_CONTEXT_WORDS) continue;
      // The same sentence recurs across books of a series; once is enough.
      if (seen.has(sentence)) continue;
      seen.add(sentence);
      out.push({
        text: sentence,
        lang,
        practice,
        source: { bookSlug: page.bookSlug, bookTitle: page.bookTitle, pageIndex: page.pageIndex },
      });
      taken += 1;
    }
  }
  return out;
}

export interface StarterCloze {
  lesson: StarterLesson;
  sentences: ClozeSentence[];
}

/**
 * Sentences from the first of `lessons` whose words appear on published pages
 * in `lang`, or undefined when none of them does.
 */
export function starterCloze(
  lessons: readonly StarterLesson[],
  lang: LanguageCode,
  states: readonly WordState[],
): StarterCloze | undefined {
  for (const lesson of lessons) {
    if (!isWordGroupId(lesson.slug)) continue;
    let pages: StoryPage[];
    try {
      pages = lessonPages(lang, lesson.slug, { limit: STARTER_PAGES, publishedOnly: true });
    } catch (error) {
      console.error("[games] could not read the story-page index", error);
      return undefined;
    }
    const practice = new Set([
      ...states.map((state) => state.lemma),
      ...lesson.words.map((word) => stripMarks(word, lang)),
    ]);
    const sentences = starterClozeSentences(pages, lang, practice);
    if (sentences.length > 0) return { lesson, sentences };
  }
  return undefined;
}
