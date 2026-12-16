/**
 * Everything the games section SAYS, in each language a learner can read the
 * app in.
 *
 * WHY THIS FILE EXISTS. Every string in this module used to be Hebrew written
 * into the component that showed it — the card names, the lines under them, the
 * reason a game could not be played, the feedback on an answer. A learner who
 * chose English or Arabic on the chooser got an English or Arabic lesson shell
 * and then a Hebrew games section, and, worse, a Hebrew sentence explaining why
 * a game was empty. The brief's rule is that a card which cannot be filled says
 * so IN THE LEARNER'S OWN LANGUAGE, and a table is the only way to keep that
 * true.
 *
 * Same arrangement as `src/components/lesson/labels.ts` and
 * `src/components/reader/labels.ts`: three flat tables keyed by `LanguageCode`,
 * no i18n library for a hundred strings, and a fourth language added to
 * `src/lib/lang` stops this file compiling until it is written here too.
 *
 * WHAT IS NOT HERE: a word of the corpus, a sentence from a book, a title, a
 * meaning, a transliteration. Those are content and arrive as props. This file
 * holds only the chrome, and the one judgement in it — `language`, the NAMES of
 * the three languages as each interface language writes them — is there because
 * "there are no Arabic sentences on these pages" has to name Arabic in the
 * language the reader is reading, and the registry's `name` is the endonym.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { GameId } from "./types";

export interface GameLabels {
  skipToContent: string;

  /** The list screen. */
  sectionTitle: string;
  sectionLede: string;
  sectionLedeNone: string;
  sectionNote: string;
  waitingHead: string;
  waitingLede: string;
  play: string;
  /** Screen-reader-only continuation of "play": "play <game name>". */
  playOn: (name: string) => string;
  waitingFrameLabel: string;
  waitingFrameNote: string;

  /** Navigation out of a game. */
  toAllGames: string;
  toReview: string;

  name: Readonly<Record<GameId, string>>;
  line: Readonly<Record<GameId, string>>;
  /** The instruction on each game's question line, also said aloud. */
  howTo: Readonly<Record<GameId, string>>;
  /** The three languages, as this interface language writes them. */
  language: Readonly<Record<LanguageCode, string>>;

  /** Why a game cannot be played. Every one names the missing DATA. */
  waiting: {
    /** The library itself could not be read. Not the learner's fault, and said so. */
    library: string;
    picturesNoPages: (learning: string) => string;
    picturesNoDescribed: (found: number) => string;
    picturesFewBooks: (have: number, need: number) => string;
    picturesNoRound: string;
    clozeNoBooksRead: string;
    clozeNoText: (learning: string) => string;
    clozeNoSentence: string;
    listenNoPairs: (learning: string, help: string) => string;
    listenNoRound: string;
    wordsNoGlossary: string;
    wordsNoLearnerWords: string;
    wordsNoMeanings: (known: number) => string;
  };

  /**
   * Where today's round comes from when the learner has not read a book or
   * learned enough words yet: the lesson they are on. Shown on the card and
   * above the game, so the one line is never quietly untrue.
   */
  clozeFromLesson: (lesson: string) => string;
  wordsFromLessons: (lessons: readonly string[]) => string;

  /** Shared round chrome. */
  roundLabel: string;
  roundOver: string;
  sentenceOf: (index: number, total: number) => string;
  questionOf: (index: number, total: number) => string;
  source: (title: string, page: number) => string;
  right: string;
  next: string;
  finishRound: string;

  /** Cloze. */
  clozeLabel: string;
  clozeSummary: (right: number, total: number) => string;
  clozeReviewNote: string;
  clozeSaveFailed: string;
  clozeMissingWord: string;
  clozeRightWord: string;
  clozeNotThisOne: string;
  clozeWrong: (answer: string) => string;
  clozeNext: string;

  /** Pictures, both directions. */
  picturesLabel: string;
  whichPicture: string;
  whichSentence: string;
  theRightPicture: string;
  theRightSentence: string;
  pictureWrong: string;
  picturesSummary: (right: number, total: number) => string;

  /** The thirty-second round. */
  raceLabel: string;
  raceLede: (seconds: number) => string;
  raceStart: string;
  raceSecondsLeft: (seconds: number) => string;
  raceRightSoFar: (right: number) => string;
  raceStop: string;
  raceOver: string;
  raceSummary: (right: number, answers: number) => string;
  raceAgain: string;

  /** Listen. */
  listenLabel: string;
  listenPlay: string;
  listenShow: string;
  listenNotRecorded: string;
  listenNoneRecorded: string;
  listenSomeSilent: (silent: number) => string;
  listenWrong: (answer: string) => string;
  listenSummary: (right: number, total: number) => string;

  /** Word and meaning. */
  wordsLabel: string;
  wordsMatchedOf: (done: number, total: number) => string;
  wordsWordColumn: string;
  wordsMeaningColumn: string;
  wordsAllMatched: string;
  wordsAgain: string;
  wordsWrongPair: string;
  wordsPickWord: string;
  wordsPickMeaning: string;
  wordsSkipped: (skipped: number) => string;
}

const HE: GameLabels = {
  skipToContent: "דלגו לתוכן הראשי",

  sectionTitle: "משחקים",
  sectionLede:
    "תרגול קצר סביב הספרים עצמם: משפטים מהספרים — שקראתם, או מהסיפורים של השיעור שלכם — הציורים שלהם והמילים של השיעור, בשפה שאתם לומדים.",
  sectionLedeNone:
    "אין כרגע משחק שאפשר לשחק, וכתוב בכל כרטיס למה. אף משחק כאן לא מציג חומר שהומצא.",
  sectionNote:
    "כל סבב מתחיל ונגמר כאן. אין רצף יומי, אין ניקוד שנאגר ואין יעד יומי — מה שנמדד הוא מילים שעברו ממצב ”לא מכיר“ ל”מכיר“, ולכן גם המשחקים מזינים את אותם מועדי חזרה של התרגול.",
  waitingHead: "מחכים לחומר",
  waitingLede:
    "המשחקים האלה בנויים, אבל חסר להם חומר כדי לעבוד. כתוב בכל אחד מה חסר — כשהחומר יגיע הם ייפתחו מעצמם.",
  play: "לשחק",
  playOn: (name) => ` ב${name}`,
  waitingFrameLabel: "המשחק מחכה לחומר",
  waitingFrameNote:
    "המשחק עצמו בנוי ומחכה. ברגע שהחומר יהיה במערכת הוא ייפתח מעצמו, בלי שצריך לעשות משהו.",

  toAllGames: "לכל המשחקים",
  toReview: "לחזרה על מילים",

  name: {
    hear: "שמעו ובחרו ציור",
    pictures: "ציור או משפט",
    cloze: "השלימו את המשפט",
    race: "שלושים שניות",
    listen: "שמעו ובחרו תרגום",
    words: "מילה ומשמעות",
  },
  howTo: {
    hear: "הקשיבו למילה ולחצו על הציור שלה",
    pictures: "קראו את המשפט ובחרו את הציור המתאים",
    cloze: "איזו מילה חסרה במשפט? בחרו אותה",
    race: "בחרו מהר את הציור שמתאים למשפט",
    listen: "הקשיבו למשפט ובחרו מה הוא אומר",
    words: "לחצו על מילה ואז על המשמעות שלה",
  },
  line: {
    hear: "שומעים מילה ולוחצים על הציור שלה. לא צריך לקרוא — מתאים גם למי שעוד לא קורא.",
    pictures: "משפט מהספר וארבעה ציורים — איזה ציור מתאים למשפט? ולהיפך.",
    cloze: "משפט מסיפור — מספר שקראתם, או מהסיפורים של השיעור שלכם — מילה אחת חסרה, ארבע אפשרויות.",
    race: "משפט, ארבעה ציורים, והשעון רץ. סבב אחד של חצי דקה.",
    listen: "להקשיב למשפט בשפה שאתם לומדים ולבחור מה הוא אומר בשפה שלכם.",
    words: "להתאים כל מילה למשמעות שלה — מהמילים שלמדתם, או ממילות השיעור שלכם.",
  },
  language: { he: "עברית", ar: "ערבית", en: "אנגלית" },

  waiting: {
    library:
      "לא הצלחנו לקרוא את ספריית הספרים כרגע, ולכן אין מאיפה לבנות סבב. זאת תקלה אצלנו, לא משהו שחסר לכם.",
    picturesNoPages: (learning) =>
      `לא מצאנו עמוד עם ציור שיש לו גם תיאור וגם משפט ב${learning}. המשחק לא ייפתח עם ציור שאי אפשר לקרוא או עם משפט בשפה אחרת.`,
    picturesNoDescribed: (found) =>
      `מצאנו ${found.toLocaleString("he-IL")} עמודים עם ציור, אבל לאף אחד מהם אין תיאור כתוב. ציור בלי תיאור לא יכול להיות אחת מארבע תשובות — אי אפשר לקרוא אותו בקול, ואי אפשר לדעת שהוא בכלל מראה משהו.`,
    picturesFewBooks: (have, need) =>
      `כדי שהתשובות יהיו הוגנות, כל ציור שגוי בא מספר אחר — לכן צריך ציורים עם תיאור מ-${need.toLocaleString("he-IL")} ספרים שונים לפחות. כרגע יש ${have.toLocaleString("he-IL")}.`,
    picturesNoRound: "לא הצלחנו לבנות סבב מהעמודים שיש כרגע.",
    clozeNoBooksRead:
      "המשפטים כאן באים מספרים שקראתם, או מהסיפורים של השיעור שלכם — ובאף אחד מהם לא מצאנו עדיין משפט שמתאים להשלמה בשפה שאתם לומדים.",
    clozeNoText: (learning) =>
      `בספרים שקראתם אין עדיין טקסט ב${learning}, והמשחק הזה משלים מילה במשפט בשפה שאתם לומדים. לא נשלים מילה במשפט בשפה אחרת.`,
    clozeNoSentence:
      "לא מצאנו בספרים שקראתם משפט שמתאים להשלמה — צריך משפט עם כמה מילים ועוד מילים דומות לבחירה.",
    listenNoPairs: (learning, help) =>
      `למשחק הזה צריך את אותו עמוד ב${learning} וגם ב${help}: המשפט שנשמע הוא בשפה שאתם לומדים, והתשובות בשפה שלכם. בספרים שפתוחים לכם כרגע אין צמד כזה.`,
    listenNoRound: "לא הצלחנו לבנות סבב: לכל משפט צריך גם שלושה תרגומים אחרים לבחירה.",
    wordsNoGlossary:
      "אין עדיין במערכת מילון שמתאים מילה למשמעות, ובלי זה אין למה להתאים.",
    wordsNoLearnerWords:
      "הלוח בנוי מהמילים שכבר למדתם או ממילות השיעור שלכם, ולא מצאנו מספיק מהן עם משמעות שאנחנו סומכים עליה בשפה שלכם.",
    wordsNoMeanings: (known: number) =>
      `למדתם ${known} מילים, אבל למעטות מהן יש משמעות שאנחנו סומכים עליה מספיק כדי להציג אותה לבד. עוד מילים יפתחו את הלוח.`,
  },

  clozeFromLesson: (lesson) =>
    `עוד לא קראתם ספר, אז המשפטים באים מהסיפורים של השיעור ”${lesson}“ — עמודים שהמילים שלו מופיעות בהם.`,
  wordsFromLessons: (lessons) =>
    `עוד אין לכם מספיק מילים שלמדתם, אז הלוח בנוי מהמילים של ${lessons.length > 1 ? "השיעורים" : "השיעור"} ${lessons.map((t) => `”${t}“`).join(" ו")}.`,

  roundLabel: "סיכום הסבב",
  roundOver: "סיימנו את הסבב",
  sentenceOf: (index, total) =>
    `משפט ${index.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")}`,
  questionOf: (index, total) =>
    `שאלה ${index.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")}`,
  source: (title, page) => `מתוך ”${title}“, עמוד ${page.toLocaleString("he-IL")}`,
  right: "נכון.",
  next: "הבא",
  finishRound: "לסיים את הסבב",

  clozeLabel: "השלימו את המשפט",
  clozeSummary: (right, total) =>
    `${right.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} משפטים הושלמו נכון.`,
  clozeReviewNote: "המילים שהכרנו כאן נכנסות למועדי החזרה הרגילים. אין צורך לחזור לכאן היום.",
  clozeSaveFailed: "הסבב לא נשמר. התרגול עצמו נספר, אבל מועדי החזרה לא עודכנו.",
  clozeMissingWord: "המילה החסרה",
  clozeRightWord: "— המילה הנכונה",
  clozeNotThisOne: "— לא זו",
  clozeWrong: (answer) => `לא. המילה היא ${answer}.`,
  clozeNext: "המשפט הבא",

  picturesLabel: "התאמת ציור ומשפט",
  whichPicture: "איזה ציור מתאים למשפט?",
  whichSentence: "איזה משפט מתאים לציור?",
  theRightPicture: "הציור הנכון",
  theRightSentence: "— המשפט הנכון",
  pictureWrong: "לא. התשובה הנכונה מסומנת.",
  picturesSummary: (right, total) =>
    `${right.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} התאמות נכונות.`,

  raceLabel: "מקצה של שלושים שניות",
  raceLede: (seconds) =>
    `סבב אחד, ${seconds.toLocaleString("he-IL")} שניות. כמה משפטים תצליחו להתאים לציור הנכון? השעון מתחיל כשתלחצו, ונגמר עם הסבב — אין כאן רצף יומי ואין ניקוד שנשמר.`,
  raceStart: "להתחיל",
  raceSecondsLeft: (seconds) => `${seconds.toLocaleString("he-IL")} שניות`,
  raceRightSoFar: (right) => `${right.toLocaleString("he-IL")} נכון`,
  raceStop: "לעצור את הסבב",
  raceOver: "נגמר הזמן",
  raceSummary: (right, answers) =>
    `${right.toLocaleString("he-IL")} התאמות נכונות מתוך ${answers.toLocaleString("he-IL")} תשובות.`,
  raceAgain: "סבב נוסף",

  listenLabel: "שמעו ובחרו תרגום",
  listenPlay: "לשמוע את המשפט",
  listenShow: "להראות את המשפט",
  listenNotRecorded: "למשפט הזה עוד לא הוקלטה הקראה, ולכן הוא מוצג לקריאה.",
  listenNoneRecorded:
    "אף אחד מהמשפטים בסבב הזה לא הוקלט עדיין, ולכן הם מוצגים לקריאה. המשחק יהפוך למשחק הקשבה ברגע שתגיע ההקראה.",
  listenSomeSilent: (silent) =>
    `${silent.toLocaleString("he-IL")} מהמשפטים בסבב הזה לא הוקלטו עדיין ומוצגים לקריאה.`,
  listenWrong: (answer) => `לא. המשפט אומר: ${answer}`,
  listenSummary: (right, total) =>
    `${right.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} תשובות נכונות.`,

  wordsLabel: "התאמת מילה למשמעות",
  wordsMatchedOf: (done, total) =>
    `${done.toLocaleString("he-IL")} מתוך ${total.toLocaleString("he-IL")} הותאמו`,
  wordsWordColumn: "המילה",
  wordsMeaningColumn: "המשמעות",
  wordsAllMatched: "הכל הותאם.",
  wordsAgain: "לוח נוסף",
  wordsWrongPair: "לא זו המשמעות. אפשר לנסות שוב.",
  wordsPickWord: "בחרו מילה, ואחר כך את המשמעות שלה.",
  wordsPickMeaning: "עכשיו בחרו את המשמעות.",
  wordsSkipped: (skipped) =>
    `${skipped.toLocaleString("he-IL")} מילים לא נכנסו ללוח הזה, כי למילון אין להן משמעות אחת ברורה. עדיף להשאיר אותן בחוץ מלנחש.`,
};

const AR: GameLabels = {
  skipToContent: "انتقل إلى المحتوى الرئيسي",

  sectionTitle: "ألعاب",
  sectionLede:
    "تدريب قصير حول الكتب نفسها: جمل من الكتب — التي قرأتها أو من قصص درسك — ورسومها وكلمات الدرس، باللغة التي تتعلّمها.",
  sectionLedeNone:
    "لا توجد الآن لعبة يمكن لعبها، وكلّ بطاقة تقول لماذا. لا تعرض أيّ لعبة هنا مادّة مُختلقة.",
  sectionNote:
    "كلّ جولة تبدأ وتنتهي هنا. لا سلسلة يوميّة ولا نقاط تتراكم ولا هدف يومي — ما يُقاس هو الكلمات التي انتقلت من ”لا أعرفها“ إلى ”أعرفها“، ولذلك تغذّي الألعاب مواعيد المراجعة نفسها.",
  waitingHead: "في انتظار المادّة",
  waitingLede:
    "هذه الألعاب جاهزة، لكن تنقصها المادّة. مكتوب في كلّ واحدة ما الذي ينقصها — وحين تصل المادّة تُفتح من تلقاء نفسها.",
  play: "لنلعب",
  playOn: (name) => ` ${name}`,
  waitingFrameLabel: "اللعبة تنتظر المادّة",
  waitingFrameNote:
    "اللعبة نفسها جاهزة وتنتظر. ما إن تصل المادّة حتّى تُفتح وحدها، دون أن تفعل شيئًا.",

  toAllGames: "إلى كلّ الألعاب",
  toReview: "إلى مراجعة الكلمات",

  name: {
    hear: "اسمع واختر الصورة",
    pictures: "صورة أم جملة",
    cloze: "أكمل الجملة",
    race: "ثلاثون ثانية",
    listen: "استمع واختر الترجمة",
    words: "كلمة ومعنى",
  },
  howTo: {
    hear: "استمع إلى الكلمة واضغط على صورتها",
    pictures: "اقرأ الجملة واختر الصورة المناسبة",
    cloze: "أيّ كلمة تنقص الجملة؟ اخترها",
    race: "اختر بسرعة الصورة التي تناسب الجملة",
    listen: "استمع إلى الجملة واختر ما تقوله",
    words: "اضغط على كلمة ثمّ على معناها",
  },
  line: {
    hear: "تسمع كلمة وتضغط على صورتها. لا حاجة إلى القراءة — مناسب لمن لا يقرأ بعد.",
    pictures: "جملة من الكتاب وأربع صور — أيّ صورة تناسب الجملة؟ وبالعكس.",
    cloze: "جملة من قصّة — من كتاب قرأته أو من قصص درسك — كلمة واحدة ناقصة، أربعة خيارات.",
    race: "جملة وأربع صور والساعة تجري. جولة واحدة من نصف دقيقة.",
    listen: "تستمع إلى جملة باللغة التي تتعلّمها وتختار معناها بلغتك.",
    words: "أن تُطابق كلّ كلمة بمعناها — من الكلمات التي تعلّمتها أو من كلمات درسك.",
  },
  language: { he: "العبرية", ar: "العربية", en: "الإنجليزية" },

  waiting: {
    library:
      "لم نتمكّن من قراءة مكتبة الكتب الآن، فلا مادّة نبني منها جولة. هذا خلل عندنا، لا شيء ينقصك أنت.",
    picturesNoPages: (learning) =>
      `لم نجد صفحة فيها رسم له وصف مكتوب وجملة بـ${learning} معًا. لن تُفتح اللعبة برسم لا يمكن قراءته ولا بجملة بلغة أخرى.`,
    picturesNoDescribed: (found) =>
      `وجدنا ${found.toLocaleString("ar")} صفحات فيها رسم، لكن لا وصف مكتوبًا لأيّ منها. رسم بلا وصف لا يصلح أن يكون أحد أربعة خيارات — لا يمكن قراءته بصوت، ولا يمكن معرفة أنّه يُظهر شيئًا أصلًا.`,
    picturesFewBooks: (have, need) =>
      `لتكون الإجابات عادلة يأتي كلّ رسم خاطئ من كتاب آخر — لذلك نحتاج رسومًا موصوفة من ${need.toLocaleString("ar")} كتب مختلفة على الأقلّ. يوجد الآن ${have.toLocaleString("ar")}.`,
    picturesNoRound: "لم نتمكّن من بناء جولة من الصفحات المتاحة الآن.",
    clozeNoBooksRead:
      "جمل هذه اللعبة تأتي من كتب قرأتها أو من قصص درسك، ولم نجد في أيّ منها بعد جملة تصلح للإكمال باللغة التي تتعلّمها.",
    clozeNoText: (learning) =>
      `لا يوجد بعد في الكتب التي قرأتها نصّ بـ${learning}، وهذه اللعبة تُكمل كلمة في جملة باللغة التي تتعلّمها. لن نُكمل كلمة في جملة بلغة أخرى.`,
    clozeNoSentence:
      "لم نجد في الكتب التي قرأتها جملة تصلح للإكمال — نحتاج جملة فيها عدّة كلمات وكلمات شبيهة للاختيار.",
    listenNoPairs: (learning, help) =>
      `تحتاج هذه اللعبة الصفحة نفسها بـ${learning} وبـ${help}: الجملة المسموعة باللغة التي تتعلّمها، والإجابات بلغتك. لا يوجد هذا الزوج في الكتب المتاحة لك الآن.`,
    listenNoRound: "لم نتمكّن من بناء جولة: كلّ جملة تحتاج ثلاث ترجمات أخرى للاختيار.",
    wordsNoGlossary:
      "لا يوجد بعد في النظام قاموس يُطابق كلمة بمعنى، وبدونه لا شيء نُطابقه.",
    wordsNoLearnerWords:
      "اللوح مبني من الكلمات التي تعلّمتها أو من كلمات درسك، ولم نجد ما يكفي منها بمعنى نثق به بلغتك.",
    wordsNoMeanings: (known: number) =>
      `تعلمتم ${known} كلمة، لكن قليلاً منها له معنى نثق به بما يكفي لعرضه وحده. كلمات أكثر ستفتح اللوح.`,
  },

  roundLabel: "خلاصة الجولة",
  roundOver: "انتهت الجولة",
  sentenceOf: (index, total) => `الجملة ${index.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,
  questionOf: (index, total) => `السؤال ${index.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,
  source: (title, page) => `من ”${title}“، صفحة ${page.toLocaleString("ar")}`,
  clozeFromLesson: (lesson) =>
    `لم تقرأ كتابًا بعد، لذلك تأتي الجمل من قصص درس ”${lesson}“ — صفحات تظهر فيها كلماته.`,
  wordsFromLessons: (lessons) =>
    `ليس لديك بعد ما يكفي من الكلمات التي تعلّمتها، لذلك اللوح مبني من كلمات ${lessons.length > 1 ? "دروس" : "درس"} ${lessons.map((t) => `”${t}“`).join(" و")}.`,
  right: "صحيح.",
  next: "التالي",
  finishRound: "إنهاء الجولة",

  clozeLabel: "أكمل الجملة",
  clozeSummary: (right, total) =>
    `${right.toLocaleString("ar")} من ${total.toLocaleString("ar")} جمل أُكملت بشكل صحيح.`,
  clozeReviewNote: "الكلمات التي قابلناها هنا تدخل مواعيد المراجعة المعتادة. لا حاجة للعودة اليوم.",
  clozeSaveFailed: "لم تُحفظ الجولة. التدريب نفسه حُسب، لكن مواعيد المراجعة لم تُحدّث.",
  clozeMissingWord: "الكلمة الناقصة",
  clozeRightWord: "— الكلمة الصحيحة",
  clozeNotThisOne: "— ليست هذه",
  clozeWrong: (answer) => `لا. الكلمة هي ${answer}.`,
  clozeNext: "الجملة التالية",

  picturesLabel: "مطابقة صورة وجملة",
  whichPicture: "أيّ صورة تناسب الجملة؟",
  whichSentence: "أيّ جملة تناسب الصورة؟",
  theRightPicture: "الصورة الصحيحة",
  theRightSentence: "— الجملة الصحيحة",
  pictureWrong: "لا. الإجابة الصحيحة مُعلَّمة.",
  picturesSummary: (right, total) =>
    `${right.toLocaleString("ar")} من ${total.toLocaleString("ar")} مطابقات صحيحة.`,

  raceLabel: "سباق ثلاثين ثانية",
  raceLede: (seconds) =>
    `جولة واحدة، ${seconds.toLocaleString("ar")} ثانية. كم جملة تُطابق بالصورة الصحيحة؟ تبدأ الساعة حين تضغط وتنتهي مع الجولة — لا سلسلة يوميّة ولا نقاط محفوظة.`,
  raceStart: "لنبدأ",
  raceSecondsLeft: (seconds) => `${seconds.toLocaleString("ar")} ثانية`,
  raceRightSoFar: (right) => `${right.toLocaleString("ar")} صحيحة`,
  raceStop: "إيقاف الجولة",
  raceOver: "انتهى الوقت",
  raceSummary: (right, answers) =>
    `${right.toLocaleString("ar")} مطابقات صحيحة من ${answers.toLocaleString("ar")} إجابات.`,
  raceAgain: "جولة أخرى",

  listenLabel: "استمع واختر الترجمة",
  listenPlay: "اسمع الجملة",
  listenShow: "أظهر الجملة",
  listenNotRecorded: "لم تُسجَّل قراءة لهذه الجملة بعد، لذلك تُعرض للقراءة.",
  listenNoneRecorded:
    "لم تُسجَّل أيّ جملة في هذه الجولة بعد، لذلك تُعرض للقراءة. تصير اللعبة لعبة استماع ما إن تصل التسجيلات.",
  listenSomeSilent: (silent) =>
    `${silent.toLocaleString("ar")} من جمل هذه الجولة لم تُسجَّل بعد وتُعرض للقراءة.`,
  listenWrong: (answer) => `لا. الجملة تقول: ${answer}`,
  listenSummary: (right, total) =>
    `${right.toLocaleString("ar")} من ${total.toLocaleString("ar")} إجابات صحيحة.`,

  wordsLabel: "مطابقة كلمة بمعنى",
  wordsMatchedOf: (done, total) =>
    `طُوبقت ${done.toLocaleString("ar")} من ${total.toLocaleString("ar")}`,
  wordsWordColumn: "الكلمة",
  wordsMeaningColumn: "المعنى",
  wordsAllMatched: "طُوبق كلّ شيء.",
  wordsAgain: "لوح آخر",
  wordsWrongPair: "ليس هذا المعنى. يمكن المحاولة مرّة أخرى.",
  wordsPickWord: "اختر كلمة، ثمّ اختر معناها.",
  wordsPickMeaning: "الآن اختر المعنى.",
  wordsSkipped: (skipped) =>
    `${skipped.toLocaleString("ar")} كلمات لم تدخل هذا اللوح، لأنّ للقاموس ليس لها معنى واحد واضح. تركها خارجًا أفضل من التخمين.`,
};

const EN: GameLabels = {
  skipToContent: "Skip to the main content",

  sectionTitle: "Games",
  sectionLede:
    "Short practice around the books themselves: sentences from the books — ones you have read, or your lesson's stories — their illustrations and your lesson's words, in the language you are learning.",
  sectionLedeNone:
    "There is no game that can be played right now, and every card says why. Nothing here shows made-up material.",
  sectionNote:
    "A round starts and ends here. There is no daily streak, no points balance and no daily goal — what is counted is words that moved from “not known” to “known”, which is why the games feed the same review dates as the practice does.",
  waitingHead: "Waiting for material",
  waitingLede:
    "These games are built, but the material they need is missing. Each one says what is missing — when it arrives they open by themselves.",
  play: "Play",
  playOn: (name) => ` ${name}`,
  waitingFrameLabel: "This game is waiting for material",
  waitingFrameNote:
    "The game itself is built and waiting. As soon as the material is in the system it opens on its own, with nothing for you to do.",

  toAllGames: "All the games",
  toReview: "Review words",

  name: {
    hear: "Hear and pick the picture",
    pictures: "Picture or sentence",
    cloze: "Finish the sentence",
    race: "Thirty seconds",
    listen: "Listen and choose the meaning",
    words: "Word and meaning",
  },
  howTo: {
    hear: "Listen to the word and tap its picture",
    pictures: "Read the sentence and pick the picture that fits",
    cloze: "Which word is missing? Pick it",
    race: "Quickly pick the picture that fits the sentence",
    listen: "Listen to the sentence and pick what it says",
    words: "Tap a word, then its meaning",
  },
  line: {
    hear: "Hear a word and tap its picture. No reading needed — for learners who cannot read yet too.",
    pictures: "A sentence from the book and four pictures — which picture fits? And the other way round.",
    cloze: "A sentence from a story — a book you have read, or your lesson's stories — one word missing, four options.",
    race: "A sentence, four pictures, and the clock running. One half-minute round.",
    listen: "Listen to a sentence in the language you are learning and choose what it says in your own.",
    words: "Match each word to its meaning — words you have learned, or your lesson's words.",
  },
  language: { he: "Hebrew", ar: "Arabic", en: "English" },

  waiting: {
    library:
      "We could not read the library of books just now, so there is nothing to build a round from. That is a fault at our end, not something missing from yours.",
    picturesNoPages: (learning) =>
      `We found no page that has both a described illustration and a sentence in ${learning}. The game will not open with a picture nobody described or with a sentence in another language.`,
    picturesNoDescribed: (found) =>
      `We found ${found.toLocaleString("en")} pages with an illustration, but none of them has a written description. A picture with no description cannot be one of four answers — it cannot be read aloud, and there is no way to know it shows anything at all.`,
    picturesFewBooks: (have, need) =>
      `So the answers are fair, every wrong picture comes from a different book — so described pictures are needed from at least ${need.toLocaleString("en")} different books. Right now there are ${have.toLocaleString("en")}.`,
    picturesNoRound: "We could not build a round out of the pages available right now.",
    clozeNoBooksRead:
      "The sentences here come from books you have read or from your lesson's stories, and none of them has a sentence yet that can carry a blank in the language you are learning.",
    clozeNoText: (learning) =>
      `The books you have read carry no text in ${learning} yet, and this game takes a word out of a sentence in the language you are learning. We will not blank a word in a sentence in another language.`,
    clozeNoSentence:
      "We found no sentence in the books you have read that can carry a blank — it needs a few words, and other words like it to choose from.",
    listenNoPairs: (learning, help) =>
      `This game needs the same page in ${learning} and in ${help}: the sentence you hear is in the language you are learning, and the answers are in your own. The books open to you right now have no such pair.`,
    listenNoRound:
      "We could not build a round: every sentence also needs three other translations to choose between.",
    wordsNoGlossary:
      "There is no dictionary in the system yet that matches a word to a meaning, and without one there is nothing to match.",
    wordsNoLearnerWords:
      "The board is built from words you have learned or from your lesson's words, and not enough of them have a meaning in your language that we trust.",
    wordsNoMeanings: (known: number) =>
      `You have learned ${known} words, but few of them have a meaning we trust enough to show on its own. More words will open the board.`,
  },

  roundLabel: "Round summary",
  roundOver: "That is the end of the round",
  sentenceOf: (index, total) =>
    `Sentence ${index.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  questionOf: (index, total) =>
    `Question ${index.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  source: (title, page) => `From “${title}”, page ${page.toLocaleString("en")}`,
  clozeFromLesson: (lesson) =>
    `You have not read a book yet, so the sentences come from the stories of the lesson “${lesson}” — pages its words appear on.`,
  wordsFromLessons: (lessons) =>
    `You have not learned enough words yet, so the board is built from the words of ${lessons.length > 1 ? "the lessons" : "the lesson"} ${lessons.map((t) => `“${t}”`).join(" and ")}.`,
  right: "Right.",
  next: "Next",
  finishRound: "Finish the round",

  clozeLabel: "Finish the sentence",
  clozeSummary: (right, total) =>
    `${right.toLocaleString("en")} of ${total.toLocaleString("en")} sentences finished correctly.`,
  clozeReviewNote:
    "The words met here go into the usual review dates. There is no need to come back today.",
  clozeSaveFailed:
    "The round was not saved. The practice itself counted, but the review dates were not updated.",
  clozeMissingWord: "the missing word",
  clozeRightWord: "— the right word",
  clozeNotThisOne: "— not this one",
  clozeWrong: (answer) => `No. The word is ${answer}.`,
  clozeNext: "Next sentence",

  picturesLabel: "Matching a picture and a sentence",
  whichPicture: "Which picture fits the sentence?",
  whichSentence: "Which sentence fits the picture?",
  theRightPicture: "the right picture",
  theRightSentence: "— the right sentence",
  pictureWrong: "No. The right answer is marked.",
  picturesSummary: (right, total) =>
    `${right.toLocaleString("en")} of ${total.toLocaleString("en")} matched correctly.`,

  raceLabel: "A thirty-second round",
  raceLede: (seconds) =>
    `One round, ${seconds.toLocaleString("en")} seconds. How many sentences can you match to the right picture? The clock starts when you press and ends with the round — there is no daily streak and no score kept.`,
  raceStart: "Start",
  raceSecondsLeft: (seconds) => `${seconds.toLocaleString("en")} seconds`,
  raceRightSoFar: (right) => `${right.toLocaleString("en")} right`,
  raceStop: "Stop the round",
  raceOver: "Time is up",
  raceSummary: (right, answers) =>
    `${right.toLocaleString("en")} matched correctly out of ${answers.toLocaleString("en")} answers.`,
  raceAgain: "Another round",

  listenLabel: "Listen and choose the meaning",
  listenPlay: "Hear the sentence",
  listenShow: "Show the sentence",
  listenNotRecorded: "This sentence has not been recorded yet, so it is shown to read.",
  listenNoneRecorded:
    "None of the sentences in this round has been recorded yet, so they are shown to read. It becomes a listening game as soon as the narration arrives.",
  listenSomeSilent: (silent) =>
    `${silent.toLocaleString("en")} of the sentences in this round have not been recorded yet and are shown to read.`,
  listenWrong: (answer) => `No. The sentence says: ${answer}`,
  listenSummary: (right, total) =>
    `${right.toLocaleString("en")} of ${total.toLocaleString("en")} answered correctly.`,

  wordsLabel: "Matching a word to a meaning",
  wordsMatchedOf: (done, total) =>
    `${done.toLocaleString("en")} of ${total.toLocaleString("en")} matched`,
  wordsWordColumn: "The word",
  wordsMeaningColumn: "The meaning",
  wordsAllMatched: "Everything is matched.",
  wordsAgain: "Another board",
  wordsWrongPair: "That is not the meaning. You can try again.",
  wordsPickWord: "Choose a word, then choose its meaning.",
  wordsPickMeaning: "Now choose the meaning.",
  wordsSkipped: (skipped) =>
    `${skipped.toLocaleString("en")} words did not go on this board, because the dictionary has no one clear meaning for them. Leaving them out is better than guessing.`,
};

export const GAME_LABELS: Readonly<Record<LanguageCode, GameLabels>> = { he: HE, ar: AR, en: EN };

export function gameLabelsFor(code: LanguageCode): GameLabels {
  return GAME_LABELS[code];
}
