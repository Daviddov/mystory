/**
 * The alphabet route's own chrome, in each language the registry knows.
 *
 * Same arrangement as every other labels table in this project
 * (`src/components/lesson/labels.ts`, `src/components/nav/labels.ts`): three
 * flat tables keyed by `LanguageCode`, so adding a fourth language to
 * `src/lib/lang` stops this file compiling until it is named here too.
 *
 * ONLY WHAT THE LESSON SHELL DOES NOT ALREADY SAY. `labelsFor(ui)` from the
 * lesson module is imported by both screens and supplies everything the two
 * share with every other lesson screen — `stageOf`, `progressOf`, `next`,
 * `previous`, `finish`, `stageComplete`, `right`, `wrong`, `revealed`,
 * `testSummary`, `notFound`. Nothing in that table is repeated here; this one
 * holds the words only an alphabet screen needs: the four positions, the dot
 * patterns, and the four or five lines of orientation a Hebrew reader needs
 * before the first letter makes sense.
 *
 * WHY THERE IS A LINE ABOUT THERE BEING NO SOUND. `noAudio` is said out loud,
 * once, on each screen. There is no recording of a single Arabic letter
 * anywhere in this project — `src/lib/pronounce` is a dictionary of WORDS
 * lifted out of narrated pages — so a play button here could only fail. A
 * screen that silently omits what every other screen in the app offers reads
 * as broken; a screen that says why reads as finished. The alternative, a
 * button that answers 501, was not an option.
 *
 * THE LETTER NOTES ARE NOT IN THIS FILE. They are content, they are in
 * `src/lib/alphabet`, and they are in Hebrew whatever the interface is —
 * `NOTE_LANGUAGE` says so and `noteLead` labels them as what they are, advice
 * for a Hebrew speaker, which is who they were written for.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { DotPattern } from "@learn/lib/alphabet";
import type { PositionId } from "@learn/lib/alphabet";

export interface AlphabetLabels {
  /** The screen, and the link to it from elsewhere. */
  title: string;
  navLink: string;
  lede: string;

  /** The index's orientation block: four facts, no more. */
  howTitle: string;
  howFamilies: string;
  howForms: string;
  howNonJoining: string;
  howHarakat: string;
  /** "28 אותיות" */
  letterCount: (n: number) => string;
  /** "6 שלבים · 28 אותיות" is built from the lesson labels' stageCount. */
  stageLetters: (n: number) => string;

  /** The hamza seats, ة and ى: named once, not taught as letters. */
  extrasTitle: string;
  extrasBody: string;

  /** A stage. */
  lettersHeading: string;
  formsHeading: string;
  checkHeading: string;
  checkLede: string;

  /** One letter's card. */
  nameLabel: string;
  hebrewLabel: string;
  soundLabel: string;
  dotsLabel: string;
  joinLabel: string;
  noHebrew: string;
  noteLead: string;

  /** The four positions, and how many shapes a letter has. */
  position: Readonly<Record<PositionId, string>>;
  /** Said on the two forms a non-joining letter repeats rather than has. */
  sameShape: string;
  joins: string;
  joinsRightOnly: string;
  shapeCount: (n: number) => string;

  /** The dots, in words, because a learner cannot be asked to count a glyph. */
  dots: (pattern: DotPattern) => string;

  /** The check. */
  whichLetter: (position: string) => string;
  whichDots: (dots: string) => string;
  /** The accessible name of a button that shows a bare Arabic letter. */
  letterOption: (name: string | null) => string;
  checkDone: string;

  /** Said once a screen, where another screen would have a play button. */
  noAudio: string;

  backToAlphabet: string;
  nextStage: string;
  firstStage: string;

  /** Saved progress. */
  continueStage: string;
  stagesDone: (done: number, total: number) => string;
  stageDone: string;
  youAreHere: string;
  allDone: string;
  reviewFromStart: string;
  resetProgress: string;
  stagesNav: string;
  previousStage: string;
}

const HE: AlphabetLabels = {
  title: "האותיות של הערבית",
  navLink: "האותיות של הערבית",
  lede: "28 אותיות, לפי משפחות של צורה — ככה לומדים לקרוא אותן, ולא לפי סדר האלפבית.",

  howTitle: "ארבעה דברים לפני האות הראשונה",
  howFamilies:
    "רוב האותיות חולקות שלד עם אות אחרת, וההבדל ביניהן הוא הנקודות. לכן כל שלב כאן הוא משפחה אחת או שתיים, ולא ארבע אותיות שהתחרז להן אותו מספר.",
  howForms:
    "לכל אות יש צורה אחרת לפי מה שהיא מחוברת אליו: לבד, בתחילת מילה, באמצע ובסוף. זאת אותה אות, לא ארבע.",
  howNonJoining:
    "שש אותיות לא מתחברות לאות שאחריהן, ולכן אחריהן המילה כאילו מתחילה מחדש באמצע.",
  howHarakat:
    "התנועות הקצרות לא נכתבות בכתיב רגיל. האותיות הן מה שכתוב, והתנועות הן מה שצריך לדעת.",
  letterCount: (n) => `${n.toLocaleString("he-IL")} אותיות`,
  stageLetters: (n) => (n === 1 ? "אות אחת" : `${n.toLocaleString("he-IL")} אותיות`),

  extrasTitle: "מה שתראו ולא נלמד כאן כאות",
  extrasBody:
    "אלה כתיבים של ההמזה ושל שתי אותיות בסוף מילה. הם נפוצים מאוד, אבל האלפבית הוא 28 אותיות ואלה לא אחת מהן — אז הם מופיעים כאן בשמם ולא כשיעור.",

  lettersHeading: "האותיות בשלב הזה",
  formsHeading: "הצורות",
  checkHeading: "בדיקה קצרה",
  checkLede: "לא מבחן ולא ציון — רק לראות שהאותיות של השלב הזה נבדלות זו מזו.",

  nameLabel: "שם האות",
  hebrewLabel: "בעברית",
  soundLabel: "הצליל",
  dotsLabel: "נקודות",
  joinLabel: "חיבור",
  noHebrew: "לאות הזאת אין שורה בטבלת התעתיק של הפרויקט, ולכן אין כאן אות עברית.",
  noteLead: "לדוברי עברית",

  position: {
    isolated: "לבד",
    initial: "בתחילת מילה",
    medial: "באמצע מילה",
    final: "בסוף מילה",
  },
  sameShape: "אותה צורה",
  joins: "מתחברת לשני הצדדים",
  joinsRightOnly: "לא מתחברת לאות שאחריה",
  shapeCount: (n) => (n === 2 ? "שתי צורות" : "ארבע צורות"),

  dots: (pattern) => {
    if (pattern.count === 0) return "בלי נקודות";
    const count =
      pattern.count === 1 ? "נקודה אחת" : pattern.count === 2 ? "שתי נקודות" : "שלוש נקודות";
    return `${count} ${pattern.position === "above" ? "מעל" : "מתחת"}`;
  },

  whichLetter: (position) => `איזו אות זאת, ${position}?`,
  whichDots: (dots) => `לאיזו מהאותיות האלה יש ${dots}?`,
  letterOption: (name) => (name === null ? "האות הזאת" : `האות ${name}`),
  checkDone: "סיימתם את הבדיקה",

  noAudio:
    "אין כאן השמעה: בפרויקט הזה אין הקלטה של אות בודדת, ולכן אין כאן כפתור שלא היה משמיע כלום.",

  backToAlphabet: "חזרה לאותיות",
  nextStage: "השלב הבא",
  firstStage: "להתחיל מהשלב הראשון",
  continueStage: "להמשיך מכאן",
  stagesDone: (done, total) => `${done.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} שלבים הושלמו`,
  stageDone: "הושלם",
  youAreHere: "כאן עצרת",
  allDone: "סיימתם את כל השלבים!",
  reviewFromStart: "לחזור על השלבים מההתחלה",
  resetProgress: "לאפס את ההתקדמות",
  stagesNav: "השלבים",
  previousStage: "השלב הקודם",
};

const AR: AlphabetLabels = {
  title: "حروف العربية",
  navLink: "حروف العربية",
  lede: "ثمانية وعشرون حرفًا، مجموعة بحسب الرسم المشترك — هكذا تُتعلّم القراءة، لا بترتيب الأبجدية.",

  howTitle: "أربعة أمور قبل الحرف الأوّل",
  howFamilies:
    "معظم الحروف تشترك في الرسم مع حرف آخر، والنقاط هي الفرق. لذلك كلّ مرحلة هنا مجموعة رسم واحدة أو اثنتان.",
  howForms:
    "لكلّ حرف شكل يختلف بحسب ما يتّصل به: منفصلًا، في أوّل الكلمة، في وسطها وفي آخرها. هو الحرف نفسه، لا أربعة حروف.",
  howNonJoining: "ستّة حروف لا تتّصل بما بعدها، فتبدأ الكلمة بعدها من جديد في وسطها.",
  howHarakat:
    "الحركات القصيرة لا تُكتب في الكتابة العاديّة. الحروف هي المكتوب، والحركات هي ما يجب معرفته.",
  letterCount: (n) => `${n.toLocaleString("ar")} حرفًا`,
  stageLetters: (n) => (n === 1 ? "حرف واحد" : `${n.toLocaleString("ar")} حروف`),

  extrasTitle: "ما ستراه ولا يُعلَّم هنا كحرف",
  extrasBody:
    "هذه رسومٌ للهمزة ولحرفين في آخر الكلمة. هي شائعة جدًّا، لكنّ الأبجدية ثمانية وعشرون حرفًا وليست هذه منها، فتُذكر هنا بأسمائها لا كدرس.",

  lettersHeading: "حروف هذه المرحلة",
  formsHeading: "الأشكال",
  checkHeading: "فحص قصير",
  checkLede: "ليس اختبارًا ولا علامة — فقط لنرى أنّ حروف هذه المرحلة تتمايز.",

  nameLabel: "اسم الحرف",
  hebrewLabel: "بالعبريّة",
  soundLabel: "الصوت",
  dotsLabel: "النقاط",
  joinLabel: "الاتّصال",
  noHebrew: "لا يوجد لهذا الحرف سطر في جدول النقل الحرفي، فلا حرف عبريّ هنا.",
  noteLead: "ملاحظة لمتحدّثي العبريّة",

  position: {
    isolated: "منفصل",
    initial: "في أوّل الكلمة",
    medial: "في وسط الكلمة",
    final: "في آخر الكلمة",
  },
  sameShape: "الشكل نفسه",
  joins: "يتّصل من الجهتين",
  joinsRightOnly: "لا يتّصل بما بعده",
  shapeCount: (n) => (n === 2 ? "شكلان" : "أربعة أشكال"),

  dots: (pattern) => {
    if (pattern.count === 0) return "بلا نقاط";
    const count =
      pattern.count === 1 ? "نقطة واحدة" : pattern.count === 2 ? "نقطتان" : "ثلاث نقاط";
    return `${count} ${pattern.position === "above" ? "فوق" : "تحت"}`;
  },

  whichLetter: (position) => `أيّ حرف هذا، ${position}؟`,
  whichDots: (dots) => `أيّ من هذه الحروف فيه ${dots}؟`,
  letterOption: (name) => (name === null ? "هذا الحرف" : `حرف ${name}`),
  checkDone: "أنهيت الفحص",

  noAudio: "لا يوجد تشغيل صوتيّ هنا: لا تسجيل لحرف مفرد في هذا المشروع، فلا زرّ لا يُسمع شيئًا.",

  backToAlphabet: "رجوع إلى الحروف",
  nextStage: "المرحلة التالية",
  firstStage: "نبدأ من المرحلة الأولى",
  continueStage: "نكمل من هنا",
  stagesDone: (done, total) => `أُنجزت ${done.toLocaleString("ar")} من ${total.toLocaleString("ar")} مراحل`,
  stageDone: "أُنجزت",
  youAreHere: "توقّفت هنا",
  allDone: "أنهيت كلّ المراحل!",
  reviewFromStart: "مراجعة المراحل من البداية",
  resetProgress: "مسح التقدّم",
  stagesNav: "المراحل",
  previousStage: "المرحلة السابقة",
};

const EN: AlphabetLabels = {
  title: "The Arabic alphabet",
  navLink: "The Arabic alphabet",
  lede: "28 letters, grouped by the shape they share — which is how the script is learned, not in alphabetical order.",

  howTitle: "Four things before the first letter",
  howFamilies:
    "Most letters share a skeleton with another letter, and the dots are the whole difference. So each stage here is one or two shape families.",
  howForms:
    "Every letter is drawn differently according to what it joins: on its own, at the start of a word, in the middle, at the end. One letter, not four.",
  howNonJoining:
    "Six letters do not join the letter after them, so a word starts again in the middle after one of them.",
  howHarakat:
    "The short vowels are not written in ordinary spelling. The letters are what is on the page; the vowels are what you have to know.",
  letterCount: (n) => `${n.toLocaleString("en")} letters`,
  stageLetters: (n) => (n === 1 ? "one letter" : `${n.toLocaleString("en")} letters`),

  extrasTitle: "What you will see that is not taught here as a letter",
  extrasBody:
    "These are spellings of the glottal stop and two word-final letters. They are very common, but the alphabet is 28 letters and these are not one of them — so they are named here rather than taught.",

  lettersHeading: "The letters in this stage",
  formsHeading: "The forms",
  checkHeading: "A short check",
  checkLede:
    "Not a test and not a score — just enough to see that this stage's letters come apart.",

  nameLabel: "Name",
  hebrewLabel: "In Hebrew letters",
  soundLabel: "Sound",
  dotsLabel: "Dots",
  joinLabel: "Joining",
  noHebrew: "This letter has no row in the project's transliteration table, so there is no Hebrew letter to show.",
  noteLead: "For a Hebrew speaker",

  position: {
    isolated: "on its own",
    initial: "at the start of a word",
    medial: "in the middle of a word",
    final: "at the end of a word",
  },
  sameShape: "the same shape",
  joins: "joins on both sides",
  joinsRightOnly: "does not join the letter after it",
  shapeCount: (n) => (n === 2 ? "two shapes" : "four shapes"),

  dots: (pattern) => {
    if (pattern.count === 0) return "no dots";
    const count = pattern.count === 1 ? "one dot" : pattern.count === 2 ? "two dots" : "three dots";
    return `${count} ${pattern.position === "above" ? "above" : "below"}`;
  },

  whichLetter: (position) => `Which letter is this, ${position}?`,
  whichDots: (dots) => `Which of these letters has ${dots}?`,
  letterOption: (name) => (name === null ? "this letter" : `the letter ${name}`),
  checkDone: "Check finished",

  noAudio:
    "There is no audio here: this project has no recording of a single letter, so there is no button that would play nothing.",

  backToAlphabet: "Back to the letters",
  nextStage: "The next stage",
  firstStage: "Start with the first stage",
  continueStage: "Continue from here",
  stagesDone: (done, total) => `${done.toLocaleString("en")} of ${total.toLocaleString("en")} stages done`,
  stageDone: "done",
  youAreHere: "you stopped here",
  allDone: "You finished every stage!",
  reviewFromStart: "Go over the stages again",
  resetProgress: "Reset progress",
  stagesNav: "Stages",
  previousStage: "The previous stage",
};

export const ALPHABET_LABELS: Readonly<Record<LanguageCode, AlphabetLabels>> = {
  he: HE,
  ar: AR,
  en: EN,
};

export function alphabetLabelsFor(code: LanguageCode): AlphabetLabels {
  return ALPHABET_LABELS[code];
}
