import type { LanguageCode } from "@learn/lib/lang";
import type { GameStatus } from "@learn/components/games/types";

const WAITING: Readonly<Record<LanguageCode, string>> = {
  he: "עוד אין מספיק מילים עם ציור בשיעורים שלכם כדי לבנות סבב.",
  ar: "لا توجد بعد كلمات كافية لها صور في دروسك لبناء جولة.",
  en: "Your lessons do not have enough words with pictures for a round yet.",
};

/** Live with any item at all; otherwise says which data is missing. */
export function hearStatus(items: number, ui: LanguageCode): GameStatus {
  return items > 0 ? { live: true } : { live: false, waiting: { reason: WAITING[ui] } };
}
