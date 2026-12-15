/**
 * The lesson shell's own chrome, in the language the learner reads the app in.
 *
 * Three tables, one per language in the registry, so the shell is not a Hebrew
 * screen with Hebrew strings in it. A learner reading the app in Arabic or
 * English gets the same five modes with the same counters; only the words being
 * taught change language, and those come from props.
 *
 * Kept small and flat, like `src/components/reader/labels.ts`, rather than
 * pulling in an i18n library for forty strings. If a fourth language is added
 * to `src/lib/lang`, `LESSON_LABELS` stops compiling until it is added here —
 * which is the point of keying it by `LanguageCode`. The same is true of the
 * NINETEEN groups: `WordGroupId` is `ThemeId`, so adding a theme to
 * `src/lib/groups/themes.ts` breaks this file until all three languages name
 * it, which is the only thing standing between a new theme and a screen with
 * `undefined` as a heading.
 *
 * WHERE THE GROUP NAMES COME FROM. They are the hand-written theme names in
 * `src/lib/groups/seeds/*.ts` — `nativeNames` in each — copied rather than
 * imported, because those are the names of a theme IN THE LANGUAGE BEING
 * TAUGHT and these are the names of a theme IN THE LANGUAGE THE LEARNER READS.
 * For a Hebrew speaker learning Arabic the two are different tables with the
 * same contents, and merging them would be right today and wrong the moment an
 * Arabic speaker learns English.
 *
 * NOT here: the lesson's name, a stage's name, a word, a meaning, a note. All
 * of those are content and arrive as props.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { LessonModeId, WordGroupId } from "./types";

/**
 * The language the learner reads the app in, when nothing says otherwise.
 *
 * `Learner.uiLanguage` now exists and the language chooser at /learn/language
 * sets it, so this is only the fallback for the one place that renders before
 * any learner is loaded: the skip link in `src/app/lesson/layout.tsx`. Hebrew,
 * because the documented learner is a Hebrew speaker in Israel
 * (docs/ARABIC-SPOKEN.md). Direction is still never hard-coded — it comes from
 * `rulesFor(uiLanguage).dir`.
 */
export const DEFAULT_UI_LANGUAGE: LanguageCode = "he";

export interface LessonLabels {
  /** The five mode names, as the learner reads them. */
  mode: Readonly<Record<LessonModeId, string>>;
  /** One line saying what each mode is for. */
  modeLede: Readonly<Record<LessonModeId, string>>;
  /** The nineteen meaning groups. */
  group: Readonly<Record<WordGroupId, string>>;

  lessons: string;
  lesson: (n: number) => string;
  skipToContent: string;
  /**
   * The index's own lede and the lead line over its one primary control.
   * The button itself reuses `resume`/`start`: the card above it already names
   * the lesson, and a button that tries to name it again has to inflect a
   * title in three languages to say nothing new.
   */
  lessonsLede: string;
  startHere: string;
  /** "5 of 18 words known". Absent counts are not printed as a zero. */
  wordsKnownOf: (known: number, total: number) => string;
  parts: string;
  toShelf: string;

  /**
   * WHERE A LESSON LEADS. Everything below names a way OUT of the lesson tree,
   * which until now closed on itself: lesson, mode, stage, back to the lesson.
   *
   * `booksTitle`/`booksLede`/`booksEmpty` and `usesWords` are the books section
   * on the lesson screen, and the wording is bounded by what src/lib/stories
   * can honestly support. The one claim that module allows is "this page uses N
   * words you have learned" — never "you can read this", because no book in
   * this corpus reaches the coverage independent reading needs. So the lede
   * says what the offer is and `usesWords` counts THE LESSON'S WORDS ON THE
   * PAGE — not words this learner has mastered, which the match does not know,
   * and not a level, a score or a readability verdict. `booksEmpty` is said in full
   * rather than leaving an empty box: a lesson the library does not cover says
   * so.
   *
   * `nextTitle`, `continueTo`, `lessonDone` and `toGame` are the end of a mode,
   * which used to offer only the way back. `continueTo` takes the name of the
   * thing being offered — a mode's name, or a lesson's number and title — so
   * one string serves both and neither has to be inflected here.
   */
  booksTitle: string;
  booksLede: string;
  /** No page of the corpus uses this lesson's words at all. */
  booksEmpty: string;
  /** They are used, but only where this screen cannot show them. */
  booksUnservable: string;
  /** The story index could not be read. Not the same as an empty corpus. */
  booksUnknown: string;
  /** "uses 3 words from this lesson". The only number this section may say. */
  usesWords: (n: number) => string;
  /** 1-based, as the reader numbers pages for a person. */
  bookPage: (n: number) => string;
  openBook: string;
  nextTitle: string;
  /** Takes the name of a mode, or a lesson's number and title. */
  continueTo: (where: string) => string;
  /** Said only when every one of the five modes is finished. */
  lessonDone: string;
  toGame: string;
  /** On the game screen: whose words this board was built from. */
  gameFromLesson: (title: string) => string;
  /** "ממשיכים מאיפה שעצרת" */
  resumeLead: string;
  /** "המשך" */
  resume: string;
  start: string;

  /** "3 מתוך 8" */
  progressOf: (done: number, total: number) => string;
  /** "שלב 1 מתוך 3" */
  stageOf: (index: number, total: number) => string;
  stageCount: (n: number) => string;
  wordCount: (n: number) => string;
  wordsInStage: string;
  modeComplete: string;
  stageComplete: string;

  meaning: string;
  word: string;
  knownWord: string;
  newWord: string;
  plainSpelling: string;
  /** Said where a word has a picture and no gloss we would stand behind. */
  noMeaning: string;
  /** The accessible name of the illustration standing in for a meaning. */
  pictureMeaning: string;

  listen: string;
  listening: string;
  listenLoading: string;
  listenFailed: string;

  next: string;
  previous: string;
  finish: string;
  backToLesson: string;
  backToModes: string;
  saveFailed: string;

  /** practice + test */
  whichWord: string;
  whichMeaning: string;
  right: string;
  wrong: string;
  revealed: (answer: string) => string;
  testSummary: (right: number, total: number) => string;

  /** speaking and pronunciation */
  speakLead: string;
  speakSaid: string;
  speakNoScore: string;
  /**
   * Recording yourself and comparing. Fifteen strings and not one of them is a
   * verdict: there is no "good", no "close", no percentage and no star, because
   * nothing in this product listens to the recording. See `StageSpeak.tsx`.
   *
   * `recordDenied`, `recordUnsupported` and `recordFailed` are the honest
   * failures, and each one says what the learner can still do — the stage keeps
   * working without a microphone.
   */
  recordLead: string;
  recordStart: string;
  recordStop: string;
  recordAgain: string;
  recordAsking: string;
  recordBusy: string;
  recordReady: string;
  recordPlay: string;
  recordPlaying: string;
  recordModel: string;
  recordMine: string;
  /** The clip is never uploaded, and the learner is told so in one line. */
  recordPrivacy: string;
  recordDenied: string;
  recordUnsupported: string;
  recordFailed: string;

  /** the learning tally — never a streak */
  tallyTitle: string;
  tallyWords: string;
  tallyStages: string;
  tallyBooks: string;
  tallyNote: string;

  /** the language chooser */
  chooseTitle: string;
  chooseLede: string;
  chooseUi: string;
  chooseUiNote: string;
  chooseLearning: string;
  chooseLearningNote: string;
  chooseSave: string;
  changeLanguage: string;
  chooseNone: string;
  chooseAvailable: (n: number) => string;

  /** honest empty states */
  noLessons: string;
  noWords: string;
  tooFewForQuiz: string;
  notFound: string;
}

const HE: LessonLabels = {
  mode: {
    learn: "לימוד",
    words: "מילים",
    practice: "תרגול",
    test: "מבחן",
    speak: "דיבור והגייה",
  },
  modeLede: {
    learn: "פוגשים כל מילה פעם ראשונה, עם הניקוד והשמע שלה.",
    words: "כל המילים של השלב במקום אחד, לעבור עליהן בקצב שלכם.",
    practice: "לזהות את המילה מתוך כמה אפשרויות, עם תשובה מיד.",
    test: "אותן שאלות בלי עזרה, והתשובות בסוף.",
    speak: "להקשיב למילה ולהגיד אותה בקול.",
  },
  group: {
    pronouns: "אני ואתה",
    "core-verbs": "פעלים",
    "question-words": "שאלות",
    social: "נימוסים",
    family: "משפחה",
    food: "אוכל",
    body: "הגוף",
    home: "בית",
    place: "איפה",
    describe: "תיאור",
    animals: "חיות",
    colours: "צבעים",
    numbers: "מספרים",
    time: "זמן",
    nature: "טבע",
    feelings: "רגשות",
    clothes: "בגדים",
    objects: "דברים",
    core: "מילים נפוצות",
  },

  lessons: "השיעורים",
  lesson: (n) => `שיעור ${n.toLocaleString("he-IL")}`,
  skipToContent: "דלגו לתוכן הראשי",
  lessonsLede: "כל שיעור מתחיל בסיפור עם ציורים: פוגשים בו את המילים, חוזרים עליהן, משחקים, קוראים עוד סיפורים ובסוף עושים חידון.",
  startHere: "מתחילים כאן",
  wordsKnownOf: (known, total) =>
    `${known.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} מילים מוכרות`,
  parts: "חלקי השיעור",
  toShelf: "למדף הספרים",

  booksTitle: "ספרים לשיעור הזה",
  booksLede:
    "עמודים אמיתיים מהספרייה שמשתמשים במילים של השיעור. זאת לא קריאה עצמאית — זאת הזדמנות לפגוש את המילים במשפט אמיתי, ליד הציור.",
  booksEmpty: "אין בספרייה עמוד שמשתמש במילים של השיעור הזה.",
  booksUnservable:
    "המילים של השיעור הזה כן מופיעות בספרייה, אבל רק בעמודים שאנחנו לא יכולים להציג כאן — ספר שעוד לא פורסם, או עמוד בלי ציור.",
  booksUnknown: "לא הצלחנו לקרוא את רשימת העמודים. אין כאן ספרים להציע כרגע.",
  usesWords: (n) =>
    n === 1
      ? "משתמש במילה אחת מהשיעור הזה"
      : `משתמש ב-${n.toLocaleString("he-IL")} מילים מהשיעור הזה`,
  bookPage: (n) => `עמוד ${n.toLocaleString("he-IL")}`,
  openBook: "לפתוח את הספר",
  nextTitle: "מה הלאה",
  continueTo: (where) => `להמשיך ל${where}`,
  lessonDone: "סיימתם את כל חלקי השיעור הזה",
  toGame: "לשחק עם המילים של השיעור",
  gameFromLesson: (title) => `המילים של השיעור: ${title}`,
  resumeLead: "ממשיכים מאיפה שעצרת",
  resume: "המשך",
  start: "להתחיל",

  progressOf: (done, total) => `${done.toLocaleString("he-IL")}/${total.toLocaleString("he-IL")}`,
  stageOf: (index, total) =>
    `שלב ${index.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")}`,
  stageCount: (n) => (n === 1 ? "שלב אחד" : `${n.toLocaleString("he-IL")} שלבים`),
  wordCount: (n) => (n === 1 ? "מילה אחת" : `${n.toLocaleString("he-IL")} מילים`),
  wordsInStage: "המילים בשלב הזה",
  modeComplete: "סיימתם את החלק הזה",
  stageComplete: "סיימתם את השלב",

  meaning: "משמעות",
  word: "המילה",
  knownWord: "מילה שאתם מכירים",
  newWord: "מילה חדשה",
  plainSpelling: "בכתיב רגיל",
  noMeaning: "אין לנו תרגום למילה הזאת — התמונה היא המשמעות.",
  pictureMeaning: "התמונה שמראה את המילה",

  listen: "לשמוע את המילה",
  listening: "משמיעים…",
  listenLoading: "טוען את המילה…",
  listenFailed: "לא הצלחנו להשמיע את המילה הזאת.",

  next: "הבא",
  previous: "הקודם",
  finish: "לסיים את השלב",
  backToLesson: "חזרה לשיעור",
  backToModes: "חזרה לחלקי השיעור",
  saveFailed: "לא הצלחנו לשמור. אפשר לנסות שוב.",

  whichWord: "איזו מילה מתאימה למשמעות הזאת?",
  whichMeaning: "מה המשמעות של המילה הזאת?",
  right: "נכון",
  wrong: "לא נכון",
  revealed: (answer) => `התשובה: ${answer}`,
  testSummary: (right, total) =>
    `${right.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} נכונות`,

  speakLead: "מקשיבים למילה, ואז אומרים אותה בקול.",
  speakSaid: "אמרתי",
  speakNoScore: "אנחנו לא בודקים את ההקלטה — אין כאן ציון, רק הזדמנות להגיד.",

  recordLead: "אפשר להקליט את עצמכם, ואז להשמיע את שתי ההקלטות אחת אחרי השנייה ולהשוות.",
  recordStart: "להקליט את עצמי",
  recordStop: "לעצור את ההקלטה",
  recordAgain: "להקליט שוב",
  recordAsking: "מבקשים רשות להשתמש במיקרופון…",
  recordBusy: "מקליטים…",
  recordReady: "ההקלטה מוכנה להשמעה.",
  recordPlay: "לשמוע את ההקלטה שלי",
  recordPlaying: "משמיעים את ההקלטה שלכם…",
  recordModel: "המילה כמו שאומרים אותה",
  recordMine: "ההקלטה שלי",
  recordPrivacy:
    "ההקלטה נשארת בדפדפן שלכם. היא לא נשלחת לשום מקום, לא נשמרת אצלנו, ונמחקת כשסוגרים את הדף.",
  recordDenied:
    "אין לנו רשות להשתמש במיקרופון. אפשר לאפשר אותו בהגדרות הדפדפן ולנסות שוב, או להמשיך בשלב בלי להקליט.",
  recordUnsupported: "הדפדפן הזה לא יודע להקליט. אפשר להקשיב למילה ולהגיד אותה בקול בלי הקלטה.",
  recordFailed: "ההקלטה לא הצליחה. אפשר לנסות שוב.",

  tallyTitle: "מה למדתם",
  tallyWords: "מילים שאתם מכירים",
  tallyStages: "שלבים שסיימתם",
  tallyBooks: "ספרים שפתחתם",
  tallyNote: "המספרים כאן נספרים לפי מה שנלמד, לא לפי ימים שנכנסתם.",

  chooseTitle: "איזו שפה לומדים?",
  chooseLede: "שתי בחירות, ואפשר לשנות אותן מתי שתרצו.",
  chooseUi: "באיזו שפה לדבר אליכם",
  chooseUiNote: "שפת המסכים, הכפתורים וההסברים — וגם השפה שבה נכתבות המשמעויות.",
  chooseLearning: "איזו שפה אתם לומדים",
  chooseLearningNote: "המילים שתלמדו יהיו בשפה הזאת.",
  chooseSave: "להתחיל ללמוד",
  changeLanguage: "לשנות שפה",
  chooseNone: "לצירוף הזה אין עדיין מילים עם משמעות שאנחנו מוכנים להציג.",
  chooseAvailable: (n) => `${n.toLocaleString("he-IL")} מילים מוכנות ללימוד`,

  noLessons: "אין עדיין שיעורים בצירוף השפות הזה.",
  noWords: "אין מילים בשלב הזה.",
  tooFewForQuiz: "צריך לפחות שלוש מילים בשלב כדי לתרגל בחירה מתוך אפשרויות.",
  notFound: "השיעור הזה לא נמצא.",
};

const AR: LessonLabels = {
  mode: {
    learn: "التعلّم",
    words: "الكلمات",
    practice: "التدريب",
    test: "الاختبار",
    speak: "الكلام واللفظ",
  },
  modeLede: {
    learn: "نلتقي بكلّ كلمة لأوّل مرّة، مع تشكيلها وصوتها.",
    words: "كلمات المرحلة كلّها في مكان واحد.",
    practice: "اختيار الكلمة من عدّة إجابات، مع تصحيح فوري.",
    test: "الأسئلة نفسها بلا مساعدة، والنتيجة في النهاية.",
    speak: "نسمع الكلمة ثمّ نقولها بصوت عالٍ.",
  },
  group: {
    pronouns: "الضمائر",
    "core-verbs": "أفعال",
    "question-words": "أسئلة",
    social: "تحيات",
    family: "العائلة",
    food: "طعام",
    body: "الجسم",
    home: "البيت",
    place: "أين",
    describe: "صفات",
    animals: "حيوانات",
    colours: "ألوان",
    numbers: "أرقام",
    time: "الوقت",
    nature: "الطبيعة",
    feelings: "مشاعر",
    clothes: "ملابس",
    objects: "أشياء",
    core: "كلمات شائعة",
  },

  lessons: "الدروس",
  lesson: (n) => `الدرس ${n.toLocaleString("ar")}`,
  skipToContent: "انتقل إلى المحتوى الرئيسي",
  lessonsLede: "كلّ درس يبدأ بقصة مصوّرة: نلتقي فيها بالكلمات، نراجعها، نلعب، نقرأ قصصًا أخرى، وفي النهاية اختبار.",
  startHere: "نبدأ من هنا",
  wordsKnownOf: (known, total) =>
    `${known.toLocaleString("ar")} من ${total.toLocaleString("ar")} كلمات معروفة`,
  parts: "أجزاء الدرس",
  toShelf: "إلى رفّ الكتب",

  booksTitle: "كتب لهذا الدرس",
  booksLede:
    "صفحات حقيقية من المكتبة تستخدم كلمات هذا الدرس. ليست قراءة مستقلّة — بل فرصة للقاء الكلمات في جملة حقيقية، بجانب الرسمة.",
  booksEmpty: "لا توجد في المكتبة صفحة تستخدم كلمات هذا الدرس.",
  booksUnservable:
    "كلمات هذا الدرس موجودة في المكتبة، لكن فقط في صفحات لا نستطيع عرضها هنا — كتاب لم يُنشر بعد، أو صفحة بلا رسمة.",
  booksUnknown: "لم نتمكّن من قراءة قائمة الصفحات. لا كتب لنعرضها الآن.",
  usesWords: (n) =>
    n === 1
      ? "يستخدم كلمة واحدة من هذا الدرس"
      : `يستخدم ${n.toLocaleString("ar")} كلمات من هذا الدرس`,
  bookPage: (n) => `صفحة ${n.toLocaleString("ar")}`,
  openBook: "فتح الكتاب",
  nextTitle: "ما التالي",
  continueTo: (where) => `المتابعة إلى ${where}`,
  lessonDone: "أنهيت كلّ أجزاء هذا الدرس",
  toGame: "اللعب بكلمات الدرس",
  gameFromLesson: (title) => `كلمات الدرس: ${title}`,
  resumeLead: "نكمل من حيث توقّفت",
  resume: "متابعة",
  start: "البداية",

  progressOf: (done, total) => `${done.toLocaleString("ar")}/${total.toLocaleString("ar")}`,
  stageOf: (index, total) => `المرحلة ${index.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,
  stageCount: (n) => (n === 1 ? "مرحلة واحدة" : `${n.toLocaleString("ar")} مراحل`),
  wordCount: (n) => (n === 1 ? "كلمة واحدة" : `${n.toLocaleString("ar")} كلمات`),
  wordsInStage: "كلمات هذه المرحلة",
  modeComplete: "أنهيت هذا الجزء",
  stageComplete: "أنهيت المرحلة",

  meaning: "المعنى",
  word: "الكلمة",
  knownWord: "كلمة تعرفها",
  newWord: "كلمة جديدة",
  plainSpelling: "بدون تشكيل",
  noMeaning: "لا توجد لدينا ترجمة لهذه الكلمة — الصورة هي المعنى.",
  pictureMeaning: "الصورة التي تُظهر الكلمة",

  listen: "اسمع الكلمة",
  listening: "يُسمع…",
  listenLoading: "جارٍ تحميل الكلمة…",
  listenFailed: "لم نتمكّن من تشغيل هذه الكلمة.",

  next: "التالي",
  previous: "السابق",
  finish: "إنهاء المرحلة",
  backToLesson: "رجوع إلى الدرس",
  backToModes: "رجوع إلى أجزاء الدرس",
  saveFailed: "لم نتمكّن من الحفظ. حاول مرّة أخرى.",

  whichWord: "أيّ كلمة تناسب هذا المعنى؟",
  whichMeaning: "ما معنى هذه الكلمة؟",
  right: "صحيح",
  wrong: "غير صحيح",
  revealed: (answer) => `الجواب: ${answer}`,
  testSummary: (right, total) => `${right.toLocaleString("ar")} من ${total.toLocaleString("ar")} صحيحة`,

  speakLead: "نسمع الكلمة، ثمّ نقولها بصوت عالٍ.",
  speakSaid: "قلتها",
  speakNoScore: "لا نفحص التسجيل — لا توجد علامة هنا، بل فرصة للكلام.",

  recordLead: "يمكنك تسجيل نفسك، ثمّ تسمع التسجيلين واحدًا بعد الآخر وتقارن بينهما.",
  recordStart: "أسجّل نفسي",
  recordStop: "إيقاف التسجيل",
  recordAgain: "تسجيل من جديد",
  recordAsking: "نطلب الإذن باستخدام الميكروفون…",
  recordBusy: "جارٍ التسجيل…",
  recordReady: "التسجيل جاهز للاستماع.",
  recordPlay: "اسمع تسجيلي",
  recordPlaying: "يُسمع تسجيلك…",
  recordModel: "الكلمة كما تُقال",
  recordMine: "تسجيلي",
  recordPrivacy:
    "التسجيل يبقى في متصفّحك. لا يُرسل إلى أيّ مكان ولا نحفظه عندنا، ويُمحى عند إغلاق الصفحة.",
  recordDenied:
    "لا إذن لدينا باستخدام الميكروفون. يمكنك السماح به في إعدادات المتصفّح والمحاولة مرّة أخرى، أو متابعة المرحلة بدون تسجيل.",
  recordUnsupported: "هذا المتصفّح لا يستطيع التسجيل. يمكنك سماع الكلمة وقولها بصوت عالٍ بدون تسجيل.",
  recordFailed: "لم ينجح التسجيل. يمكنك المحاولة مرّة أخرى.",

  tallyTitle: "ما تعلّمته",
  tallyWords: "كلمات تعرفها",
  tallyStages: "مراحل أنهيتها",
  tallyBooks: "كتب فتحتها",
  tallyNote: "نعدّ ما تعلّمته، لا عدد الأيّام التي دخلت فيها.",

  chooseTitle: "أيّ لغة نتعلّم؟",
  chooseLede: "اختياران، ويمكن تغييرهما في أيّ وقت.",
  chooseUi: "بأيّ لغة نخاطبك",
  chooseUiNote: "لغة الشاشات والأزرار والشرح — وأيضًا اللغة التي تُكتب بها المعاني.",
  chooseLearning: "أيّ لغة تتعلّم",
  chooseLearningNote: "الكلمات التي ستتعلّمها ستكون بهذه اللغة.",
  chooseSave: "لنبدأ التعلّم",
  changeLanguage: "تغيير اللغة",
  chooseNone: "لهذا المزيج لا توجد بعد كلمات بمعنى نقف وراءه.",
  chooseAvailable: (n) => `${n.toLocaleString("ar")} كلمة جاهزة للتعلّم`,

  noLessons: "لا توجد دروس بعد لهذا المزيج من اللغات.",
  noWords: "لا توجد كلمات في هذه المرحلة.",
  tooFewForQuiz: "نحتاج ثلاث كلمات على الأقلّ في المرحلة للاختيار من إجابات.",
  notFound: "هذا الدرس غير موجود.",
};

const EN: LessonLabels = {
  mode: {
    learn: "Learn",
    words: "Words",
    practice: "Practice",
    test: "Test",
    speak: "Speaking and pronunciation",
  },
  modeLede: {
    learn: "Meet each word for the first time, with its marks and its sound.",
    words: "Every word of the stage in one place, at your own pace.",
    practice: "Pick the word out of a few options, answered straight away.",
    test: "The same questions with no help, and the answers at the end.",
    speak: "Listen to the word, then say it aloud.",
  },
  group: {
    pronouns: "People and pointing",
    "core-verbs": "Everyday verbs",
    "question-words": "Asking",
    social: "Hello and thank you",
    family: "Family",
    food: "Food and drink",
    body: "The body",
    home: "Home",
    place: "Where things are",
    describe: "Describing",
    animals: "Animals",
    colours: "Colours",
    numbers: "Numbers",
    time: "Time",
    nature: "Outdoors",
    feelings: "Feelings",
    clothes: "Clothes",
    objects: "Things",
    core: "Common words",
  },

  lessons: "Lessons",
  lesson: (n) => `Lesson ${n.toLocaleString("en")}`,
  skipToContent: "Skip to the main content",
  lessonsLede:
    "Every lesson opens with an illustrated story: meet the words in it, review them, play, read more stories, then take a quiz.",
  startHere: "Start here",
  wordsKnownOf: (known, total) =>
    `${known.toLocaleString("en")} of ${total.toLocaleString("en")} words known`,
  parts: "The parts of the lesson",
  toShelf: "To the bookshelf",

  booksTitle: "Books for this lesson",
  booksLede:
    "Real pages from the library that use this lesson's words. Not independent reading — a chance to meet the words in a real sentence, beside its picture.",
  booksEmpty: "No page in the library uses this lesson's words.",
  booksUnservable:
    "This lesson's words do appear in the library, but only on pages we cannot show here — a book that is not published yet, or a page with no picture.",
  booksUnknown: "We could not read the list of pages. There are no books to offer right now.",
  usesWords: (n) =>
    n === 1
      ? "uses one word from this lesson"
      : `uses ${n.toLocaleString("en")} words from this lesson`,
  bookPage: (n) => `Page ${n.toLocaleString("en")}`,
  openBook: "Open the book",
  nextTitle: "What next",
  continueTo: (where) => `Continue to ${where}`,
  lessonDone: "You have finished every part of this lesson",
  toGame: "Play with this lesson's words",
  gameFromLesson: (title) => `Words from the lesson: ${title}`,
  resumeLead: "Carry on from where you stopped",
  resume: "Continue",
  start: "Start",

  progressOf: (done, total) => `${done.toLocaleString("en")}/${total.toLocaleString("en")}`,
  stageOf: (index, total) => `Stage ${index.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  stageCount: (n) => (n === 1 ? "one stage" : `${n.toLocaleString("en")} stages`),
  wordCount: (n) => (n === 1 ? "one word" : `${n.toLocaleString("en")} words`),
  wordsInStage: "The words in this stage",
  modeComplete: "You have finished this part",
  stageComplete: "Stage finished",

  meaning: "Meaning",
  word: "Word",
  knownWord: "A word you know",
  newWord: "New word",
  plainSpelling: "Written plainly",
  noMeaning: "We have no translation for this word — the picture is the meaning.",
  pictureMeaning: "The picture that shows the word",

  listen: "Hear the word",
  listening: "Playing…",
  listenLoading: "Loading the word…",
  listenFailed: "That word could not be played.",

  next: "Next",
  previous: "Previous",
  finish: "Finish the stage",
  backToLesson: "Back to the lesson",
  backToModes: "Back to the parts of the lesson",
  saveFailed: "That could not be saved. You can try again.",

  whichWord: "Which word means this?",
  whichMeaning: "What does this word mean?",
  right: "Right",
  wrong: "Not right",
  revealed: (answer) => `Answer: ${answer}`,
  testSummary: (right, total) => `${right.toLocaleString("en")} of ${total.toLocaleString("en")} right`,

  speakLead: "Listen to the word, then say it aloud.",
  speakSaid: "Said it",
  speakNoScore: "We do not score the recording — there is no mark here, just a chance to say it.",

  recordLead: "You can record yourself, then play the two clips one after the other and compare them.",
  recordStart: "Record myself",
  recordStop: "Stop recording",
  recordAgain: "Record again",
  recordAsking: "Asking for permission to use the microphone…",
  recordBusy: "Recording…",
  recordReady: "Your recording is ready to play.",
  recordPlay: "Hear my recording",
  recordPlaying: "Playing your recording…",
  recordModel: "The word as it is said",
  recordMine: "My recording",
  recordPrivacy:
    "The recording stays in your browser. It is not sent anywhere, we do not keep it, and it is gone when you close the page.",
  recordDenied:
    "We do not have permission to use the microphone. You can allow it in your browser settings and try again, or carry on with the stage without recording.",
  recordUnsupported: "This browser cannot record. You can still hear the word and say it aloud without recording.",
  recordFailed: "The recording did not work. You can try again.",

  tallyTitle: "What you have learned",
  tallyWords: "words you know",
  tallyStages: "stages finished",
  tallyBooks: "books opened",
  tallyNote: "These count what was learned, not the days you logged in.",

  chooseTitle: "Which language are you learning?",
  chooseLede: "Two choices, and you can change them whenever you like.",
  chooseUi: "Which language we speak to you in",
  chooseUiNote:
    "The language of the screens, the buttons and the explanations — and the language the meanings are written in.",
  chooseLearning: "Which language you are learning",
  chooseLearningNote: "The words you learn will be in this language.",
  chooseSave: "Start learning",
  changeLanguage: "Change language",
  chooseNone: "This pairing has no words yet with a meaning we would stand behind.",
  chooseAvailable: (n) => `${n.toLocaleString("en")} words ready to learn`,

  noLessons: "No lessons yet for this pair of languages.",
  noWords: "There are no words in this stage.",
  tooFewForQuiz: "A stage needs at least three words before options can be offered.",
  notFound: "That lesson could not be found.",
};

export const LESSON_LABELS: Readonly<Record<LanguageCode, LessonLabels>> = {
  he: HE,
  ar: AR,
  en: EN,
};

export function labelsFor(code: LanguageCode): LessonLabels {
  return LESSON_LABELS[code];
}
