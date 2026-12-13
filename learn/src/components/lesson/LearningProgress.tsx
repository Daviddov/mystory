/**
 * The visible progress element — and the only one in this folder.
 *
 * IT COUNTS LEARNING, NOT LOGINS. Three numbers: words that crossed from
 * unknown to known, stages where every word did, books the learner has opened.
 * Each of those is a thing the learner actually did with the language, and each
 * of them only goes up by doing it.
 *
 * DELIBERATELY ABSENT: a daily streak, points, a league, a daily goal. A streak
 * counts days you opened the app, which is a measure of the app's hold on you
 * and not of what you know; it also punishes the spacing the review scheduler
 * is built on, where a quiet day is the schedule working (see
 * `src/lib/knowledge/review.ts`). docs/ARCHITECTURE.md records the decision
 * under "Product decisions already made, so they are not re-litigated by
 * accident". If a case for one is ever made, it belongs in that document
 * first — not in this file.
 *
 * `booksOpened` is left out of the display entirely when the caller did not
 * load `learner_books`, rather than shown as a zero we cannot stand behind.
 */
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "./labels";
import styles from "./lesson.module.css";
import type { LearningTally } from "./types";

export interface LearningProgressProps {
  tally: LearningTally;
  uiLanguage: LanguageCode;
}

export default function LearningProgress({ tally, uiLanguage }: LearningProgressProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);

  const items: Array<{ key: string; value: string; label: string }> = [
    {
      key: "words",
      value: labels.progressOf(tally.wordsKnown, tally.wordsTotal),
      label: labels.tallyWords,
    },
    {
      key: "stages",
      value: labels.progressOf(tally.stagesDone, tally.stagesTotal),
      label: labels.tallyStages,
    },
  ];
  if (tally.booksOpened !== undefined) {
    items.push({
      key: "books",
      value: tally.booksOpened.toLocaleString(ui.code),
      label: labels.tallyBooks,
    });
  }

  return (
    <section className={learnStyles.section} dir={ui.dir} lang={ui.code} aria-labelledby="tally">
      <h2 className={learnStyles.sectionHead} id="tally">
        {labels.tallyTitle}
      </h2>
      <ul className={styles.tally}>
        {items.map((item) => (
          <li className={styles.tallyItem} key={item.key}>
            <span className={styles.tallyNumber}>{item.value}</span>
            <span className={styles.tallyLabel}>{item.label}</span>
          </li>
        ))}
      </ul>
      <p className={learnStyles.sectionLede}>{labels.tallyNote}</p>
    </section>
  );
}
