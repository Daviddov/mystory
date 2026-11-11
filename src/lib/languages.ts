/**
 * The one place that knows which languages a book can be written and narrated in.
 *
 * To add a language: add one entry to LANGUAGES below, then run
 *   npx tsx scripts/add-translation.ts <file.<code>.json> --prepare <dir>
 * (see .claude/skills/ai-picture-book, "A second language"). Nothing else in the
 * code needs to change: the switcher label, text direction, names in credits,
 * reader strings and AI Studio narration style all read this table.
 *
 * Client-safe: no imports.
 */
export interface LanguageInfo {
  /** Name in Hebrew / English, for credits and the "show the story in ..." button. */
  nameHe: string;
  nameEn: string;
  /** Name in the language itself. */
  native: string;
  dir: "rtl" | "ltr";
  /** Short label of the reader's language switch. */
  switchLabel: string;
  /** Letters of the text-size sample. */
  sample: string;
  /** Name StoryWeaver uses for the language, when books can be imported in it. */
  storyWeaver?: string;
  /** Free-text style for Gemini TTS in AI Studio (narration of a translation in this language). */
  narrationStyle: string;
}

export const LANGUAGES = {
  he: {
    nameHe: "עברית",
    nameEn: "Hebrew",
    native: "עברית",
    dir: "rtl",
    switchLabel: "עב",
    sample: "אבג",
    storyWeaver: "Hebrew",
    narrationStyle: "Read warmly and slowly, like a bedtime story for a young child.",
  },
  en: {
    nameHe: "אנגלית",
    nameEn: "English",
    native: "English",
    dir: "ltr",
    switchLabel: "EN",
    sample: "Abc",
    storyWeaver: "English",
    narrationStyle: "Read warmly and slowly, like a bedtime story for a young child.",
  },
  ar: {
    nameHe: "ערבית",
    nameEn: "Arabic",
    native: "العربية",
    dir: "rtl",
    switchLabel: "عر",
    sample: "أبج",
    storyWeaver: "Arabic",
    // The texts of some books are in spoken Palestinian Arabic, not Modern Standard.
    narrationStyle:
      "Read in warm, natural spoken Palestinian Arabic (Levantine, Palestinian accent), not formal Modern Standard Arabic. Slow and gentle, like a bedtime story for a young child.",
  },
} as const satisfies Record<string, LanguageInfo>;

export type LanguageCode = keyof typeof LANGUAGES;

export const LANGUAGE_CODES = Object.keys(LANGUAGES) as [LanguageCode, ...LanguageCode[]];
