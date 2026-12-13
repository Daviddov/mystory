/**
 * /lesson/[slug] — the lesson overview. The screen the learner lands on.
 *
 * Four things, in this order, because that is the order a returning learner
 * needs them:
 *
 *  1. THE RESUME BLOCK. One line saying what it is — "ממשיכים מאיפה שעצרת" — and
 *     one primary button, "המשך". A learner coming back should not have to
 *     remember which of the five modes they were in, and the block names where
 *     it is sending them so the button is never a surprise.
 *  2. THE FIVE MODES, each with its own `done/total`. Five counters rather than
 *     one, so the learner sees at a glance where they are in each.
 *  3. WHAT THEY HAVE LEARNED: words known, stages finished, books opened. The
 *     one progress element, and it counts learning, not days.
 *  4. THE STAGES, grouped by meaning, each with its `1/3`.
 *  5. WHERE THE LESSON LEADS: the books of the library whose pages use these
 *     words, and — when one can be built from the words this learner knows —
 *     a game made of them.
 *
 * WHY 5 IS ON THIS SCREEN AT ALL. Until it was, a lesson was a closed loop:
 * lesson, mode, stage, back to the lesson, and at the end of all five modes
 * nothing. src/lib/stories had known since it was built which corpus pages use
 * a lesson's words and no screen in the app had ever asked it. The books
 * section is that question, asked. It sits under the stages because it is what
 * the stages are FOR — the words are taught so they can be met in a real
 * sentence — and a lesson the library does not cover says so in a sentence
 * rather than showing an empty box (see src/components/lesson/LessonBooks).
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import { lessonGameHref, lessonWordBoard } from "@/app/learn/games/entry";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import LearningProgress from "@learn/components/lesson/LearningProgress";
import LessonBooks from "@learn/components/lesson/LessonBooks";
import { LessonHead, ResumeCard } from "@learn/components/lesson/LessonHead";
import ModeGrid from "@learn/components/lesson/ModeGrid";
import Notice from "@learn/components/lesson/Notice";
import {
  knownLemmasIn,
  learningTally,
  lessonModeProgress,
  resumePoint,
} from "@learn/components/lesson/progress";
import { LESSON_ROOT } from "@learn/components/lesson/routes";
import StageList from "@learn/components/lesson/StageList";
import styles from "@learn/components/lesson/lesson.module.css";
import { lessonBookOffer } from "../books";
import { loadLesson } from "../load";

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadLesson(slug, { withBooks: true });

  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind !== "ok") {
    return <Notice uiLanguage={result.request.uiLanguage} kind={result.kind} />;
  }

  const { lesson, record, booksOpened } = result;
  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const progress = lessonModeProgress(lesson, record);

  // Both of these are in-memory: the story index for the books, the glossary
  // for the board. Neither adds a database query to this screen.
  const books = lessonBookOffer(lesson);
  // Offered only when a round could really be built from the words this
  // learner knows — never as a hopeful link into an empty screen.
  const gameHref = lessonWordBoard(
    knownLemmasIn(lesson),
    lesson.targetLanguage,
    lesson.uiLanguage,
  )
    ? lessonGameHref(lesson.slug)
    : undefined;

  return (
    <div>
      <LessonHead lesson={lesson} />

      <ResumeCard lesson={lesson} resume={resumePoint(lesson, record)} record={record} />

      <h2 className={learnStyles.srOnly} dir={ui.dir} lang={ui.code}>
        {labels.parts}
      </h2>
      <ModeGrid slug={lesson.slug} progress={progress} uiLanguage={lesson.uiLanguage} />

      <LearningProgress
        tally={learningTally(lesson, record, booksOpened)}
        uiLanguage={lesson.uiLanguage}
      />

      {/* The stages, with the "words" mode's counts: it is the mode whose
          progress is honest for every learner, because it is derived from word
          strength rather than from a record we may not have. */}
      <StageList lesson={lesson} mode="words" record={record} />

      {/* Where the lesson leads. The books are the point of the product; the
          game is review of the same words in another shape, and it appears
          only when src/app/games can actually build it. */}
      <LessonBooks
        offer={books}
        targetLanguage={lesson.targetLanguage}
        uiLanguage={lesson.uiLanguage}
      />

      {gameHref && (
        <div className={styles.actions} dir={ui.dir} lang={ui.code}>
          <Link className={learnStyles.buttonQuiet} href={gameHref}>
            {labels.toGame}
          </Link>
        </div>
      )}

      <nav className={learnStyles.footerNav} aria-label={labels.lessons} dir={ui.dir} lang={ui.code}>
        <Link className={learnStyles.link} href={LESSON_ROOT}>
          {labels.lessons}
        </Link>
      </nav>
    </div>
  );
}
