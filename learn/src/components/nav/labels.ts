/**
 * The four words the shared navigation needs, in each language the registry
 * knows.
 *
 * Kept here rather than in `src/components/lesson/labels.ts` because the bar
 * is not the lesson shell's chrome: it is shown over the lessons, the games
 * and the shelf, and a module that owns one of those must not own the names of
 * the other two. Same flat, keyed-by-`LanguageCode` arrangement as every other
 * labels table in this project, so adding a fourth language to `src/lib/lang`
 * stops this file compiling until it is named here too.
 *
 * Only the DESTINATIONS are named. No slogan, no counter, no badge: a learner
 * who is two taps from a game needs the word "games", not an advertisement.
 */
import type { LanguageCode } from "@learn/lib/lang";

export interface NavLabels {
  /** The accessible name of the bar itself. */
  label: string;
  lessons: string;
  games: string;
  shelf: string;
  /** The language chooser, which is also the only settings screen there is. */
  settings: string;
  /** The two themes, named by what the button switches TO. */
  bedtime: string;
  day: string;
  /** mystory's name, on the logo of the bar shared with it. */
  siteName: string;
  /** The project switch: which of the two products to be in. */
  products: string;
  library: string;
  learning: string;
}

const HE: NavLabels = {
  label: "ניווט ראשי",
  lessons: "שיעורים",
  games: "משחקים",
  shelf: "ספרים",
  settings: "שפות",
  bedtime: "מצב לילה",
  day: "מצב יום",
  siteName: "הסיפור שלי",
  products: "בחירת אזור",
  library: "ספרייה",
  learning: "לומדים לקרוא",
};

const AR: NavLabels = {
  label: "التنقّل الرئيسي",
  lessons: "الدروس",
  games: "ألعاب",
  shelf: "الكتب",
  settings: "اللغات",
  bedtime: "وضع الليل",
  day: "وضع النهار",
  siteName: "قصتي",
  products: "اختيار القسم",
  library: "المكتبة",
  learning: "نتعلّم القراءة",
};

const EN: NavLabels = {
  label: "Main navigation",
  lessons: "Lessons",
  games: "Games",
  shelf: "Books",
  settings: "Languages",
  bedtime: "Night",
  day: "Day",
  siteName: "My Story",
  products: "Choose a section",
  library: "Library",
  learning: "Learn to read",
};

export const NAV_LABELS: Readonly<Record<LanguageCode, NavLabels>> = { he: HE, ar: AR, en: EN };

export function navLabelsFor(code: LanguageCode): NavLabels {
  return NAV_LABELS[code];
}
