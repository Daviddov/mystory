/**
 * The words of the lesson path (./flow), in the three interface languages.
 * Kept apart from ./labels so the path can be read in one place.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { FlowStepId } from "./flow";

export interface FlowLabels {
  pathTitle: string;
  step: Readonly<Record<FlowStepId, string>>;
  stepLede: Readonly<Record<FlowStepId, string>>;
  stepAction: Readonly<Record<FlowStepId, string>>;
  done: string;
  now: string;
  again: string;
  stepOf: (n: number, total: number) => string;
  storyUses: (n: number) => string;
  storyWords: string;
  fromStory: string;
  extras: string;
  allDone: string;
  // The story and reading screens
  readingTitle: string;
  readingLede: string;
  readStory: string;
  bookWords: (n: number) => string;
  pages: (n: number) => string;
  taleBy: string;
  taleEnd: string;
  /** The button that reads a story page aloud, and the same button while it plays. */
  taleListen: string;
  taleStop: string;
  lookFor: string;
  backToLesson: string;
  continueTo: (step: string) => string;
  toGames: string;
  wordsInStory: string;
}

const HE: FlowLabels = {
  pathTitle: "מסלול השיעור",
  step: {
    story: "סיפור",
    words: "חזרה על המילים",
    games: "משחקים",
    reading: "סיפורים לקריאה",
    quiz: "חידון",
  },
  stepLede: {
    story: "קוראים סיפור עם ציורים, ופוגשים בו את המילים של השיעור.",
    words: "כל מילה מהסיפור, עם ציור, שמע ומשמעות.",
    games: "משחקים עם המילים עד שמזהים אותן מהר.",
    reading: "עוד סיפורים מהספרייה שמשתמשים באותן מילים.",
    quiz: "בודקים מה זוכרים, בלי עזרה.",
  },
  stepAction: {
    story: "לקרוא את הסיפור",
    words: "לעבור על המילים",
    games: "לשחק",
    reading: "לבחור סיפור",
    quiz: "לחידון",
  },
  done: "בוצע",
  now: "עכשיו",
  again: "שוב",
  stepOf: (n, total) => `שלב ${n} מתוך ${total}`,
  storyUses: (n) => (n === 1 ? "מילה אחת מהשיעור בסיפור" : `${n} מילים מהשיעור בסיפור`),
  storyWords: "המילים שבסיפור",
  fromStory: "מהסיפור",
  extras: "עוד בשיעור",
  allDone: "סיימתם את כל המסלול! אפשר לעבור לשיעור הבא.",
  readingTitle: "סיפורים לקריאה",
  readingLede: "ספרים מהספרייה שמופיעות בהם מילים מהשיעור. המילים שלמדתם מסומנות בטקסט.",
  readStory: "לקרוא",
  bookWords: (n) => (n === 1 ? "מילה אחת מהשיעור" : `${n} מילים מהשיעור`),
  pages: (n) => `${n} עמודים`,
  taleBy: "סיפור שנכתב לשיעור הזה",
  taleEnd: "סוף הסיפור",
  taleListen: "להקשיב לעמוד",
  taleStop: "לעצור",
  lookFor: "חפשו בסיפור את המילים",
  backToLesson: "חזרה לשיעור",
  continueTo: (step) => `הלאה: ${step}`,
  toGames: "למשחקי המילים",
  wordsInStory: "מילים מהסיפור",
};

const EN: FlowLabels = {
  pathTitle: "The lesson path",
  step: {
    story: "Story",
    words: "Word review",
    games: "Games",
    reading: "Stories to read",
    quiz: "Quiz",
  },
  stepLede: {
    story: "Read an illustrated story and meet the lesson's words in it.",
    words: "Every word from the story, with a picture, sound and meaning.",
    games: "Play with the words until you know them at a glance.",
    reading: "More stories from the library that use the same words.",
    quiz: "Check what you remember, without help.",
  },
  stepAction: {
    story: "Read the story",
    words: "Review the words",
    games: "Play",
    reading: "Pick a story",
    quiz: "Take the quiz",
  },
  done: "Done",
  now: "Now",
  again: "Again",
  stepOf: (n, total) => `Step ${n} of ${total}`,
  storyUses: (n) => (n === 1 ? "1 lesson word in the story" : `${n} lesson words in the story`),
  storyWords: "The words in the story",
  fromStory: "from the story",
  extras: "More in this lesson",
  allDone: "You finished the whole path! On to the next lesson.",
  readingTitle: "Stories to read",
  readingLede: "Library books that use words from this lesson. The words you learned are marked in the text.",
  readStory: "Read",
  bookWords: (n) => (n === 1 ? "1 lesson word" : `${n} lesson words`),
  pages: (n) => `${n} pages`,
  taleBy: "A story written for this lesson",
  taleEnd: "The end",
  taleListen: "Listen to this page",
  taleStop: "Stop",
  lookFor: "Look for these words in the story",
  backToLesson: "Back to the lesson",
  continueTo: (step) => `Next: ${step}`,
  toGames: "To the word games",
  wordsInStory: "Words from the story",
};

const AR: FlowLabels = {
  pathTitle: "مسار الدرس",
  step: {
    story: "قصة",
    words: "مراجعة الكلمات",
    games: "ألعاب",
    reading: "قصص للقراءة",
    quiz: "اختبار",
  },
  stepLede: {
    story: "نقرأ قصة مصوّرة ونلتقي فيها بكلمات الدرس.",
    words: "كل كلمة من القصة مع صورة وصوت ومعنى.",
    games: "نلعب بالكلمات حتى نعرفها بسرعة.",
    reading: "قصص أخرى من المكتبة فيها الكلمات نفسها.",
    quiz: "نفحص ما نتذكّره بلا مساعدة.",
  },
  stepAction: {
    story: "نقرأ القصة",
    words: "نراجع الكلمات",
    games: "نلعب",
    reading: "نختار قصة",
    quiz: "إلى الاختبار",
  },
  done: "تمّ",
  now: "الآن",
  again: "مرة أخرى",
  stepOf: (n, total) => `الخطوة ${n} من ${total}`,
  storyUses: (n) => (n === 1 ? "كلمة واحدة من الدرس في القصة" : `${n} كلمات من الدرس في القصة`),
  storyWords: "الكلمات في القصة",
  fromStory: "من القصة",
  extras: "المزيد في الدرس",
  allDone: "أنهيتم المسار كله! إلى الدرس التالي.",
  readingTitle: "قصص للقراءة",
  readingLede: "كتب من المكتبة فيها كلمات من هذا الدرس. الكلمات التي تعلّمتموها معلَّمة في النص.",
  readStory: "نقرأ",
  bookWords: (n) => (n === 1 ? "كلمة واحدة من الدرس" : `${n} كلمات من الدرس`),
  pages: (n) => `${n} صفحات`,
  taleBy: "قصة كُتبت لهذا الدرس",
  taleEnd: "النهاية",
  taleListen: "استمع إلى الصفحة",
  taleStop: "إيقاف",
  lookFor: "ابحثوا في القصة عن الكلمات",
  backToLesson: "العودة إلى الدرس",
  continueTo: (step) => `التالي: ${step}`,
  toGames: "إلى ألعاب الكلمات",
  wordsInStory: "كلمات من القصة",
};

const FLOW_LABELS: Readonly<Record<LanguageCode, FlowLabels>> = { he: HE, en: EN, ar: AR };

export function flowLabelsFor(language: LanguageCode): FlowLabels {
  return FLOW_LABELS[language] ?? HE;
}
