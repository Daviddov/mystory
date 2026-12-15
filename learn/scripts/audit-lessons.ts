/**
 * Prints, for every lesson of every target language (Hebrew interface), the
 * story it opens with, which of its words that story uses, and how many books
 * its reading step offers. The audit behind learn/docs/LESSON-FLOW.md.
 *
 *   npx tsx --conditions=react-server learn/scripts/audit-lessons.ts
 *
 * Reads only the built artifacts (groups, meanings, story pages); no database.
 */
import { LESSON_SOURCE } from "@learn/lib/lessons";
import { lessonStory, readingBooks } from "@learn/lib/lessons/story";
import type { ThemeId } from "@learn/lib/groups/types";

async function main(): Promise<void> {
  for (const language of ["ar", "en"] as const) {
    const request = { learnerId: "audit", targetLanguage: language, uiLanguage: "he" as const, nikudLevel: "full" as const };
    console.log(`\n## ${language}`);
    for (const outline of await LESSON_SOURCE.listLessons(request)) {
      const lesson = await LESSON_SOURCE.getLesson(outline.slug, request);
      if (!lesson) continue;
      const targets = lesson.stages.flatMap((stage) => stage.words.map((word) => word.target));
      const theme = outline.slug as ThemeId;
      const story = lessonStory(language, "he", theme, targets);
      const reading = readingBooks(language, theme, targets, story?.kind === "book" ? story.book.bookId : undefined, 6);
      const label = !story
        ? "NO STORY"
        : story.kind === "tale"
          ? `tale "${story.tale.title}"`
          : `book "${story.book.title}" [${story.book.slug}]${story.picked ? " (picked)" : ""}`;
      const used = story ? (story.kind === "book" ? story.book.words : story.words) : [];
      console.log(
        `${outline.number}. ${outline.title} — ${targets.length} words, ${lesson.stages.length} stages | ${label} | story words ${used.length}: ${used.join(" ")} | reading ${reading.length}`,
      );
    }
  }
}

void main();
