/**
 * The heading of every lesson screen, and the one primary button.
 *
 * THE RESUME BLOCK is the only primary action on the lesson page: one line
 * above it saying what it does ("ממשיכים מאיפה שעצרת" in Hebrew, and its
 * equivalent in the other two) and one button on it ("המשך"). A learner coming
 * back has one obvious thing to press and does not have to remember which of
 * the five modes they were in — `resumePoint` works that out, and the block
 * also names where it is sending them, so the button is never a surprise.
 *
 * Both pieces take their direction from `rulesFor(lesson.uiLanguage)`.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { stagePositions } from "./groups";
import { labelsFor } from "./labels";
import { resumeHref } from "./routes";
import styles from "./lesson.module.css";
import type { Lesson, LessonProgressRecord, ResumePoint } from "./types";

/**
 * `compact` is for the exercise screens: the lesson's name shrinks to one
 * small line so the card the learner works on starts near the top of a phone
 * screen instead of half-way down it. The lede is left out there.
 */
export function LessonHead({
  lesson,
  crumbs,
  compact = false,
}: {
  lesson: Lesson;
  crumbs?: ReactNode;
  compact?: boolean;
}) {
  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  if (compact) {
    return (
      <header className={styles.lessonHeadCompact} dir={ui.dir} lang={ui.code}>
        {crumbs && <nav aria-label={labels.lessons}>{crumbs}</nav>}
        <h1 className={styles.compactTitle}>
          <span className={styles.lessonNumber}>{labels.lesson(lesson.number)}</span>{" "}
          {lesson.title}
        </h1>
      </header>
    );
  }
  return (
    <header className={styles.lessonHead} dir={ui.dir} lang={ui.code}>
      {crumbs && <nav aria-label={labels.lessons}>{crumbs}</nav>}
      <span className={styles.lessonNumber}>{labels.lesson(lesson.number)}</span>
      <h1 className={learnStyles.h1}>{lesson.title}</h1>
      {lesson.lede && <p className={learnStyles.lede}>{lesson.lede}</p>}
    </header>
  );
}

export function ResumeCard({
  lesson,
  resume,
  record,
}: {
  lesson: Lesson;
  resume: ResumePoint;
  record?: LessonProgressRecord;
}) {
  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const positions = stagePositions(lesson.stages);
  const stage = lesson.stages.find((candidate) => candidate.id === resume.stageId);
  const position = stage ? positions.get(stage.id) : undefined;
  const untouched = !record?.resume;

  const where = stage
    ? `${labels.mode[resume.mode]} — ${stage.title ?? labels.group[stage.group]}${
        position ? `, ${labels.stageOf(position.index, position.total)}` : ""
      }`
    : labels.mode[resume.mode];

  return (
    <section className={styles.resume} dir={ui.dir} lang={ui.code} aria-labelledby="resume-lead">
      {/* A learner who has not started yet is not "continuing" anything. */}
      <p className={styles.resumeLead} id="resume-lead">
        {untouched ? labels.modeLede[resume.mode] : labels.resumeLead}
      </p>
      <p className={styles.resumeWhere}>{where}</p>
      <div className={styles.resumeAction}>
        <Link className={learnStyles.buttonPrimary} href={resumeHref(lesson.slug, resume)}>
          {untouched ? labels.start : labels.resume}
        </Link>
      </div>
    </section>
  );
}
