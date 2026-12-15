/**
 * THE END OF A MODE, as somewhere to go.
 *
 * Before this, the last stage of a mode offered exactly one control — "back to
 * the lesson" — and a learner who had finished all five modes was offered that
 * same control, from a lesson with nothing left in it. This block replaces it
 * with the real next step and keeps the way back as the quiet link it should
 * always have been.
 *
 * ONE PRIMARY ACTION, as everywhere else in this folder: the first step
 * ./next chose, with the others offered beneath it as links.
 *
 * THE LEAD LINE IS A CLAIM, so it is made only when it is true. "You have
 * finished this part" and "you have finished every part of this lesson" are
 * both read off the lesson's own counters (`modeDone`, `lessonDone` — see
 * ./progress), never off the fact that the learner reached the bottom of a
 * screen. The `words` mode has nothing to finish and renders this block on
 * arrival; a learner who has only scrolled to the end of it gets the heading
 * and the steps with no claim attached.
 *
 * IT IS NEVER EMPTY AND NEVER INVENTED. `nextSteps` returns the lessons index
 * when it has nothing else, so there is always a true way on; a book, a lesson
 * or a game appears only when the caller actually loaded one.
 *
 * Server component. No state, language codes only.
 */
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { flowLabelsFor } from "./flow-labels";
import { labelsFor } from "./labels";
import { BookTitle } from "./LessonBooks";
import { pageNumber } from "./stories";
import type { LessonNext } from "./next";
import { lessonHref } from "./routes";
import styles from "./lesson.module.css";

export interface NextStepProps {
  slug: string;
  /** Best first; the first is the primary action. Never empty. */
  steps: readonly LessonNext[];
  /** This mode's counter is full, by the lesson's own reckoning. */
  modeDone: boolean;
  /** Every one of the five modes is complete, by the lesson's own counters. */
  lessonDone: boolean;
  uiLanguage: LanguageCode;
}

export default function NextStep({
  slug,
  steps,
  modeDone,
  lessonDone,
  uiLanguage,
}: NextStepProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  const [primary, ...rest] = steps;

  // Nothing to say without a step. `nextSteps` guarantees one; this is the
  // guard that keeps a caller's mistake from rendering an empty card.
  if (!primary) return null;

  const lead = lessonDone ? labels.lessonDone : modeDone ? labels.modeComplete : undefined;

  return (
    <section className={styles.nextBlock} dir={ui.dir} lang={ui.code} aria-labelledby="next-title">
      {lead && (
        <p className={styles.nextLead} id="next-lead">
          {lead}
        </p>
      )}
      <p className={styles.nextWhere} id="next-title">
        {labels.nextTitle}
      </p>
      {/* The one step whose control cannot name its target: "open the book"
          says nothing about which book, and the title and the page number are
          content rather than chrome. */}
      {primary.kind === "book" && (
        <p className={learnStyles.cardBody}>
          <BookTitle title={primary.book.bookTitle} /> ·{" "}
          {labels.bookPage(pageNumber(primary.book))}
        </p>
      )}
      <div className={styles.nextActions}>
        <Link className={learnStyles.buttonPrimary} href={primary.href}>
          {actionOf(primary, uiLanguage)}
        </Link>
        {rest.map((step) => (
          <Link className={learnStyles.buttonQuiet} key={keyOf(step)} href={step.href}>
            {actionOf(step, uiLanguage)}
          </Link>
        ))}
        {/* The way back up, no longer the only thing on offer. */}
        <Link className={learnStyles.link} href={lessonHref(slug)}>
          {labels.backToLesson}
        </Link>
      </div>
    </section>
  );
}

function keyOf(step: LessonNext): string {
  if (step.kind === "mode") return `mode:${step.mode}`;
  if (step.kind === "step") return `step:${step.step.id}`;
  return step.kind;
}

/** What the control says. Each kind names its own destination. */
function actionOf(step: LessonNext, uiLanguage: LanguageCode): string {
  const labels = labelsFor(uiLanguage);
  switch (step.kind) {
    case "mode":
      return labels.continueTo(labels.mode[step.mode]);
    case "step":
      return flowLabelsFor(uiLanguage).continueTo(flowLabelsFor(uiLanguage).step[step.step.id]);
    case "lesson":
      return labels.continueTo(`${labels.lesson(step.lesson.number)} — ${step.lesson.title}`);
    case "book":
      return labels.openBook;
    case "game":
      return labels.toGame;
    case "lessons":
      return labels.lessons;
  }
}
