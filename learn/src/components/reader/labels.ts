/**
 * The reading view's own chrome, in the learner's help language.
 *
 * The story is Hebrew; everything around it (page navigation, the tap hint,
 * the translation panel) is in the language the learner gets help in, which is
 * `Learner.helpLanguage`. Kept here, small and flat, rather than pulling in an
 * i18n library for a dozen strings.
 */
import type { Learner } from "@learn/lib/types";

export type HelpLanguage = Learner["helpLanguage"];

export const HELP_DIR: Record<HelpLanguage, "ltr" | "rtl"> = { en: "ltr", ar: "rtl" };

export interface ReaderLabels {
  pageOf: (page: number, total: number) => string;
  pageNav: string;
  previousPage: string;
  nextPage: string;
  tapHint: string;
  loading: string;
  playFailed: string;
  translation: string;
  noTranslation: string;
  close: string;
  emptyBook: string;
}

export const READER_LABELS: Record<HelpLanguage, ReaderLabels> = {
  en: {
    pageOf: (page, total) => `Page ${page} of ${total}`,
    pageNav: "Pages",
    previousPage: "Previous page",
    nextPage: "Next page",
    tapHint: "Tap a word to hear it. Tap it again for the translation.",
    loading: "Loading the word…",
    playFailed: "That word could not be played.",
    translation: "Translation",
    noTranslation: "This page has no translation yet.",
    close: "Close",
    emptyBook: "This book has no pages yet.",
  },
  ar: {
    pageOf: (page, total) => `الصفحة ${page} من ${total}`,
    pageNav: "الصفحات",
    previousPage: "الصفحة السابقة",
    nextPage: "الصفحة التالية",
    tapHint: "اضغط على كلمة لسماعها، واضغط عليها مرّة ثانية لرؤية الترجمة.",
    loading: "جارٍ تحميل الكلمة…",
    playFailed: "لم نتمكّن من تشغيل هذه الكلمة.",
    translation: "الترجمة",
    noTranslation: "لا توجد ترجمة لهذه الصفحة بعد.",
    close: "إغلاق",
    emptyBook: "لا تحتوي هذه القصة على صفحات بعد.",
  },
};
