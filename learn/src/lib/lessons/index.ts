/**
 * THE LESSON CONTENT SOURCE: the adapter `src/app/lesson/content.ts` asks for.
 *
 * It sits between two modules that were built not to know about each other:
 *
 *   src/lib/groups    decides that "أنا" is a pronoun, that pronouns are
 *                     taught first, and which ~820 words of a language are
 *                     worth teaching at all.
 *   src/lib/meaning   decides what can honestly be put beside each of them —
 *                     a gloss in the learner's own language, a picture out of
 *                     the corpus, or nothing, in which case the word is not
 *                     offered.
 *   src/components/lesson   renders whatever it is handed.
 *
 * This file is the only place that depends on all three, which is why it lives
 * here and not inside any of them. It imports the shell's presentation types
 * and its label tables on purpose: an adapter's whole job is to speak both
 * vocabularies.
 *
 * ONE LESSON PER THEME. The 19 themes are hand-written and ordered by what
 * lets a learner build a sentence soonest (src/lib/groups/themes.ts), so a
 * lesson IS a theme: "שיעור 1 — אני ואתה", "שיעור 5 — משפחה". The shell's own
 * planner then splits a theme's words into stages of 7-8. A theme with no
 * teachable word produces no lesson rather than an empty one.
 *
 * WHAT IT REFUSES TO DO. It never invents a meaning, a transliteration or a
 * note, and it never ships a word that has neither a gloss nor a picture. A
 * wrong meaning is worse than a missing word: the learner memorizes it and
 * stops trusting the app when they find out.
 *
 * SERVER ONLY — src/lib/meaning reads its artifacts off disk.
 */
import { translitOf } from "@learn/lib/translit/of";
import "server-only";
import type { LanguageCode } from "@learn/lib/lang";
import { mediaUrl } from "@learn/lib/media/url";
import { isPublishedNow } from "@learn/lib/stories/live";
import { isTeachable, teachable, wordMeaning } from "@learn/lib/meaning";
import type { WordMeaning } from "@learn/lib/meaning";
import { THEMES } from "@learn/lib/groups/themes";
import type { ThemeId } from "@learn/lib/groups/types";
import { planStages, stageCountFor } from "@learn/components/lesson/groups";
import { labelsFor } from "@learn/components/lesson/labels";
import type {
  Lesson,
  LessonOutline,
  LessonProgressRecord,
  LessonWord,
  WordGroupId,
} from "@learn/components/lesson/types";
import { isWordGroupId } from "@learn/components/lesson/types";

import { storyFirst } from "./anchor";
import { stageRecord } from "./progress";
import { lessonStory, storyWords, type LessonStory } from "./story";
import { taleCover } from "./tales";
import type { LessonStorySummary } from "@learn/components/lesson/types";

export { lastStage, recordStage, stageRecord } from "./progress";
export type { LastStage } from "./progress";

/** What the shell tells us about the learner. Structurally `LessonRequest`. */
export interface LessonContentRequest {
  learnerId: string;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  nikudLevel: "full" | "partial" | "none";
}

/**
 * The language the meanings have to be written in: the one the learner reads
 * the app in. Kept as its own function because it is a judgement, not an
 * identity — `Learner.helpLanguage` is a different field with a different job
 * (which parallel text to show beside a story) and cannot express Hebrew.
 */
function helpLanguageFor(request: LessonContentRequest): LanguageCode {
  return request.uiLanguage;
}

/** One teachable word, as a row the shell can render. */
function toLessonWord(
  entry: WordMeaning,
  language: LanguageCode,
  help: LanguageCode,
): LessonWord | undefined {
  const meaning = entry.meanings[help];
  // A picture from a book that has since been unpublished is refused by
  // /media; shown, it is a broken image. Dropped when the word has a meaning
  // to stand on without it.
  const picture =
    entry.picture && (!meaning || isPublishedNow(entry.picture.bookId, true)) ? entry.picture : undefined;
  // The invariant the shell relies on: a row carries a meaning, a picture, or
  // both. Never neither.
  if (!meaning && !picture) return undefined;

  const src = picture ? mediaUrl(picture.image) : undefined;

  const word: LessonWord = {
    id: `${language}:${entry.word}`,
    lemma: entry.lemma,
    target: entry.word,
  };
  if (entry.marked) word.targetMarked = entry.marked;
  if (meaning) word.meaning = meaning.text;
  // Arabic: from the meaning table (src/lib/translit). English: how an
  // Israeli reader says the word (src/lib/translit/english-hebrew.json).
  const translit = entry.translit ?? translitOf(entry.word, language);
  if (translit) word.translit = translit;
  if (src) {
    word.picture = {
      src,
      ...(picture?.alt ? { alt: picture.alt } : {}),
      bookId: picture?.bookId ?? "",
    };
  }
  return word;
}

/** A theme id is also a `WordGroupId`; this is where that is checked once. */
function groupIdOf(theme: string): WordGroupId | undefined {
  return isWordGroupId(theme) ? theme : undefined;
}

interface Built {
  theme: ThemeId;
  /** 1-based teaching order: the theme's position, so it is the lesson number. */
  number: number;
  title: string;
  words: LessonWord[];
  /** The story the lesson opens with; its words lead the word list. */
  story?: LessonStory;
}

/** A story as the lesson screens show it: a title, a picture, its words. */
function storySummary(story: LessonStory | undefined): LessonStorySummary | undefined {
  if (!story) return undefined;
  if (story.kind === "tale") {
    const cover = taleCover(story.tale);
    return { kind: "tale", title: story.tale.title, ...(cover ? { image: cover } : {}), words: story.words };
  }
  const image = mediaUrl(story.book.image);
  return {
    kind: "book",
    title: story.book.title,
    bookSlug: story.book.slug,
    bookId: story.book.bookId,
    ...(image ? { image } : {}),
    words: story.book.words,
  };
}

/**
 * The lesson's words with the story's words first, each of them marked. The
 * order inside each half is the order the lesson already had (commonest
 * first), so the only thing the story changes is which words come first.
 */
function storyOrdered(words: LessonWord[], story: LessonStory | undefined): LessonWord[] {
  const inStory = new Set(storyWords(story));
  if (inStory.size === 0) return words;
  return storyFirst(words, inStory).map((word) =>
    inStory.has(word.target) ? { ...word, inStory: true as const } : word,
  );
}

/** Every theme that has something to teach, in teaching order. */
function buildAll(request: LessonContentRequest): Built[] {
  const language = request.targetLanguage;
  const help = helpLanguageFor(request);
  const labels = labelsFor(request.uiLanguage);
  const rows = teachable(language, help);

  const byTheme = new Map<string, LessonWord[]>();
  for (const entry of rows) {
    if (!isTeachable(entry, help)) continue;
    const group = groupIdOf(entry.theme);
    if (!group) continue;
    const word = toLessonWord(entry, language, help);
    if (!word) continue;
    const held = byTheme.get(entry.theme);
    if (held) held.push(word);
    else byTheme.set(entry.theme, [word]);
  }

  const out: Built[] = [];
  THEMES.forEach((theme, index) => {
    const words = byTheme.get(theme.id);
    if (!words || words.length === 0) return;
    const group = groupIdOf(theme.id);
    if (!group) return;
    const story = lessonStory(
      language,
      help,
      theme.id,
      words.map((word) => word.target),
    );
    out.push({
      theme: theme.id,
      number: index + 1,
      title: labels.group[group],
      words: storyOrdered(words, story),
      ...(story ? { story } : {}),
    });
  });
  // The lesson NUMBER is the theme's place in the course and does not move
  // when an earlier theme turns out to have no teachable words; what the
  // learner sees as "the first lesson" is simply the first one listed.
  return out;
}

function toLesson(built: Built, request: LessonContentRequest): Lesson {
  const group = groupIdOf(built.theme) as WordGroupId;
  return {
    slug: built.theme,
    number: built.number,
    title: built.title,
    targetLanguage: request.targetLanguage,
    uiLanguage: request.uiLanguage,
    nikudLevel: request.nikudLevel,
    stages: planStages([{ group, words: built.words }]),
    ...(built.story ? { story: storySummary(built.story) } : {}),
  };
}

export const LESSON_SOURCE = {
  listLessons(request: LessonContentRequest): Promise<LessonOutline[]> {
    return Promise.resolve(
      buildAll(request).map((built) => ({
        slug: built.theme,
        number: built.number,
        title: built.title,
        stageCount: stageCountFor(built.words.length),
        wordCount: built.words.length,
        // The listing carries the lemmas so the index can count what the
        // learner knows without loading all nineteen lessons' words.
        lemmas: built.words.map((word) => word.lemma),
        ...(built.story ? { storyTitle: storySummary(built.story)?.title } : {}),
      })),
    );
  },

  getLesson(slug: string, request: LessonContentRequest): Promise<Lesson | null> {
    const built = buildAll(request).find((candidate) => candidate.theme === slug);
    return Promise.resolve(built ? toLesson(built, request) : null);
  },

  progressFor(
    slug: string,
    request: LessonContentRequest,
  ): Promise<LessonProgressRecord | undefined> {
    return Promise.resolve(stageRecord(request.learnerId, slug));
  },
};

/** Does this language/help combination have anything to teach? */
export function hasLessons(language: LanguageCode, help: LanguageCode): boolean {
  return teachable(language, help).length > 0;
}

/** For diagnostics: what is known about one word of one language. */
export { wordMeaning };
