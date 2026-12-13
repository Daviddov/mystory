/**
 * The five modes of a lesson, each with its own `done/total`.
 *
 * WHY FIVE COUNTERS AND NOT ONE. One number for "the lesson" hides which of the
 * five things is behind — a learner who has met every word but taken no test
 * and one who has done the opposite would read the same. Five counters are the
 * screen's whole job: the learner sees at a glance where they are in each.
 *
 * `total` is a count of words in every mode, so the five are comparable. Two of
 * the five are derived from word strength and three can only be as good as the
 * progress record they are given; `./progress` says which and why.
 *
 * Each tile is a link to a page, not a tab: a mode is somewhere the learner can
 * land, bookmark and come back to.
 */
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "./labels";
import Meter from "./Meter";
import { isComplete } from "./progress";
import { modeHref } from "./routes";
import styles from "./lesson.module.css";
import { LESSON_MODES } from "./types";
import type { LessonModeId, LessonModeProgress } from "./types";

export interface ModeGridProps {
  slug: string;
  progress: LessonModeProgress;
  uiLanguage: LanguageCode;
  /** Marks the mode the learner is currently inside, when they are inside one. */
  current?: LessonModeId;
}

export default function ModeGrid({ slug, progress, uiLanguage, current }: ModeGridProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);

  return (
    <ul className={styles.modeGrid} dir={ui.dir} lang={ui.code}>
      {LESSON_MODES.map((mode) => {
        const own = progress[mode];
        const done = isComplete(own);
        return (
          <li key={mode}>
            <Link
              className={`${styles.modeTile} ${mode === current ? styles.modeTileCurrent : ""}`}
              href={modeHref(slug, mode)}
              aria-current={mode === current ? "page" : undefined}
            >
              <span className={styles.modeTop}>
                <span className={styles.modeName}>{labels.mode[mode]}</span>
                <span className={`${styles.modeCount} ${done ? styles.modeCountDone : ""}`}>
                  <span aria-hidden="true">{labels.progressOf(own.done, own.total)}</span>
                  <span className={learnStyles.srOnly}>
                    {labels.progressOf(own.done, own.total)}
                    {done ? ` — ${labels.modeComplete}` : ""}
                  </span>
                </span>
              </span>
              <Meter progress={own} />
              <span className={styles.modeLede}>{labels.modeLede[mode]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
