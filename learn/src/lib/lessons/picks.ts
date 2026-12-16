/**
 * Hand-picked opening stories: where a person knows a better first story for a
 * lesson than the score in ./anchor would find. Pure data.
 *
 * `book` names a library book by slug; it is used only while that book is
 * still published and still uses at least one of the lesson's words, so a pick
 * can go stale without breaking a lesson. `tale` says "open with the written
 * lesson story (./tales) even though a library book could carry it".
 *
 * Every pick has a reason. Without one it is a preference nobody can review.
 */
import type { ThemeId } from "@learn/lib/groups/types";
import type { LanguageCode } from "@learn/lib/lang";

export interface StoryPick {
  book?: string;
  tale?: true;
  why: string;
}

export const STORY_PICKS: Partial<Record<LanguageCode, Partial<Record<ThemeId, StoryPick>>>> = {
  ar: {
    pronouns: {
      tale: true,
      why: "Lesson 1 needs a very short, simple first story: the written one uses all five words in seven two-line pages, where \"מילה ועוד מילה\" is long and uses three.",
    },
    // Greetings get the other greetings book rather than "מילה ועוד מילה".
    social: {
      book: "hmph-hmvplah-shl-mshh-aryh",
      why: "A greetings story through and through (מרחבא, שוכראן, صباح الخير), short pages; lesson 1 already opens with מילה ועוד מילה.",
    },
    feelings: {
      tale: true,
      why: "No library book uses more than two of the five feeling words; the written story uses all five.",
    },
    // The score alone gives "מכלוף וזכוכית המגדלת" (63 words a page) to verbs,
    // body AND home. Two of the three get a different, simpler book.
    home: {
      book: "storyweaver-876-mouse-in-the-house",
      why: "Five home words (house, door, bed, table) in 17 words a page — far simpler than the 63-word pages of the top score.",
    },
    body: {
      book: "makhluf-venisim-chananya-shekafa",
      why: "Six body words, shorter pages, and not the same book as the verbs lesson.",
    },
  },
  en: {
    pronouns: {
      tale: true,
      why: "Lesson 1 needs a very short, simple first story: the written one uses all eleven words in six short pages.",
    },
    social: {
      tale: true,
      why: "The best library match uses three of seven words over nineteen pages; the written story uses all seven.",
    },
    clothes: {
      tale: true,
      why: "The only library match is one long book with 52 words a page; the written story names fourteen clothes.",
    },
  },
};

export function pickFor(language: LanguageCode, theme: ThemeId): StoryPick | undefined {
  return STORY_PICKS[language]?.[theme];
}
