/**
 * "Can the learner read yet?" — a choice on the language screen, kept in a
 * cookie on the device so both the server (which games to list) and the
 * client (whether to say instructions aloud by itself) can read it.
 *
 * A learner who cannot read yet gets games made of pictures and sound only,
 * every instruction said aloud as it appears, and the reading games hidden.
 * Client-safe: the server side is in ./reading-mode.server.
 */
import type { LanguageCode } from "@learn/lib/lang";

export const READING_COOKIE = "learn-reads";
/** The cookie's value for a learner who cannot read yet. */
export const NOT_YET = "no";

/** Client only: the current choice, from the cookie. */
export function readsYetOnClient(): boolean {
  if (typeof document === "undefined") return true;
  return !document.cookie.split(/;\s*/).includes(`${READING_COOKIE}=${NOT_YET}`);
}

/** Client only: remember the choice for a year. */
export function setReadsYet(reads: boolean): void {
  const value = reads ? "yes" : NOT_YET;
  document.cookie = `${READING_COOKIE}=${value}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

export interface ReadingLabels {
  question: string;
  note: string;
  reads: string;
  notYet: string;
  /** On the games screen, when only the no-reading games are shown. */
  gamesFiltered: string;
  change: string;
}

const LABELS: Readonly<Record<LanguageCode, ReadingLabels>> = {
  he: {
    question: "כבר יודעים לקרוא?",
    note: "מי שעוד לא קורא יקבל משחקים של ציורים וקול בלבד, וההוראות יוקראו בקול.",
    reads: "כן, יודעים לקרוא",
    notYet: "עוד לא — רק ציורים וקול",
    gamesFiltered: "מוצגים רק משחקים שלא צריך לקרוא בהם.",
    change: "לשנות",
  },
  ar: {
    question: "هل تعرف القراءة؟",
    note: "من لا يقرأ بعد يحصل على ألعاب بالصور والصوت فقط، وتُقرأ التعليمات بصوت عالٍ.",
    reads: "نعم، أعرف القراءة",
    notYet: "ليس بعد — صور وصوت فقط",
    gamesFiltered: "تظهر فقط الألعاب التي لا تحتاج إلى قراءة.",
    change: "تغيير",
  },
  en: {
    question: "Can you read yet?",
    note: "A learner who cannot read yet gets picture-and-sound games only, with every instruction said aloud.",
    reads: "Yes, I can read",
    notYet: "Not yet — pictures and sound only",
    gamesFiltered: "Only the games that need no reading are shown.",
    change: "Change",
  },
};

export function readingLabelsFor(code: LanguageCode): ReadingLabels {
  return LABELS[code];
}
