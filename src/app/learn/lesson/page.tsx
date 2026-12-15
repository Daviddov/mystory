/**
 * /lesson — the lessons, in order.
 *
 * A lesson is a NAMED UNIT, not a level: "שיעור 1 — האותיות ומילים חשובות". The
 * name is content and arrives from the word-group module with the stage and
 * word counts beside it, so this screen can list the course without loading
 * every word of it.
 *
 * WHAT WAS WRONG WITH IT. Nineteen identical cards, no progress on any of
 * them, nothing to continue from: lesson 1 and lesson 19 read exactly alike,
 * and a returning learner's first need — carry on where I left off — had no
 * control anywhere in the product. A long list of "not done yet" reads as a
 * mountain rather than an invitation.
 *
 * So the screen leads with ONE primary action, and every card carries the one
 * honest number there is: how many of its words this learner knows, counted
 * the same way the lesson screens count it. A card whose count could not be
 * computed — no word store — shows NO progress line rather than a zero, because
 * "you know none of these" and "we could not ask" are different statements.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import Meter from "@learn/components/lesson/Meter";
import Notice from "@learn/components/lesson/Notice";
import { lessonHref } from "@learn/components/lesson/routes";
import styles from "@learn/components/lesson/lesson.module.css";
import type { LessonOutline } from "@learn/components/lesson/types";
import { alphabetLabelsFor } from "../learn/alphabet/labels";
import { ALPHABET_ROOT } from "../learn/alphabet/routes";
import { loadLessonList } from "./load";

export default async function LessonIndexPage() {
  const result = await loadLessonList();
  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind === "no-source") {
    return <Notice uiLanguage={result.request.uiLanguage} kind="no-source" />;
  }

  const ui = rulesFor(result.request.uiLanguage);
  const labels = labelsFor(result.request.uiLanguage);
  const lessons = result.lessons;

  // Where the one primary button goes. A real record of where the learner
  // stopped wins; otherwise the first lesson with a word left to meet; and if
  // every word is known, the first lesson, which is a place to revise.
  const last = result.last;
  const resumeLesson = last
    ? lessons.find((lesson) => lesson.slug === last.slug)
    : undefined;
  const unfinished = lessons.find(
    (lesson) => (lesson.wordsKnown ?? 0) < lesson.wordCount,
  );
  const target = resumeLesson ?? unfinished ?? lessons[0];
  const href =
    // Always the lesson itself: its path says which step is next, which a
    // mode-level resume point cannot (the story and the reading are not modes).
    target ? lessonHref(target.slug) : undefined;

  return (
    <div dir={ui.dir} lang={ui.code}>
      <header className={learnStyles.header}>
        <h1 className={learnStyles.h1}>{labels.lessons}</h1>
        <p className={learnStyles.lede}>{labels.lessonsLede}</p>
        {/* THE ONE WAY IN to /learn/alphabet. A learner is shown Arabic words
            from lesson 1 and the script they are written in is taught there,
            so the link belongs on the screen the course starts from rather
            than only in a URL. */}
        <p>
          <Link className={learnStyles.link} href={ALPHABET_ROOT}>
            {alphabetLabelsFor(result.request.uiLanguage).navLink}
          </Link>
        </p>
      </header>

      {target && href && (
        <section className={styles.resume} aria-labelledby="continue-lead">
          <p className={styles.resumeLead} id="continue-lead">
            {resumeLesson ? labels.resumeLead : labels.startHere}
          </p>
          <p className={styles.resumeWhere}>
            {labels.lesson(target.number)} — {target.title}
          </p>
          <div className={styles.resumeAction}>
            <Link className={learnStyles.buttonPrimary} href={href}>
              {resumeLesson ? labels.resume : labels.start}
              <span className={learnStyles.srOnly}> — {target.title}</span>
            </Link>
          </div>
        </section>
      )}

      {lessons.length === 0 ? (
        <p className={learnStyles.empty}>{labels.noLessons}</p>
      ) : (
        <ul className={styles.lessonList}>
          {lessons.map((lesson) => (
            <li key={lesson.slug}>
              <LessonCard
                lesson={lesson}
                uiLanguage={result.request.uiLanguage}
                current={lesson.slug === target?.slug}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LessonCard({
  lesson,
  uiLanguage,
  current,
}: {
  lesson: LessonOutline;
  uiLanguage: Parameters<typeof labelsFor>[0];
  current: boolean;
}) {
  const labels = labelsFor(uiLanguage);
  const known = lesson.wordsKnown;

  return (
    <Link
      className={current ? `${styles.lessonCard} ${styles.lessonCardCurrent}` : styles.lessonCard}
      href={lessonHref(lesson.slug)}
    >
      <span className={styles.lessonNumber}>{labels.lesson(lesson.number)}</span>
      <span className={styles.lessonCardTitle}>{lesson.title}</span>
      {lesson.lede && <span className={learnStyles.cardBody}>{lesson.lede}</span>}
      {lesson.storyTitle && (
        <span className={learnStyles.cardBody}>
          <span aria-hidden="true">📖 </span>
          {lesson.storyTitle}
        </span>
      )}
      <span className={learnStyles.cardBody}>
        {labels.stageCount(lesson.stageCount)} · {labels.wordCount(lesson.wordCount)}
      </span>
      {/* Absent, not zero: see the header. A lesson whose count we could not
          compute simply shows nothing here. */}
      {known !== undefined && (
        <>
          <span className={styles.lessonProgressText}>
            {labels.wordsKnownOf(known, lesson.wordCount)}
          </span>
          <Meter progress={{ done: known, total: lesson.wordCount }} />
        </>
      )}
    </Link>
  );
}
