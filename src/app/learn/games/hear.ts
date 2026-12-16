import "server-only";

/**
 * The words "שמעו ובחרו ציור" asks: the lesson words that have a picture,
 * from the learner's own lesson onward. Read from the lesson artifacts on
 * disk, not from the library, so the game works whenever the lessons do.
 */
import { lessonRequestFor, lessonSource } from "@/app/learn/lesson/content";
import { buildHearItems } from "@learn/components/games/hear";
import type { HearItem } from "@learn/components/games/types";
import type { LessonWord } from "@learn/components/lesson/types";
import type { Learner, WordState } from "@learn/lib/types";
import { starterOrder } from "./starter";

/** Fewer than this many pictured words and there is no fair round. */
export const MIN_HEAR_WORDS = 4;
/** Words gathered before the round is built: the next lessons fill a small one. */
const WANTED = 40;

export async function loadHearWords(learner: Learner, states: readonly WordState[]): Promise<LessonWord[]> {
  const source = lessonSource();
  if (!source) return [];
  const request = lessonRequestFor(learner);
  try {
    const outlines = await source.listLessons(request);
    const known = new Set(states.map((state) => state.lemma));
    // From the learner's lesson to the end, then the earlier ones.
    const first = starterOrder(outlines, known)[0];
    const sorted = [...outlines].sort((a, b) => a.number - b.number);
    const at = Math.max(0, sorted.findIndex((outline) => outline.slug === first?.slug));
    const order = [...sorted.slice(at), ...sorted.slice(0, at)];
    const out: LessonWord[] = [];
    for (const outline of order) {
      const lesson = await source.getLesson(outline.slug, request);
      for (const word of lesson?.stages.flatMap((stage) => stage.words) ?? []) {
        if (word.picture) out.push(word);
      }
      if (out.length >= WANTED) break;
    }
    return out;
  } catch (error) {
    console.error("[games] could not read the lessons for the hearing game", error);
    return [];
  }
}

export async function loadHearRound(learner: Learner, states: readonly WordState[]): Promise<HearItem[]> {
  const words = await loadHearWords(learner, states);
  if (words.length < MIN_HEAR_WORDS) return [];
  // A new round on every visit: the items travel as props, so a seed taken
  // here cannot differ between the server render and hydration.
  return buildHearItems(words.slice(0, 16), `${learner.id}:${Date.now()}`, { pool: words });
}
