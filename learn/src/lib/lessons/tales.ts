/**
 * WRITTEN LESSON STORIES, for the lessons no library book can open.
 *
 * Most lessons open with an existing library book (./story picks it by the
 * lesson's words). Where the library has nothing that uses enough of a
 * lesson's words, the lesson opens with one of these instead: a short story in
 * the learner's own language with the new words inside it, told the way the
 * library book "מילה ועוד מילה" tells it — Gili and her neighbour Yusuf (for
 * Arabic) or her cousin Sam from London (for English) meet a thing, say its
 * name in the other language, and the story says what it means; a refrain
 * comes back on every page, and the last page brings all the words back.
 *
 * FORMAT. `[[word]]` in a page's text is a lesson word, spelled exactly as the
 * lesson spells it (`LessonWord.target`). The story screen turns it into a
 * button that shows the word (pointed, with its transliteration) and says it.
 * A word the lesson does not teach (yet) is shown as plain bold text. `art` is
 * the page's picture: a few emoji, large, until the story is drawn as a real
 * picture book.
 *
 * Pure data. Only Hebrew-speaking learners get these for now: the documented
 * learner reads the app in Hebrew (docs/ARABIC-SPOKEN.md).
 */
import type { ThemeId } from "@learn/lib/groups/types";
import type { LanguageCode } from "@learn/lib/lang";

export interface TalePage {
  text: string;
  /** Emoji for the page: the picture's stand-in until it loads, or when the tale has none. */
  art: string;
  /** End the page with the tale's refrain. */
  refrain?: true;
}

export interface Tale {
  id: string;
  /** The language the story teaches. */
  language: LanguageCode;
  /** The language the story is told in. */
  ui: LanguageCode;
  theme: ThemeId;
  title: string;
  refrain: string;
  pages: TalePage[];
  /**
   * The tale has drawn pictures in public/learn/tales/<id>/: cover.webp and
   * page-NN.webp, one per page (specs in scripts/sources/ai-specs/learn-tales).
   */
  pictures?: true;
  /**
   * The tale has a recording per page, public/learn/tales/<id>/page-NN.mp3
   * (learn/scripts/narrate-tales.ts).
   */
  narrated?: true;
}

const REFRAIN = "מילה ועוד מילה – וככה לומדים!";

export const TALES: readonly Tale[] = [
  {
    id: "ar-clothes-gili-yusuf-wind",
    language: "ar",
    ui: "he",
    theme: "clothes",
    title: "גילי, יוסף והרוח",
    refrain: REFRAIN,
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "🌬️🍋🏠",
        text:
          "בוקר של חורף בחצר, והרוח עושה \"ווּוּוּש!\",\n" +
          "גילי יוצאת מהדלת – ויוסף כבר מחכה בחוץ.\n" +
          "\"היום,\" הוא אומר, \"נלמד מילים של בגדים – כי קר!\"",
        refrain: true,
      },
      {
        art: "👒💨🐈",
        text:
          "ווּש! הרוח חוטפת לגילי את הכובע מהראש,\n" +
          "\"[[قبعة]]!\" צועק יוסף. \"ככה אומרים כובע!\" – ושניהם רצים לתפוס.\n" +
          "ה[[قبعة]] עפה מעל הגדר, מעל עץ הלימון,\n" +
          "ונוחתת – פְּלוֹפּ! – על הראש של החתולה, כמו כתר של מלכה בארמון.",
        refrain: true,
      },
      {
        art: "🧥🧥👵",
        text:
          "תיתא יוצאת מהבית עם מעיל חם ועבה:\n" +
          "\"[[معطف]]! – מעיל! – תלבשו, ילדים, שלא תתקררו!\"\n" +
          "גילי לובשת, יוסף לובש, הכפתורים עד הסנטר,\n" +
          "ועכשיו הם כמו שני דובים קטנים בחצר.",
        refrain: true,
      },
      {
        art: "☂️🌧️👧👦",
        text:
          "טיפ, טיפ – מתחיל גשם, ויוסף פותח משהו גדול ועגול:\n" +
          "\"[[مظلة]]! – מטרייה!\" – והם מתחבאים מתחתיה, קרוב-קרוב.\n" +
          "הגשם מתופף על ה[[مظلة]]: טַם-טַם-טַם,\n" +
          "וגילי חוזרת: \"[[قبعة]] – כובע, [[معطف]] – מעיל, [[مظلة]] – מטרייה. יש!\"",
        refrain: true,
      },
      {
        art: "👢💦🦶",
        text:
          "ספלאש! שלולית! הרגליים נכנסות עמוק – אוי, אוי, אוי!\n" +
          "\"[[أحذية]]!\" צוחק יוסף. \"נעליים! הנעליים שלנו כמו סירות במים!\"\n" +
          "גילי מרימה רגל – שְׁלוּק! – והנעל נשארת בבוץ,\n" +
          "ותיתא קוראת מהחלון: \"יאללה הביתה, לפני שגם אתם תשחו!\"",
        refrain: true,
      },
      {
        art: "🔥👒🧥☂️👢",
        text:
          "בבית, ליד התנור, הכול מתייבש בשורה:\n" +
          "[[قبعة]] – הכובע, [[معطف]] – המעיל, [[مظلة]] – המטרייה, [[أحذية]] – הנעליים.\n" +
          "גילי סופרת: \"ארבע מילים בערבית, ורק בוקר אחד של גשם!\"\n" +
          "והחתולה? עדיין עם הכובע על הראש, כמו מלכה שקטה.",
        refrain: true,
      },
    ],
  },
  {
    id: "ar-objects-yusufs-box",
    language: "ar",
    ui: "he",
    theme: "objects",
    title: "הקופסה של יוסף",
    refrain: REFRAIN,
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "📦🎁",
        text:
          "יוסף מגיע לחצר עם [[صندوق]] גדול וחום – ארגז, קופסה!\n" +
          "\"מה יש בפנים?\" שואלת גילי. \"אולי זאת [[هدية]] – מתנה?\"\n" +
          "\"מתנה מדוד סמיר,\" מחייך יוסף. \"בואי נפתח ביחד!\"",
        refrain: true,
      },
      {
        art: "⚽🐈",
        text:
          "בפנים יש משהו עגול שקופץ: בּוֹינְג, בּוֹינְג!\n" +
          "\"[[كرة]]!\" – כדור! – הוא קופץ מהקופסה ומתגלגל אל החתולה.\n" +
          "החתולה קופצת לאחור, הזנב שלה כמו סימן שאלה,\n" +
          "וגילי ויוסף צוחקים: ה[[كرة]] ניצחה את החתולה!",
        refrain: true,
      },
      {
        art: "📖✏️🖍️",
        text:
          "עכשיו יוצא משהו עם דפים ואותיות וציורים:\n" +
          "\"[[كتاب]]!\" – ספר! – \"ספר של סיפורים!\"\n" +
          "וגם [[قلم]] – עט – ויוסף אומר \"[[رسم]]\" – לצייר – ומצייר על הדף\n" +
          "את גילי עם שתי קוקיות עגולות ושמש גדולה.",
        refrain: true,
      },
      {
        art: "🚂🚗🚌",
        text:
          "בתחתית הקופסה – צפצוף קטן: טוּ-טוּ!\n" +
          "\"[[قطار]]!\" – רכבת! – עם קרונות, אחד, שתיים, שלוש.\n" +
          "ואחריה [[سيارة]] – מכונית אדומה, וגם [[باص]] – אוטובוס צהוב וארוך,\n" +
          "וגילי מסדרת את כולם בשורה: \"עכשיו יש לנו עיר שלמה!\"",
        refrain: true,
      },
      {
        art: "🧺🪢📦🐈",
        text:
          "תיתא יוצאת עם [[سلة]] – סל – מלא פיתות לדרך:\n" +
          "\"יאללה, נוסעים! הרכבת יוצאת!\"\n" +
          "יוסף קושר [[حبل]] – חבל – אל ה[[صندوق]] הריק:\n" +
          "\"זה הקרון הכי גדול, ובו יושבת... החתולה!\"",
        refrain: true,
      },
      {
        art: "🚲🔔🎉",
        text:
          "ובסוף, ליד הגדר, מחכה עוד הפתעה עם גלגלים:\n" +
          "\"[[دراجة]]!\" – אופניים! – כחולים ומבריקים.\n" +
          "גילי סופרת: \"[[كرة]], [[كتاب]], [[قطار]], [[سيارة]], [[باص]] – איזה יום!\"\n" +
          "ויוסף מצלצל בפעמון: \"טְרִינְג! [[هدية]] – זאת המילה של היום!\"",
        refrain: true,
      },
    ],
  },
  {
    id: "ar-feelings-gili-feels",
    language: "ar",
    ui: "he",
    theme: "feelings",
    title: "מה גילי מרגישה היום?",
    refrain: "מילה ועוד מילה – וככה מרגישים!",
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "😊☀️💃",
        text:
          "בבוקר גילי קמה וצוחקת, השמש נכנסת לחלון,\n" +
          "היא יורדת לחצר בריקוד: \"יוסף! אני כל כך שמחה היום!\"\n" +
          "\"[[سعيدة]]!\" אומר יוסף. \"ככה אומרים 'שמחה' – על ילדה שמחה!\"",
        refrain: true,
      },
      {
        art: "💛🐈",
        text:
          "\"ואיך קוראים לשמחה עצמה, לדבר החם הזה שבלב?\"\n" +
          "\"[[سعادة]],\" לוחש יוסף. \"זאת השמחה – שגדלה וגדלה.\"\n" +
          "והחתולה מגרגרת על הגדר – גם לה יש [[سعادة]], כנראה.",
        refrain: true,
      },
      {
        art: "⚽🪴💥😠",
        text:
          "פתאום – בּוּם! הכדור של יוסף עף ושובר עציץ של תיתא,\n" +
          "תיתא מרימה גבות: \"אוּף!\" – והלחיים שלה אדומות.\n" +
          "\"זה [[غضب]],\" לוחש יוסף, \"כעס – כשמישהו קצת רותח.\"\n" +
          "\"סליחה, תיתא!\" – ותיתא נושמת עמוק... וה[[غضب]] כבר נח.",
        refrain: true,
      },
      {
        art: "🌑🗑️😨",
        text:
          "בערב יורדת חשכה, ויש רעש מוזר מאחורי הפח: קְרְר... קְרְר...\n" +
          "גילי נצמדת ליוסף: \"אני מפחדת! מה יש שם בצל?\"\n" +
          "\"את [[خائفة]],\" אומר יוסף, \"ואני קצת גם – זה בסדר.\n" +
          "[[خوف]] – פחד – זה כשהלב דופק מהר.\"",
        refrain: true,
      },
      {
        art: "🔦🐈🦴😂",
        text:
          "יוסף מדליק פנס – ומה מגלים מאחורי הפח?\n" +
          "רק את החתולה, עם עצם ענקית, מגרגרת בנחת!\n" +
          "ה[[خوف]] נעלם, והצחוק חוזר – הָא-הָא-הָא!\n" +
          "\"עכשיו,\" אומרת גילי, \"אני שוב [[سعيدة]], ממש!\"",
        refrain: true,
      },
      {
        art: "🌙🛏️💛",
        text:
          "לפני השינה גילי סופרת את הרגשות של היום:\n" +
          "[[سعادة]] בבוקר, [[غضب]] של תיתא, [[خوف]] ליד הפח –\n" +
          "\"ועכשיו אני [[سعيدة]], כי יש לי חבר בקומה למטה.\"",
        refrain: true,
      },
    ],
  },
  {
    id: "en-social-gili-sam-hello",
    language: "en",
    ui: "he",
    theme: "social",
    title: "גילי וסאם מלונדון",
    refrain: REFRAIN,
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "🚪🧳👋",
        text:
          "דינג-דונג! בדלת עומד סאם, בן הדוד מלונדון, עם מזוודה,\n" +
          "והוא אומר לגילי: \"[[hello]]!\" – \"הֶלוֹ? מה זה?\" – \"זה שלום!\"\n" +
          "\"[[hello]], סאם!\" עונה גילי, ושניהם מחייכים ביחד.",
        refrain: true,
      },
      {
        art: "🍰😋",
        text:
          "אמא מגישה עוגה: \"רוצה, סאם?\" – \"[[yes]]!\" הוא קופץ.\n" +
          "\"[[yes]] זה כן,\" מסבירה גילי, \"כן, הוא רוצה, ועוד איך!\"\n" +
          "\"ואיך מבקשים יפה?\" שואלת אמא. \"[[please]]!\" – בבקשה!",
        refrain: true,
      },
      {
        art: "🙏🍰",
        text:
          "סאם נוגס, הפה מלא קצפת, ואומר לאמא: \"[[thank]] you!\"\n" +
          "\"[[thank]] you זה תודה,\" צוחקת גילי. \"תודה רבה!\"\n" +
          "ועכשיו גם גילי מבקשת עוגה: \"[[please]]!\" – ואומרת: \"[[thank]] you!\"",
        refrain: true,
      },
      {
        art: "🧃💦😳",
        text:
          "פתאום – אוּפְּס! סאם נתקל בכיסא, והמיץ נשפך על הרצפה.\n" +
          "\"[[oh]]!\" הוא קורא – אוי! – \"[[sorry]]! [[sorry]]!\" – סליחה, סליחה!\n" +
          "גילי מביאה סמרטוט: \"לא נורא, סאם, ביחד מנקים מהר!\"",
        refrain: true,
      },
      {
        art: "🧸🎲😄",
        text:
          "כל היום הם משחקים: גילי מלמדת עברית, סאם מלמד אנגלית.\n" +
          "\"[[please]], [[thank]] you, [[sorry]],\" חוזרת גילי. \"אני כבר יודעת המון!\"\n" +
          "\"בבקשה, תודה, סליחה,\" חוזר סאם במבטא הכי מצחיק בעולם.",
        refrain: true,
      },
      {
        art: "🚗🌙👋",
        text:
          "בערב סאם נוסע לבית של סבתא, ומנופף מהחלון:\n" +
          "\"[[bye]], גילי!\" – ביי! – \"[[bye]], סאם! נתראה מחר!\"\n" +
          "וגילי לוחשת לעצמה: \"[[hello]] בבוקר, [[bye]] בערב, ובאמצע – חבר.\"",
        refrain: true,
      },
    ],
  },
  {
    id: "en-clothes-gili-sam-snow",
    language: "en",
    ui: "he",
    theme: "clothes",
    title: "גילי וסאם נוסעים לשלג",
    refrain: REFRAIN,
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "🏔️❄️🚪",
        text:
          "גילי וסאם נוסעים לחרמון, לראות שלג אמיתי!\n" +
          "\"צריך [[clothes]],\" אומרת אמא – בגדים חמים! – ופותחת ארון ענקי.\n" +
          "\"[[clothes]] זה בגדים,\" אומר סאם. \"בואי נתלבש: אחת, שתיים!\"",
        refrain: true,
      },
      {
        art: "🧦👖👕",
        text:
          "קודם [[socks]] – גרביים – אחת כחולה ואחת עם פסים,\n" +
          "אחר כך [[pants]] – מכנסיים – ו-[[shirt]] – חולצה – עם ציור של דגים.\n" +
          "\"[[shirt]], [[pants]], [[socks]],\" סופרת גילי. \"איזה בלגן נעים!\"",
        refrain: true,
      },
      {
        art: "🧥🔘",
        text:
          "על החולצה – [[coat]] – מעיל עבה, ועליו [[button]] גדול – כפתור!\n" +
          "גילי מכפתרת: אחד, שניים, שלושה... \"אוי, כפתור אחד חסר בתור!\"\n" +
          "סאם מחפש ב-[[pocket]] – בכיס – ומוצא אותו שם, עגול וקטן.",
        refrain: true,
      },
      {
        art: "🎩🧢🧣",
        text:
          "על הראש – [[hat]] – כובע צמר עם פונפון מצחיק,\n" +
          "ולסאם [[cap]] – כובע מצחייה – \"כמו של שחקן כדורגל!\"\n" +
          "וסביב הצוואר [[scarf]] – צעיף ארוך-ארוך, שמגיע עד הרצפה כמו נחש.",
        refrain: true,
      },
      {
        art: "👟☂️🐈",
        text:
          "ולרגליים? [[shoes]] – נעליים! גילי נועלת [[shoe]] אחת – נעל אחת...\n" +
          "\"איפה הנעל השנייה?\" – הנה היא, מתחת לחתולה!\n" +
          "ואמא מוסיפה [[umbrella]] – מטרייה – \"למקרה שיירד גשם, או שלג!\"",
        refrain: true,
      },
      {
        art: "⛄❄️👧👦",
        text:
          "בחרמון הכול לבן, וגילי מסתובבת בשלג בריקוד:\n" +
          "\"[[hat]], [[coat]], [[scarf]], [[shoes]] – אני יודעת את כל הבגדים!\"\n" +
          "וסאם צוחק: \"ואת ה-[[dress]] – השמלה – השארנו בבית, כי פה קר מדי!\"",
        refrain: true,
      },
    ],
  },
  {
    id: "ar-pronouns-ana-wenahnu",
    language: "ar",
    ui: "he",
    theme: "pronouns",
    title: "אני, זה ואנחנו",
    refrain: REFRAIN,
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "👦👋",
        text:
          "יוסף שם יד על הלב ואומר: \"[[أنا]] יוסף!\"\n" +
          "[[أنا]] – זה אני.",
      },
      {
        art: "👧👋",
        text:
          "גילי שמה יד על הלב ואומרת: \"[[أنا]] גילי!\"\n" +
          "אני גילי, ואתה יוסף.",
      },
      {
        art: "👦⚽",
        text:
          "יוסף מרים כדור: \"[[هذا]] כדור!\"\n" +
          "[[هذا]] – זה.",
      },
      {
        art: "👧👟",
        text:
          "גילי קושרת את השרוכים לבד.\n" +
          "\"[[نفسها]]!\" אומר יוסף. היא עשתה את זה בעצמה.",
      },
      {
        art: "👦🧥",
        text:
          "יוסף סוגר את המעיל לבד: \"[[نفسي]]!\"\n" +
          "[[نفسي]] – אני בעצמי.",
      },
      {
        art: "👧🤝👦",
        text:
          "גילי ויוסף, יד ביד: \"[[نحن]] חברים!\"\n" +
          "[[نحن]] – אנחנו.",
      },
      {
        art: "⭐",
        text:
          "[[أنا]] – אני. [[هذا]] – זה. [[نحن]] – אנחנו.\n" +
          "[[نفسي]] – אני בעצמי. [[نفسها]] – היא בעצמה.",
        refrain: true,
      },
    ],
  },
  {
    id: "en-pronouns-gili-sam-my-your",
    language: "en",
    ui: "he",
    theme: "pronouns",
    title: "שלי, שלך, שלנו",
    refrain: REFRAIN,
    pictures: true,
    narrated: true,
    pages: [
      {
        art: "👦🐶",
        text:
          "סאם מחבק את הכלב: \"[[my]] dog!\"\n" +
          "[[my]] – שלי. הכלב שלי.",
      },
      {
        art: "👧👦",
        text:
          "סאם מצביע על גילי: \"[[she]] is Gili.\" – [[she]] זה היא.\n" +
          "גילי מצביעה על סאם: \"[[he]] is Sam.\" – [[he]] זה הוא.",
      },
      {
        art: "👧🧢👦",
        text:
          "גילי נותנת לסאם כובע: \"[[your]] hat!\"\n" +
          "[[your]] – שלך. הכובע שלך.",
      },
      {
        art: "🎀⚽",
        text:
          "הסרט של גילי – \"[[her]] ribbon\". [[her]] – שלה.\n" +
          "הכדור של סאם – \"[[his]] ball\". [[his]] – שלו.",
      },
      {
        art: "👫🪁",
        text:
          "דן ונועה באים עם עפיפון. \"[[they]] are Dan and Noa.\" – [[they]] זה הם.\n" +
          "\"[[their]] kite!\" – העפיפון שלהם. \"Let's play with [[them]]!\" – איתם.",
      },
      {
        art: "👧👦👫🌳",
        text:
          "כולם ביחד בגן: \"[[we]] are friends!\" – [[we]] זה אנחנו.\n" +
          "\"[[our]] park!\" – [[our]] זה שלנו. הגן שלנו.",
        refrain: true,
      },
    ],
  },
];

/** The written story for a lesson, in the learner's language, if there is one. */
export function taleFor(language: LanguageCode, ui: LanguageCode, theme: ThemeId): Tale | undefined {
  return TALES.find((tale) => tale.language === language && tale.ui === ui && tale.theme === theme);
}

const TOKEN = /\[\[([^\]]+)\]\]/g;

/** The lesson words a tale uses, in order of first appearance. */
/** Where the tale's drawn pictures are served from (public/learn/tales). */
const TALE_PICTURES = "/learn/tales";

/** The tale's cover picture, when it has drawn pictures. */
export function taleCover(tale: Tale): string | undefined {
  return tale.pictures ? `${TALE_PICTURES}/${tale.id}/cover.webp` : undefined;
}

/** The picture of page `index` (0-based), when the tale has drawn pictures. */
export function talePicture(tale: Tale, index: number): string | undefined {
  if (!tale.pictures || index < 0 || index >= tale.pages.length) return undefined;
  return `${TALE_PICTURES}/${tale.id}/page-${String(index + 1).padStart(2, "0")}.webp`;
}

/** The recording of page `index` (0-based), when the tale is narrated. */
export function taleAudio(tale: Tale, index: number): string | undefined {
  if (!tale.narrated || index < 0 || index >= tale.pages.length) return undefined;
  return `${TALE_PICTURES}/${tale.id}/page-${String(index + 1).padStart(2, "0")}.mp3`;
}

export function taleWords(tale: Tale): string[] {
  const out: string[] = [];
  for (const page of tale.pages) {
    for (const match of page.text.matchAll(TOKEN)) {
      const word = match[1];
      if (word && !out.includes(word)) out.push(word);
    }
  }
  return out;
}

export type TalePiece = { text: string } | { word: string };

/** A page's text cut into plain runs and lesson words. */
export function talePieces(text: string): TalePiece[] {
  const out: TalePiece[] = [];
  let cursor = 0;
  for (const match of text.matchAll(TOKEN)) {
    const at = match.index ?? 0;
    if (at > cursor) out.push({ text: text.slice(cursor, at) });
    out.push({ word: match[1] ?? "" });
    cursor = at + match[0].length;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor) });
  return out;
}
