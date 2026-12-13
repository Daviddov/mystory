/**
 * What the /learn screens say, in the language the learner reads the app in.
 *
 * WHY THIS FILE EXISTS. /learn was written in Hebrew literals, from the
 * heading down to "4 מילים חדשות" on every card. The lesson shell had already
 * been made language-neutral and the chooser offers English and Arabic
 * interfaces, so a learner could choose English, land on the shelf — which is
 * where the navigation sends them — and find a screen they cannot read. The
 * same three-table arrangement as `src/components/lesson/labels.ts`; adding a
 * fourth language to `src/lib/lang` stops this file compiling until it is
 * written here too.
 *
 * ONE INTERFACE PER SCREEN, three tables under it, one lookup beside them:
 *
 *   `ShelfLabels`     /learn and /learn/review      `shelfLabelsFor`
 *   `PlacementLabels` /learn/placement              `placementLabelsFor`
 *   `PreTeachLabels`  /learn/preteach/[slug]        `preTeachLabelsFor`
 *   `ReviewLabels`    the review session itself     `reviewLabelsFor`
 *   `ChooserLabels`   /learn/language's tab title   `chooserLabelsFor`
 *
 * `ReviewLabels` and `ChooserLabels` close the last two gaps. The review
 * SCREEN was made neutral through `ShelfLabels` while the component inside it
 * stayed a Hebrew island — about twenty literals and a hard-coded `lang="he"`
 * on the sentence — and the chooser, the one screen a learner reaches BEFORE
 * the app knows their language, still carried a fixed Hebrew tab title. Each
 * interface says why it is its own, below.
 *
 * The last two were added for the same reason as the first and later than they
 * should have been: /learn/placement is the FIRST screen after the chooser, so
 * a learner who picked English or Arabic was sent straight from choosing their
 * language to a screen written entirely in Hebrew — and from there to a Hebrew
 * pre-teach lesson. They are separate interfaces rather than one wide one
 * because a key that only one screen can use has no business compiling into
 * the other two tables.
 *
 * NOT HERE: a book's title, its summary, a word of the corpus, a meaning, or a
 * sentence out of a book. Those are content, they arrive from the database or
 * as props, and they are in whatever language the book is written in. Where a
 * title has to appear inside a sentence it is an ARGUMENT to a function here,
 * never a string in one.
 *
 * ANYTHING WITH A NUMBER IN IT IS A FUNCTION, and it formats the number in its
 * own language: `toLocaleString("he-IL")`, `("ar")`, `("en")`.
 *
 * THAT LAST ONE NO LONGER DOES WHAT THIS FILE USED TO SAY IT DID. It claimed
 * Arabic gets Arabic-Indic digits; measured on Node 22 / ICU 78,
 * `(3).toLocaleString("ar")` returns a Latin `3`, because recent CLDR made
 * `latn` the default numbering system for plain `ar`. `("ar-EG")` and
 * `("ar-u-nu-arab")` still return `٣`.
 *
 * The code is LEFT AS IT IS and only this note changed, because which digits
 * belong on the screen is a decision and not a bug: Arabic-Indic digits are
 * the norm in Egypt and the Gulf, and Latin digits are ordinary in the
 * Levant — which is the variety this product teaches. So the new default is
 * at least defensible here, and quietly pinning `ar-u-nu-arab` to restore the
 * old behaviour would be answering a question nobody asked. If Arabic-Indic
 * is wanted, that is a one-word change in every `("ar")` in this file and in
 * src/components/lesson/labels.ts, and it should be made on purpose.
 *
 * The one judgement in it is `libraryTitle`/`libraryBody`: what the shelf says
 * when the library cannot be read at all. It says that we could not read it,
 * not that there are no books, because those are different facts and only one
 * of them is true.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { AgeGroup, HelpLanguage, NikudLevel } from "@learn/lib/types";
import type { PlacementBandId } from "./types";

export interface ShelfLabels {
  title: string;
  /** "12 books are ready to read now, out of 505 in the library." */
  ledeReady: (ready: number, total: number) => string;
  ledeNone: (total: number) => string;
  vocabEstimate: (known: number) => string;
  note: (percent: number) => string;

  readyTitle: string;
  readyLede: string;
  soonTitle: string;
  soonLede: (max: number) => string;
  laterTitle: string;
  laterLede: string;
  emptyShelf: string;
  andMore: (hidden: number) => string;

  newWords: (count: number) => string;
  ages: (group: AgeGroup) => string;
  minutes: (minutes: number) => string;
  knownPercent: (percent: number) => string;
  knownPercentSpoken: (percent: number) => string;

  startReading: string;
  startReadingOn: (title: string) => string;
  learnWords: (count: number) => string;
  learnWordsBefore: (title: string) => string;
  notReadyYet: string;
  /** A link that opens a not-ready book anyway, with the reader's help. */
  readWithHelp: string;

  moreActions: string;
  redoPlacement: string;
  toReview: string;

  /** The library itself could not be read. Not "there are no books". */
  libraryTitle: string;
  libraryBody: string;

  /** The review screen's honest empty states. */
  reviewNoneTitle: string;
  reviewNoneBody: string;
  reviewWaitingTitle: string;
  reviewWaitingBody: (due: number) => string;
  toShelf: string;
}

const HE: ShelfLabels = {
  title: "הספרים שלי",
  ledeReady: (ready, total) =>
    `${ready.toLocaleString("he-IL")} ספרים מוכנים לקריאה עכשיו, מתוך ${total.toLocaleString("he-IL")} בספרייה.`,
  ledeNone: (total) =>
    `אין כרגע ספר שנקרא בלי הכנה, מתוך ${total.toLocaleString("he-IL")} בספרייה. מתחילים במילים.`,
  vocabEstimate: (known) => `הערכת אוצר המילים שלכם: ${known.toLocaleString("he-IL")} מילים.`,
  note: (percent) =>
    `ספר נחשב מוכן כשאתם מכירים לפחות ${percent.toLocaleString("he-IL")}% מהמילים שבו. ספרי תמונות אינם ספרי לימוד מדורגים, ולכן כמעט תמיד לומדים קודם קומץ מילים — זה החלק שפותח את הספר, לא עוד שלב.`,

  readyTitle: "מוכן לקריאה",
  readyLede: "בספרים האלה אתם מכירים את כל המילים שצריך.",
  soonTitle: "כמה מילים ואפשר",
  soonLede: (max) => `עד ${max.toLocaleString("he-IL")} מילים חדשות לפני הקריאה.`,
  laterTitle: "בהמשך",
  laterLede:
    "ספרים שדורשים יותר מדי מילים חדשות כרגע. הם ייפתחו מעצמם כשאוצר המילים יגדל.",
  emptyShelf: "אין כאן ספרים כרגע.",
  andMore: (hidden) => `ועוד ${hidden.toLocaleString("he-IL")} ספרים.`,

  newWords: (count) =>
    count === 0
      ? "אין מילים חדשות"
      : count === 1
        ? "מילה חדשה אחת"
        : `${count.toLocaleString("he-IL")} מילים חדשות`,
  ages: (group) => `גילאים ${group}`,
  minutes: (minutes) => `${minutes.toLocaleString("he-IL")} דקות קריאה`,
  knownPercent: (percent) => `${percent.toLocaleString("he-IL")}% מהמילים מוכרות`,
  knownPercentSpoken: (percent) =>
    `אתם מכירים ${percent.toLocaleString("he-IL")} אחוז מהמילים בספר`,

  startReading: "להתחיל לקרוא",
  startReadingOn: (title) => ` את ${title}`,
  learnWords: (count) => `ללמוד ${count.toLocaleString("he-IL")} מילים`,
  learnWordsBefore: (title) => ` לפני ${title}`,
  notReadyYet: "עוד לא מוכן",
  readWithHelp: "לקרוא עם עזרה",

  moreActions: "פעולות נוספות",
  redoPlacement: "לחזור על בדיקת המילים",
  toReview: "לחזרה על מילים",

  libraryTitle: "לא הצלחנו להגיע לספרייה",
  libraryBody:
    "הספרים לא נטענו כרגע, ולכן אין מה להציג כאן. זאת תקלה אצלנו — המילים שלמדתם נשמרו, והמדף יחזור כשהחיבור יחזור.",

  reviewNoneTitle: "אין מילים לחזרה כרגע",
  reviewNoneBody:
    "חזרה מרווחת עובדת דווקא כשהיא לא יומית. המילים יחזרו מעצמן כשיגיע הזמן שלהן.",
  reviewWaitingTitle: "המילים מחכות לסיפור",
  reviewWaitingBody: (due) =>
    `${due.toLocaleString("he-IL")} מילים מוכנות לחזרה, אבל אף אחת מהן לא מופיעה בספר שכבר קראתם. קראו עוד ספר אחד והן יחזרו עם המשפט שבו פגשתם אותן.`,
  toShelf: "למדף הספרים",
};

const AR: ShelfLabels = {
  title: "كتبي",
  ledeReady: (ready, total) =>
    `${ready.toLocaleString("ar")} كتب جاهزة للقراءة الآن، من أصل ${total.toLocaleString("ar")} في المكتبة.`,
  ledeNone: (total) =>
    `لا يوجد الآن كتاب يُقرأ بلا تحضير، من أصل ${total.toLocaleString("ar")} في المكتبة. نبدأ بالكلمات.`,
  vocabEstimate: (known) => `تقدير مفرداتك: ${known.toLocaleString("ar")} كلمة.`,
  note: (percent) =>
    `يُعدّ الكتاب جاهزًا حين تعرف ${percent.toLocaleString("ar")}% من كلماته على الأقلّ. كتب الصور ليست كتبًا متدرّجة، ولذلك نتعلّم أوّلًا حفنة كلمات — وهذا ما يفتح الكتاب، لا مرحلة إضافيّة.`,

  readyTitle: "جاهز للقراءة",
  readyLede: "في هذه الكتب تعرف كلّ الكلمات اللازمة.",
  soonTitle: "بضع كلمات ويمكن",
  soonLede: (max) => `حتّى ${max.toLocaleString("ar")} كلمات جديدة قبل القراءة.`,
  laterTitle: "لاحقًا",
  laterLede:
    "كتب تحتاج كلمات جديدة أكثر ممّا يلزم الآن. ستُفتح وحدها حين تكبر مفرداتك.",
  emptyShelf: "لا كتب هنا الآن.",
  andMore: (hidden) => `و${hidden.toLocaleString("ar")} كتبًا أخرى.`,

  newWords: (count) =>
    count === 0
      ? "لا كلمات جديدة"
      : count === 1
        ? "كلمة جديدة واحدة"
        : `${count.toLocaleString("ar")} كلمات جديدة`,
  ages: (group) => `الأعمار ${group}`,
  minutes: (minutes) => `${minutes.toLocaleString("ar")} دقائق قراءة`,
  knownPercent: (percent) => `${percent.toLocaleString("ar")}% من الكلمات معروفة`,
  knownPercentSpoken: (percent) =>
    `تعرف ${percent.toLocaleString("ar")} بالمئة من كلمات الكتاب`,

  startReading: "لنبدأ القراءة",
  startReadingOn: (title) => ` ${title}`,
  learnWords: (count) => `تعلّم ${count.toLocaleString("ar")} كلمات`,
  learnWordsBefore: (title) => ` قبل ${title}`,
  notReadyYet: "ليس جاهزًا بعد",
  readWithHelp: "القراءة مع مساعدة",

  moreActions: "إجراءات أخرى",
  redoPlacement: "إعادة فحص الكلمات",
  toReview: "إلى مراجعة الكلمات",

  libraryTitle: "لم نصل إلى المكتبة",
  libraryBody:
    "لم تُحمّل الكتب الآن، فلا شيء نعرضه هنا. هذا خلل عندنا — ما تعلّمته محفوظ، ويعود الرفّ حين يعود الاتّصال.",

  reviewNoneTitle: "لا كلمات للمراجعة الآن",
  reviewNoneBody:
    "المراجعة المتباعدة تنفع تحديدًا حين لا تكون يوميّة. ستعود الكلمات وحدها حين يحين وقتها.",
  reviewWaitingTitle: "الكلمات تنتظر قصّة",
  reviewWaitingBody: (due) =>
    `${due.toLocaleString("ar")} كلمات جاهزة للمراجعة، لكن لا واحدة منها تظهر في كتاب قرأته. اقرأ كتابًا آخر وتعود مع الجملة التي قابلتها فيها.`,
  toShelf: "إلى رفّ الكتب",
};

const EN: ShelfLabels = {
  title: "My books",
  ledeReady: (ready, total) =>
    `${ready.toLocaleString("en")} books are ready to read now, out of ${total.toLocaleString("en")} in the library.`,
  ledeNone: (total) =>
    `No book can be read without preparation just now, out of ${total.toLocaleString("en")} in the library. We start with the words.`,
  vocabEstimate: (known) =>
    `Your vocabulary is estimated at ${known.toLocaleString("en")} words.`,
  note: (percent) =>
    `A book counts as ready when you know at least ${percent.toLocaleString("en")}% of the words in it. Picture books are not graded readers, so there are nearly always a handful of words to learn first — that is the part that opens the book, not another level.`,

  readyTitle: "Ready to read",
  readyLede: "In these books you know every word you need.",
  soonTitle: "A few words away",
  soonLede: (max) => `Up to ${max.toLocaleString("en")} new words before reading.`,
  laterTitle: "Later on",
  laterLede:
    "Books that need too many new words right now. They open by themselves as your vocabulary grows.",
  emptyShelf: "No books here just now.",
  andMore: (hidden) => `And ${hidden.toLocaleString("en")} more books.`,

  newWords: (count) =>
    count === 0
      ? "No new words"
      : count === 1
        ? "One new word"
        : `${count.toLocaleString("en")} new words`,
  ages: (group) => `Ages ${group}`,
  minutes: (minutes) => `${minutes.toLocaleString("en")} minutes to read`,
  knownPercent: (percent) => `${percent.toLocaleString("en")}% of the words known`,
  knownPercentSpoken: (percent) =>
    `You know ${percent.toLocaleString("en")} percent of the words in this book`,

  startReading: "Start reading",
  startReadingOn: (title) => ` ${title}`,
  learnWords: (count) => `Learn ${count.toLocaleString("en")} words`,
  learnWordsBefore: (title) => ` before ${title}`,
  notReadyYet: "Not ready yet",
  readWithHelp: "Read with help",

  moreActions: "Other things to do",
  redoPlacement: "Check my words again",
  toReview: "Review words",

  libraryTitle: "We could not reach the library",
  libraryBody:
    "The books did not load just now, so there is nothing to show here. That is a fault at our end — the words you have learned are safe, and the shelf comes back when the connection does.",

  reviewNoneTitle: "No words are due just now",
  reviewNoneBody:
    "Spaced review works precisely because it is not daily. The words come back by themselves when their time comes.",
  reviewWaitingTitle: "The words are waiting for a story",
  reviewWaitingBody: (due) =>
    `${due.toLocaleString("en")} words are due, but none of them appears in a book you have read. Read one more book and they come back inside the sentence you met them in.`,
  toShelf: "To the bookshelf",
};

export const SHELF_LABELS: Readonly<Record<LanguageCode, ShelfLabels>> = { he: HE, ar: AR, en: EN };

export function shelfLabelsFor(code: LanguageCode): ShelfLabels {
  return SHELF_LABELS[code];
}

// --------------------------------------------------------------------------
// /learn/placement — the 40-item self-report.
// --------------------------------------------------------------------------

/**
 * Everything the placement screen says.
 *
 * THE TONE IS PART OF THE SPECIFICATION. The Hebrew is deliberately plain and
 * reassuring — "this is not a test; there is no right and wrong here" — because
 * the screen is about to show a learner a list of words they may not know, and
 * a learner who reads it as an exam under-reports and gets a shelf that is too
 * easy. The Arabic and the English say the same thing in the same register and
 * at the same length; neither is a literal gloss of the Hebrew.
 *
 * `nikud` and `nikudHint` name the THREE LEVELS `NikudLevel` already has, and
 * nothing else: full, partial, none. Arabic calls the marks tashkīl and English
 * has no word of its own for them, so it says "vowel marks" — the same three
 * levels, not three new categories.
 */
export interface PlacementLabels {
  /** The tab title and the description under it. */
  metaTitle: string;
  metaDescription: string;

  title: string;
  lede: (total: number) => string;
  /** One sentence in two pieces: the bold opening, then the rest of it. */
  noteLead: string;
  noteBody: string;

  /** The five frequency bands, in the order `BANDS` declares them. */
  band: Readonly<Record<PlacementBandId, string>>;

  step: (step: number, total: number) => string;
  /** Appended to `step` on a word step only: " · up to 40 words in all". */
  stepCap: (maxItems: number) => string;

  wordsLegend: string;
  /** Screen-reader-only state of one checkbox. */
  marked: string;
  notMarked: string;

  nikudLegend: string;
  nikud: Readonly<Record<NikudLevel, string>>;
  nikudHint: Readonly<Record<NikudLevel, string>>;
  nikudNote: string;

  helpLegend: string;
  /** The two help languages, as this interface language writes them. */
  helpLanguage: Readonly<Record<HelpLanguage, string>>;

  summaryHead: string;
  /**
   * The estimate, shown large, and the sentence that follows it. Two keys for
   * one line, as `startReading`/`startReadingOn` above: the number carries its
   * own class and the three languages all lead with it.
   */
  count: (n: number) => string;
  summaryBoundary: string;
  summaryBody: (claimed: number, asked: number) => string;
  /** Nothing was ticked. Said as a starting point, not as a failure. */
  summaryNone: string;

  saveFailed: string;
  back: string;
  next: string;
  saving: string;
  finish: string;
}

const PLACEMENT_HE: PlacementLabels = {
  metaTitle: "בדיקת מילים — לומדים לקרוא",
  metaDescription: "בדיקה קצרה שמראה מאיפה כדאי להתחיל לקרוא.",

  title: "בדיקת מילים",
  lede: (total) =>
    `${total.toLocaleString("he-IL")} מילים, מהנפוצות ביותר בספרייה אל הנדירות. סמנו את המילים שאתם מכירים — ומזה נדע באיזה ספר כדאי להתחיל.`,
  noteLead: "זה לא מבחן.",
  noteBody:
    "אין כאן נכון ולא נכון, אף אחד לא בודק אותכם ואין ציון. אתם מדווחים בעצמכם מה אתם מכירים, ואפשר לשנות ולחזור על הבדיקה מתי שתרצו. אם אתם לא בטוחים לגבי מילה — אל תסמנו אותה; מילה שלא סומנה תלמד לפני הספר, וזה כל ההבדל.",

  band: {
    commonest: "המילים הנפוצות ביותר",
    veryCommon: "מילים נפוצות מאוד",
    common: "מילים נפוצות",
    middling: "מילים בינוניות",
    rarer: "מילים נדירות יותר",
  },

  step: (step, total) =>
    `שלב ${step.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")}`,
  stepCap: (maxItems) => ` · עד ${maxItems.toLocaleString("he-IL")} מילים בסך הכול`,

  wordsLegend: "אילו מהמילים האלה אתם מכירים?",
  marked: "מסומן כמוכר",
  notMarked: "לא מסומן",

  nikudLegend: "איך נוח לכם לראות את הטקסט?",
  nikud: { full: "ניקוד מלא", partial: "ניקוד חלקי", none: "בלי ניקוד" },
  nikudHint: {
    full: "כל המילים מנוקדות",
    partial: "רק מילים חדשות או קשות",
    none: "טקסט רגיל",
  },
  nikudNote: "אפשר לשנות את זה בכל רגע בזמן הקריאה.",

  helpLegend: "באיזו שפה להציג תרגום לעזרה?",
  helpLanguage: { en: "אנגלית", ar: "ערבית" },

  summaryHead: "מה יצא מהבדיקה",
  count: (n) => n.toLocaleString("he-IL"),
  summaryBoundary: "מילים מהספרייה נחשבות מוכרות לכם, לפי מה שסימנתם.",
  summaryBody: (claimed, asked) =>
    `סימנתם ${claimed.toLocaleString("he-IL")} מתוך ${asked.toLocaleString("he-IL")} המילים שהוצגו. ההערכה נשענת על דיווח עצמי, ולכן היא נקודת פתיחה בלבד: כל מילה כאן נשמרת ברמת היכרות התחלתית, ואם היא לא באמת מוכרת — היא תחזור לתרגול וההערכה תתעדכן.`,
  summaryNone:
    "לא סימנתם מילים, ולכן נתחיל מההתחלה: הספרים הראשונים ילוו בשיעור מילים לפני הקריאה.",

  saveFailed: "השמירה לא הצליחה. אפשר לנסות שוב — התשובות שלכם עדיין כאן.",
  back: "חזרה",
  next: "המשך",
  saving: "שומר…",
  finish: "שמירה ומעבר לספרים",
};

const PLACEMENT_AR: PlacementLabels = {
  metaTitle: "فحص الكلمات — نتعلّم القراءة",
  metaDescription: "فحص قصير يبيّن من أين يحسن أن تبدأ القراءة.",

  title: "فحص الكلمات",
  lede: (total) =>
    `${total.toLocaleString("ar")} كلمة، من أكثرها شيوعًا في المكتبة إلى أندرها. أشّر على الكلمات التي تعرفها — ومنها نعرف بأيّ كتاب يحسن أن تبدأ.`,
  noteLead: "هذا ليس اختبارًا.",
  noteBody:
    "لا صواب هنا ولا خطأ، ولا أحد يفحصك، ولا علامة. أنت من يخبرنا بما تعرفه، ويمكنك التغيير وإعادة الفحص متى شئت. وإن لم تكن واثقًا من كلمة فلا تؤشّر عليها؛ الكلمة غير المؤشّرة نتعلّمها قبل الكتاب، وهذا كلّ الفرق.",

  band: {
    commonest: "أكثر الكلمات شيوعًا",
    veryCommon: "كلمات شائعة جدًّا",
    common: "كلمات شائعة",
    middling: "كلمات متوسّطة الشيوع",
    rarer: "كلمات أندر",
  },

  step: (step, total) => `الخطوة ${step.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,
  stepCap: (maxItems) => ` · حتّى ${maxItems.toLocaleString("ar")} كلمة في المجموع`,

  wordsLegend: "أيّ هذه الكلمات تعرفها؟",
  marked: "مؤشَّرة كمعروفة",
  notMarked: "غير مؤشَّرة",

  nikudLegend: "كيف يناسبك أن ترى النصّ؟",
  nikud: { full: "تشكيل كامل", partial: "تشكيل جزئيّ", none: "بلا تشكيل" },
  nikudHint: {
    full: "كلّ الكلمات مشكّلة",
    partial: "الكلمات الجديدة أو الصعبة فقط",
    none: "نصّ عاديّ",
  },
  nikudNote: "يمكنك تغيير هذا في أيّ لحظة أثناء القراءة.",

  helpLegend: "بأيّ لغة نعرض الترجمة للمساعدة؟",
  helpLanguage: { en: "الإنجليزية", ar: "العربية" },

  summaryHead: "ما خرج من الفحص",
  count: (n) => n.toLocaleString("ar"),
  summaryBoundary: "كلمة من المكتبة تُعدّ معروفة لك، بحسب ما أشّرت عليه.",
  summaryBody: (claimed, asked) =>
    `أشّرت على ${claimed.toLocaleString("ar")} من ${asked.toLocaleString("ar")} كلمة عُرضت عليك. التقدير مبنيّ على ما أخبرتنا به، فهو نقطة بداية لا أكثر: كلّ كلمة هنا تُحفظ بمستوى معرفة أوّليّ، وإن لم تكن معروفة فعلًا فستعود إلى التمرين ويُحدَّث التقدير.`,
  summaryNone:
    "لم تؤشّر على أيّ كلمة، فنبدأ من البداية: الكتب الأولى يرافقها درس كلمات قبل القراءة.",

  saveFailed: "لم ينجح الحفظ. جرّب مرّة أخرى — أجوبتك ما زالت هنا.",
  back: "رجوع",
  next: "متابعة",
  saving: "نحفظ…",
  finish: "الحفظ والانتقال إلى الكتب",
};

const PLACEMENT_EN: PlacementLabels = {
  metaTitle: "Word check — Learning to read",
  metaDescription: "A short check that shows where to start reading.",

  title: "Word check",
  lede: (total) =>
    `${total.toLocaleString("en")} words, from the commonest in the library to the rarest. Tick the ones you know — and from that we know which book to start with.`,
  noteLead: "This is not a test.",
  noteBody:
    "There is no right and wrong here, nobody is marking you and there is no score. You are the one telling us what you know, and you can change it or take the check again whenever you like. If you are not sure about a word, leave it unticked; an unticked word is taught before the book, and that is the whole difference.",

  band: {
    commonest: "The commonest words",
    veryCommon: "Very common words",
    common: "Common words",
    middling: "Middling words",
    rarer: "Rarer words",
  },

  step: (step, total) => `Step ${step.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  stepCap: (maxItems) => ` · up to ${maxItems.toLocaleString("en")} words in all`,

  wordsLegend: "Which of these words do you know?",
  marked: "ticked as known",
  notMarked: "not ticked",

  nikudLegend: "How do you like the text to look?",
  nikud: { full: "Full vowel marks", partial: "Partial vowel marks", none: "No vowel marks" },
  nikudHint: {
    full: "Every word is marked",
    partial: "Only new or hard words",
    none: "Plain text",
  },
  nikudNote: "You can change this at any moment while you read.",

  helpLegend: "Which language for the help translation?",
  helpLanguage: { en: "English", ar: "Arabic" },

  summaryHead: "What the check found",
  count: (n) => n.toLocaleString("en"),
  summaryBoundary: "words from the library count as known for you, by what you ticked.",
  summaryBody: (claimed, asked) =>
    `You ticked ${claimed.toLocaleString("en")} of the ${asked.toLocaleString("en")} words shown. The estimate rests on what you told us, so it is only a starting point: every word here is kept at a first-acquaintance level, and a word you do not really know comes back to practice and the estimate follows it.`,
  summaryNone:
    "You ticked no words, so we start at the beginning: the first books come with a word lesson before the reading.",

  saveFailed: "The save did not go through. You can try again — your answers are still here.",
  back: "Back",
  next: "Continue",
  saving: "Saving…",
  finish: "Save and go to the books",
};

export const PLACEMENT_LABELS: Readonly<Record<LanguageCode, PlacementLabels>> = {
  he: PLACEMENT_HE,
  ar: PLACEMENT_AR,
  en: PLACEMENT_EN,
};

export function placementLabelsFor(code: LanguageCode): PlacementLabels {
  return PLACEMENT_LABELS[code];
}

// --------------------------------------------------------------------------
// /learn/preteach/[slug] — the short lesson that opens a book.
// --------------------------------------------------------------------------

/**
 * Everything the pre-teach screen says.
 *
 * NOT HERE, and this matters more on this screen than on the shelf: the word
 * being taught, its pointed spelling, its meaning, the sentence it was found
 * in, the book's title. All of those are the lesson itself. They arrive as
 * props, in the language of the book, and `beforeBook` and `lessonLabel` are
 * the only places a title is allowed in — as an argument, never as a string.
 *
 * The three refusals (`notAnalysed`, `tooMany`, `nothingNew`) are the point of
 * the screen as much as the cards are: a book that cannot be pre-taught says so
 * in the learner's own language and says why, with the two numbers that decided
 * it, rather than offering ten cards that hide thirty unknown words.
 */
export interface PreTeachLabels {
  /** "Before “The Cat in the Hat”" — the heading and the tab title. */
  beforeBook: (title: string) => string;
  lede: string;

  /** The book has no word list at all. */
  notAnalysed: string;
  /** More new words than one lesson may teach, with the ceiling named. */
  tooMany: (needed: number, max: number) => string;
  coverageNow: (percent: number, min: number) => string;
  /** Nothing to pre-teach: the book is simply open. */
  nothingNew: string;

  lessonLabel: (title: string) => string;
  wordOf: (index: number, total: number) => string;

  previousWord: string;
  nextWord: string;
  startReading: string;
  finishing: string;
  showAll: string;
  hideAll: string;
  allWordsHead: string;
  saveFailed: string;

  /** Inside one card. */
  plainSpelling: string;
  meaningFromContext: string;
  page: (n: number) => string;
  noSentence: string;

  moreActions: string;
  toShelf: string;
  toShelfWithout: string;
}

const PRETEACH_HE: PreTeachLabels = {
  beforeBook: (title) => `לפני ”${title}“`,
  lede:
    "כמה מילים שיופיעו בספר. כל מילה מוצגת כמו שהיא כתובה בו, ובתוך המשפט שהיא נמצאת בו.",

  notAnalysed: "הספר הזה עדיין לא נותח, ולכן אין לנו רשימת מילים בשבילו.",
  tooMany: (needed, max) =>
    `הספר הזה דורש ${needed.toLocaleString("he-IL")} מילים חדשות — יותר ממה ששיעור אחד יכול ללמד (${max.toLocaleString("he-IL")} מילים). הוא פשוט עוד לא מוכן. כמה ספרים אחרים יוסיפו בדיוק את המילים שחסרות כאן, והוא ייפתח מעצמו.`,
  coverageNow: (percent, min) =>
    `כרגע אתם מכירים ${percent.toLocaleString("he-IL")}% מהמילים בספר, וצריך לפחות ${min.toLocaleString("he-IL")}%.`,
  nothingNew: "אין כאן מילים חדשות ללמוד — אתם מכירים את כל מה שצריך בספר הזה.",

  lessonLabel: (title) => `שיעור מילים לפני ${title}`,
  wordOf: (index, total) =>
    `מילה ${index.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")}`,

  previousWord: "המילה הקודמת",
  nextWord: "המילה הבאה",
  startReading: "להתחיל לקרוא",
  finishing: "רגע…",
  showAll: "לראות את כל המילים",
  hideAll: "להסתיר את כל המילים",
  allWordsHead: "כל המילים בשיעור",
  saveFailed: "לא הצלחנו לשמור את השיעור. אפשר לנסות שוב.",

  plainSpelling: "בכתיב רגיל:",
  meaningFromContext: "המשמעות מתוך ההקשר — כך המילה מופיעה בספר:",
  page: (n) => `עמוד ${n.toLocaleString("he-IL")} בספר`,
  noSentence: "המילה מופיעה בספר בצורה אחרת, ולכן אין כאן משפט לדוגמה.",

  moreActions: "פעולות נוספות",
  toShelf: "חזרה לספרים",
  toShelfWithout: "חזרה לספרים בלי להתחיל",
};

const PRETEACH_AR: PreTeachLabels = {
  beforeBook: (title) => `قبل «${title}»`,
  lede:
    "بضع كلمات ستظهر في الكتاب. كلّ كلمة تُعرض كما هي مكتوبة فيه، وداخل الجملة التي ترد فيها.",

  notAnalysed: "هذا الكتاب لم يُحلَّل بعد، فليست عندنا قائمة كلمات له.",
  tooMany: (needed, max) =>
    `هذا الكتاب يحتاج ${needed.toLocaleString("ar")} كلمة جديدة — أكثر ممّا يعلّمه درس واحد (${max.toLocaleString("ar")} كلمة). هو ببساطة ليس جاهزًا بعد. بضعة كتب أخرى تضيف الكلمات الناقصة هنا بالضبط، وسيُفتح وحده.`,
  coverageNow: (percent, min) =>
    `تعرف الآن ${percent.toLocaleString("ar")}% من كلمات الكتاب، والمطلوب ${min.toLocaleString("ar")}% على الأقلّ.`,
  nothingNew: "لا كلمات جديدة لتتعلّمها هنا — تعرف كلّ ما يلزم في هذا الكتاب.",

  lessonLabel: (title) => `درس كلمات قبل ${title}`,
  wordOf: (index, total) => `كلمة ${index.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,

  previousWord: "الكلمة السابقة",
  nextWord: "الكلمة التالية",
  startReading: "لنبدأ القراءة",
  finishing: "لحظة…",
  showAll: "عرض كلّ الكلمات",
  hideAll: "إخفاء كلّ الكلمات",
  allWordsHead: "كلّ كلمات الدرس",
  saveFailed: "لم نتمكّن من حفظ الدرس. يمكنك المحاولة مرّة أخرى.",

  plainSpelling: "بالكتابة العاديّة:",
  meaningFromContext: "المعنى من السياق — هكذا ترد الكلمة في الكتاب:",
  page: (n) => `صفحة ${n.toLocaleString("ar")} في الكتاب`,
  noSentence: "ترد الكلمة في الكتاب بصورة أخرى، فلا جملة مثال هنا.",

  moreActions: "إجراءات أخرى",
  toShelf: "العودة إلى الكتب",
  toShelfWithout: "العودة إلى الكتب بلا بدء القراءة",
};

const PRETEACH_EN: PreTeachLabels = {
  beforeBook: (title) => `Before “${title}”`,
  lede:
    "A few words that come up in the book. Each is shown as the book spells it, inside the sentence it sits in.",

  notAnalysed: "This book has not been analysed yet, so we have no word list for it.",
  tooMany: (needed, max) =>
    `This book needs ${needed.toLocaleString("en")} new words — more than one lesson may teach (${max.toLocaleString("en")} words). It is simply not ready yet. A few other books add exactly the words missing here, and it opens by itself.`,
  coverageNow: (percent, min) =>
    `You know ${percent.toLocaleString("en")}% of the words in this book, and at least ${min.toLocaleString("en")}% is needed.`,
  nothingNew: "There are no new words to learn here — you know everything this book needs.",

  lessonLabel: (title) => `Word lesson before ${title}`,
  wordOf: (index, total) =>
    `Word ${index.toLocaleString("en")} of ${total.toLocaleString("en")}`,

  previousWord: "The word before",
  nextWord: "The next word",
  startReading: "Start reading",
  finishing: "One moment…",
  showAll: "Show all the words",
  hideAll: "Hide all the words",
  allWordsHead: "Every word in the lesson",
  saveFailed: "We could not save the lesson. You can try again.",

  plainSpelling: "In plain spelling:",
  meaningFromContext: "The meaning from context — this is how the book uses the word:",
  page: (n) => `Page ${n.toLocaleString("en")} of the book`,
  noSentence: "The book uses another form of this word, so there is no example sentence.",

  moreActions: "Other things to do",
  toShelf: "Back to the books",
  toShelfWithout: "Back to the books without starting",
};

export const PRETEACH_LABELS: Readonly<Record<LanguageCode, PreTeachLabels>> = {
  he: PRETEACH_HE,
  ar: PRETEACH_AR,
  en: PRETEACH_EN,
};

export function preTeachLabelsFor(code: LanguageCode): PreTeachLabels {
  return PRETEACH_LABELS[code];
}

// --------------------------------------------------------------------------
// /learn/review — the session itself, inside `Review`.
// --------------------------------------------------------------------------

/**
 * Everything the review session says.
 *
 * WHY IT IS NOT PART OF `ShelfLabels`, which already carries this screen's
 * empty states. Those four keys answer a question about the SHELF — nothing is
 * due, or nothing due appears in a book that has been read — and they are said
 * by the page, next to a link back to the shelf. Everything here is said by
 * `Review` while a session is running: a grade, a reveal, a counter. The shelf
 * can no more use "I knew it" than the session can use "to the bookshelf", so
 * they are two interfaces, for the reason the three above are.
 *
 * `Review` is a CLIENT component and takes a language CODE, looking this table
 * up itself — see `src/components/lesson/AudioButton.tsx` for why: the values
 * below are functions, and a function cannot cross the server boundary.
 *
 * NOT HERE: the sentence, the word, its pointed spelling, its base form, the
 * title of the book it came from. Those are the review. They arrive as props,
 * in the language of the book, and `source` takes the title as an ARGUMENT.
 *
 * `movedUpCount`/`movedUpBody` are one sentence in two keys, as the shelf's
 * `startReading`/`startReadingOn` are: the number is shown large on its own
 * line and the three languages all lead with it. It is the only number the
 * session ever shows — no streak, no score, no accuracy — because how many
 * words moved up and how many come back is the whole measured outcome.
 */
export interface ReviewLabels {
  /** The accessible name of the session, and of the summary that closes it. */
  sessionLabel: string;
  summaryLabel: string;

  wordOf: (index: number, total: number) => string;
  /** Appended to `wordOf`: " · 3 words are waiting for a sentence". */
  waitingForSentence: (skipped: number) => string;

  /** Where the word is blanked out of the sentence. Screen readers only. */
  missingWord: string;
  /** 'From “Green Eggs and Ham”, page 4 — a book you have already read'. */
  source: (title: string, page: number) => string;
  /** Said only where the form in the sentence is not the word that is due. */
  baseForm: string;

  listen: string;
  reveal: string;
  knewIt: string;
  didNotKnow: string;
  stopAndSave: string;
  saveFailed: string;

  doneTitle: string;
  movedUpCount: (up: number) => string;
  movedUpBody: (back: number) => string;
  doneNote: string;
}

const REVIEW_HE: ReviewLabels = {
  sessionLabel: "תרגול מילים",
  summaryLabel: "סיכום התרגול",

  wordOf: (index, total) =>
    `מילה ${index.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")}`,
  waitingForSentence: (skipped) =>
    ` · ${skipped.toLocaleString("he-IL")} מילים מחכות למשפט מספר שתקראו`,

  missingWord: "המילה החסרה",
  source: (title, page) =>
    `מתוך ”${title}“, עמוד ${page.toLocaleString("he-IL")} — ספר שכבר קראתם`,
  baseForm: "צורת היסוד:",

  listen: "לשמוע את המילה",
  reveal: "לגלות את המילה",
  knewIt: "ידעתי",
  didNotKnow: "לא ידעתי",
  stopAndSave: "לעצור כאן ולשמור",
  saveFailed: "התרגול לא נשמר. אפשר לנסות שוב.",

  doneTitle: "סיימנו",
  movedUpCount: (up) => up.toLocaleString("he-IL"),
  movedUpBody: (back) => `מילים התקדמו, ${back.toLocaleString("he-IL")} יחזרו שוב.`,
  doneNote: "מועדי החזרה נקבעים לפי מה שזכרתם. אין צורך לחזור לכאן היום.",
};

const REVIEW_AR: ReviewLabels = {
  sessionLabel: "مراجعة الكلمات",
  summaryLabel: "خلاصة المراجعة",

  wordOf: (index, total) => `كلمة ${index.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,
  waitingForSentence: (skipped) =>
    ` · ${skipped.toLocaleString("ar")} كلمات تنتظر جملة من كتابك القادم`,

  missingWord: "الكلمة الناقصة",
  source: (title, page) =>
    `من «${title}»، صفحة ${page.toLocaleString("ar")} — كتاب قرأته`,
  baseForm: "الصيغة الأساسيّة:",

  listen: "سماع الكلمة",
  reveal: "كشف الكلمة",
  knewIt: "عرفتها",
  didNotKnow: "لم أعرفها",
  stopAndSave: "التوقّف هنا والحفظ",
  saveFailed: "لم تُحفظ المراجعة. يمكنك المحاولة مرّة أخرى.",

  doneTitle: "انتهينا",
  movedUpCount: (up) => up.toLocaleString("ar"),
  movedUpBody: (back) => `كلمات تقدّمت، و${back.toLocaleString("ar")} تعود مرّة أخرى.`,
  doneNote: "مواعيد المراجعة تُحدَّد بحسب ما تذكّرته. لا حاجة إلى العودة إلى هنا اليوم.",
};

const REVIEW_EN: ReviewLabels = {
  sessionLabel: "Reviewing words",
  summaryLabel: "How the review went",

  wordOf: (index, total) =>
    `Word ${index.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  waitingForSentence: (skipped) =>
    ` · ${skipped.toLocaleString("en")} words are waiting for a sentence from your next book`,

  missingWord: "the missing word",
  source: (title, page) =>
    `From “${title}”, page ${page.toLocaleString("en")} — a book you have already read`,
  baseForm: "The base form:",

  listen: "Hear the word",
  reveal: "Show the word",
  knewIt: "I knew it",
  didNotKnow: "I did not",
  stopAndSave: "Stop here and save",
  saveFailed: "The review was not saved. You can try again.",

  doneTitle: "We are done",
  movedUpCount: (up) => up.toLocaleString("en"),
  movedUpBody: (back) => `words moved up, ${back.toLocaleString("en")} come back again.`,
  doneNote:
    "When a word comes back depends on what you remembered. There is no need to come here again today.",
};

export const REVIEW_LABELS: Readonly<Record<LanguageCode, ReviewLabels>> = {
  he: REVIEW_HE,
  ar: REVIEW_AR,
  en: REVIEW_EN,
};

export function reviewLabelsFor(code: LanguageCode): ReviewLabels {
  return REVIEW_LABELS[code];
}

// --------------------------------------------------------------------------
// /learn/language — the chooser's tab title.
// --------------------------------------------------------------------------

/**
 * What the chooser's browser tab says.
 *
 * Only a tab title and a description: every word ON the chooser comes from
 * `src/components/lesson/labels.ts`, which already holds `chooseTitle` and the
 * rest of that form, and nothing is duplicated here.
 *
 * `metaTitle` is the screen's name in ONE language and is not used alone —
 * `chooserTitle` below is what the page renders, and the reasoning for that
 * lives in `src/app/learn/language/page.tsx`, beside the decision.
 */
export interface ChooserLabels {
  /** The screen's name in this language. Short: it shares a tab with two others. */
  metaTitle: string;
  metaDescription: string;
}

const CHOOSER_HE: ChooserLabels = {
  metaTitle: "שפת הלימוד",
  metaDescription: "בוחרים באיזו שפה לדבר אליכם, ואיזו שפה ללמוד.",
};

const CHOOSER_AR: ChooserLabels = {
  metaTitle: "لغة التعلّم",
  metaDescription: "تختار بأيّ لغة نخاطبك، وأيّ لغة تتعلّم.",
};

const CHOOSER_EN: ChooserLabels = {
  metaTitle: "Languages",
  metaDescription: "Choose which language we speak to you in, and which one you are learning.",
};

export const CHOOSER_LABELS: Readonly<Record<LanguageCode, ChooserLabels>> = {
  he: CHOOSER_HE,
  ar: CHOOSER_AR,
  en: CHOOSER_EN,
};

export function chooserLabelsFor(code: LanguageCode): ChooserLabels {
  return CHOOSER_LABELS[code];
}

/**
 * The chooser's tab title: the screen's name in EVERY language the registry
 * has, with `lead` first.
 *
 * It names all three because this is the one screen reached before the app
 * knows which language the learner reads, so no single one of them can be
 * trusted to be the right one — see the header of
 * `src/app/learn/language/page.tsx`. `lead` is the language the app believes
 * in; putting it first means a tab that truncates truncates the two guesses
 * and not the answer.
 */
export function chooserTitle(lead: LanguageCode): string {
  const codes = Object.keys(CHOOSER_LABELS) as LanguageCode[];
  const ordered = [lead, ...codes.filter((code) => code !== lead)];
  return ordered.map((code) => CHOOSER_LABELS[code].metaTitle).join(" · ");
}
