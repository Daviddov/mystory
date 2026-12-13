import "server-only";

/**
 * THE SEAM between the lesson shell and the module that owns lesson content.
 *
 * This folder builds screens. It does not decide that "אני" is a pronoun, that
 * it belongs in lesson 1, or what it means in Arabic — those are judgements
 * about words, and the word-group module makes them. So the shell asks for a
 * `Lesson` (see `src/components/lesson/types.ts`) and renders whatever it gets.
 *
 * WIRED IN. `SOURCE` is `LESSON_SOURCE` from `@learn/lib/lessons`, the adapter over
 * `src/lib/groups` (which words, in which theme, in which order) and
 * `src/lib/meaning` (what can honestly be shown beside each of them). That
 * module's header is the place to read about what it refuses to ship.
 *
 * WHAT THE SHELL DOES AND THE SOURCE DOES NOT:
 *   - stamps each word's `strength` from `learner_words` (`applyStrengths`), so
 *     the source never touches the learner tables;
 *   - splits a group's words into 7-8 word stages (`planStages`), so the source
 *     can hand over "these nineteen words are pronouns" and not care how many
 *     screens that is;
 *   - works out the resume point and the five counters.
 *
 * CACHING. Every page under /lesson reads the session cookie and is therefore
 * per-request by construction. None of them sets `force-dynamic`: that would
 * state the same fact less honestly, and `src/lib/data/session.ts` says why.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { isLanguageCode } from "@learn/lib/lang";
import { LESSON_SOURCE } from "@learn/lib/lessons";
import type { Learner, NikudLevel } from "@learn/lib/types";
import type {
  Lesson,
  LessonOutline,
  LessonProgressRecord,
} from "@learn/components/lesson/types";

/**
 * The target language a lesson teaches, when nothing has chosen one.
 *
 * CONTRACT GAP, NOW CLOSED. `Learner` records `learning` and `uiLanguage`, so
 * `lessonRequestFor` reads them off the learner and these two constants are
 * only the fallback for a learner row written before those fields existed.
 * This is still only a preference passed to the source; the `Lesson` that comes
 * back states its own `targetLanguage` and every screen reads it from there, so
 * a source that teaches something else is rendered correctly, not overridden.
 */
export const DEFAULT_TARGET_LANGUAGE: LanguageCode = "ar";

/**
 * The language the learner reads the app in, when nothing has chosen one.
 * Hebrew: the documented learner is a Hebrew speaker in Israel
 * (docs/ARABIC-SPOKEN.md). See `src/components/lesson/labels.ts`.
 */
export const DEFAULT_UI_LANGUAGE: LanguageCode = "he";

/** What the shell knows about the learner when it asks for a lesson. */
export interface LessonRequest {
  learnerId: string;
  /** Preference, not a verdict: the returned `Lesson` states its own. */
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  /** Follows the learner, never the lesson (architecture rule 3). */
  nikudLevel: NikudLevel;
}

/**
 * What the word-group module has to provide.
 *
 * `progressFor` is optional and answers only what word strength cannot: whether
 * this learner finished the practice, the test and the speaking for each stage.
 * `src/components/lesson/progress.ts` explains why those three cannot be
 * derived from `learner_words` and the other two can.
 */
export interface LessonContentSource {
  listLessons(request: LessonRequest): Promise<LessonOutline[]>;
  getLesson(slug: string, request: LessonRequest): Promise<Lesson | null>;
  progressFor?(slug: string, request: LessonRequest): Promise<LessonProgressRecord | undefined>;
}

/**
 * The word-group module's source. The one line this seam was built for.
 *
 * Assigned through the interface rather than inferred, so if `@learn/lib/lessons`
 * ever drifts from the shape the five screens need, the failure is here with a
 * type error rather than three routes away at render time.
 */
const SOURCE: LessonContentSource | null = LESSON_SOURCE;

export function lessonSource(): LessonContentSource | null {
  return SOURCE;
}

/**
 * The learner's own two languages, falling back to the defaults only where the
 * stored row does not name a language the registry knows.
 */
export function lessonRequestFor(learner: Learner): LessonRequest {
  return {
    learnerId: learner.id,
    targetLanguage: isLanguageCode(learner.learning) ? learner.learning : DEFAULT_TARGET_LANGUAGE,
    uiLanguage: isLanguageCode(learner.uiLanguage) ? learner.uiLanguage : DEFAULT_UI_LANGUAGE,
    nikudLevel: learner.nikudLevel,
  };
}

/** What every /lesson screen needs before it can render anything. */
export interface LessonContext {
  learner: Learner;
  request: LessonRequest;
  source: LessonContentSource;
}

export type LessonLoad =
  | { kind: "ok"; lesson: Lesson; record?: LessonProgressRecord; context: LessonContext }
  /** There is a learner, but no content module is wired in. */
  | { kind: "no-source"; request: LessonRequest }
  /** The content module is wired in and does not have this lesson. */
  | { kind: "missing"; request: LessonRequest };
