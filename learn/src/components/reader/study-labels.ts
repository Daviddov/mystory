/**
 * StudyReader's chrome, in the learner's INTERFACE language: a Hebrew speaker
 * learning Arabic reads the buttons in Hebrew. (The old reader labelled them
 * in the help language, so a Hebrew speaker learning Arabic got Arabic
 * buttons around an Arabic story, and could read neither.)
 */
import type { LanguageCode } from "@learn/lib/lang";

export interface StudyLabels {
  pageOf: (page: number, total: number) => string;
  pageNav: string;
  previousPage: string;
  nextPage: string;
  listenPage: string;
  listenLine: string;
  stopListening: string;
  showTranslit: string;
  hideTranslit: string;
  showOriginal: string;
  approximate: string;
  hideOriginal: string;
  originalTitle: string;
  hint: string;
  noTranslation: (language: string) => string;
  wordCard: string;
  listenWord: string;
  noMeaning: string;
  close: string;
  playFailed: string;
  noVoice: (language: string) => string;
  languageName: Record<"ar" | "en", string>;
}

export const STUDY_LABELS: Record<LanguageCode, StudyLabels> = {
  he: {
    pageOf: (p, t) => `עמוד ${p} מתוך ${t}`,
    pageNav: "דפים",
    previousPage: "→ הקודם",
    nextPage: "הבא ←",
    listenPage: "🔊 להשמיע את העמוד",
    listenLine: "להשמיע את המשפט",
    stopListening: "■ לעצור",
    showTranslit: "להציג תעתיק",
    hideTranslit: "להסתיר תעתיק",
    showOriginal: "להציג עברית בין השורות",
    approximate: "תעתיק משוער, בלי תנועות",
    hideOriginal: "להסתיר את העברית",
    originalTitle: "בעברית",
    hint: "לוחצים על מילה כדי לשמוע אותה ולראות מה היא אומרת.",
    noTranslation: (l) => `לעמוד הזה עוד אין תרגום ל${l}. הנה הוא בעברית.`,
    wordCard: "המילה",
    listenWord: "🔊 שוב",
    noMeaning: "המילה הזאת עוד לא במילון. התרגום של המשפט כתוב מתחתיו בעברית.",
    close: "סגירה",
    playFailed: "לא הצלחנו להשמיע.",
    noVoice: (l) => `למילה הזאת עוד אין הקלטה, ובמכשיר הזה אין קול ב${l}. בטלפון זה בדרך כלל עובד; במחשב אפשר להוסיף קול ב${l} בהגדרות הדיבור של המערכת.`,
    languageName: { ar: "ערבית", en: "אנגלית" },
  },
  ar: {
    pageOf: (p, t) => `الصفحة ${p} من ${t}`,
    pageNav: "الصفحات",
    previousPage: "→ السابقة",
    nextPage: "التالية ←",
    listenPage: "🔊 استمع إلى الصفحة",
    listenLine: "استمع إلى الجملة",
    stopListening: "■ إيقاف",
    showTranslit: "إظهار النقحرة",
    hideTranslit: "إخفاء النقحرة",
    showOriginal: "إظهار الأصل العبري",
    approximate: "نقحرة تقريبية بلا حركات",
    hideOriginal: "إخفاء العبرية",
    originalTitle: "بالعبرية",
    hint: "اضغط على كلمة لتسمعها وترى معناها.",
    noTranslation: (l) => `لا توجد ترجمة ${l} لهذه الصفحة بعد. هذه هي بالعبرية.`,
    wordCard: "الكلمة",
    listenWord: "🔊 مرة أخرى",
    noMeaning: "هذه الكلمة ليست في القاموس بعد. ترجمة الجملة مكتوبة تحتها.",
    close: "إغلاق",
    playFailed: "تعذّر التشغيل.",
    noVoice: (l) => `لا يوجد تسجيل لهذه الكلمة بعد، ولا يوجد صوت باللغة ال${l} على هذا الجهاز. يمكن إضافته من إعدادات الكلام في النظام.`,
    languageName: { ar: "عربية", en: "إنجليزية" },
  },
  en: {
    pageOf: (p, t) => `Page ${p} of ${t}`,
    pageNav: "Pages",
    previousPage: "← Previous",
    nextPage: "Next →",
    listenPage: "🔊 Listen to the page",
    listenLine: "Listen to the sentence",
    stopListening: "■ Stop",
    showTranslit: "Show transliteration",
    hideTranslit: "Hide transliteration",
    showOriginal: "Show the Hebrew",
    approximate: "approximate, without vowels",
    hideOriginal: "Hide the Hebrew",
    originalTitle: "In Hebrew",
    hint: "Tap a word to hear it and see what it means.",
    noTranslation: (l) => `This page has no ${l} translation yet. Here it is in Hebrew.`,
    wordCard: "Word",
    listenWord: "🔊 Again",
    noMeaning: "This word is not in the dictionary yet. The sentence is translated under it.",
    close: "Close",
    playFailed: "Could not play that.",
    noVoice: (l) => `No recording of this word yet, and this device has no ${l} voice. Phones usually do; on a computer, add one in the system speech settings.`,
    languageName: { ar: "Arabic", en: "English" },
  },
};
