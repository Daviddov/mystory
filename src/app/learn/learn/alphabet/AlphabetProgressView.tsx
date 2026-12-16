"use client";

/**
 * The index's resume box and stage list, with the device's saved progress:
 * a "continue from where you stopped" button, a bar of finished stages, and a
 * mark on every stage card that was finished or is next.
 *
 * Before the saved progress is read (server render, hydration) it shows what
 * a first visit shows: start from stage one, no marks.
 */
import Link from "next/link";
import { useEffect } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { SCRIPT_LANGUAGE } from "@learn/lib/alphabet";
import learnStyles from "@learn/components/learn/learn.module.css";
import lessonStyles from "@learn/components/lesson/lesson.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import { alphabetLabelsFor } from "./labels";
import { alphabetStageHref } from "./routes";
import {
  markStageVisited,
  resetAlphabetProgress,
  stageToResume,
  useAlphabetProgress,
} from "./progress";
import styles from "./alphabet.module.css";

export interface StageSummary {
  id: string;
  number: number;
  letters: readonly string[];
}

export function AlphabetResume({
  stages,
  uiLanguage,
}: {
  stages: readonly StageSummary[];
  uiLanguage: LanguageCode;
}) {
  const progress = useAlphabetProgress();
  const script = rulesFor(SCRIPT_LANGUAGE);
  const labels = labelsFor(uiLanguage);
  const own = alphabetLabelsFor(uiLanguage);
  const ids = stages.map((stage) => stage.id);

  const started = progress !== null && (progress.last !== null || progress.done.length > 0);
  const doneCount = progress ? ids.filter((id) => progress.done.includes(id)).length : 0;
  const resumeId = progress ? stageToResume(ids, progress) : ids[0];
  const target = stages.find((stage) => stage.id === (started ? resumeId : ids[0]));
  const allDone = started && resumeId === null;
  const percent = stages.length ? Math.round((doneCount / stages.length) * 100) : 0;

  return (
    <section className={lessonStyles.resume} aria-labelledby="alphabet-start">
      <p className={lessonStyles.resumeLead} id="alphabet-start">
        {allDone ? own.allDone : started ? labels.resumeLead : labels.startHere}
      </p>

      {started && (
        <div className={styles.progressLine}>
          <span className={lessonStyles.meter} aria-hidden="true">
            <span
              className={`${lessonStyles.meterFill} ${allDone ? lessonStyles.meterFillDone : ""}`}
              style={{ inlineSize: `${percent}%` }}
            />
          </span>
          <span className={lessonStyles.lessonProgressText}>
            {own.stagesDone(doneCount, stages.length)}
          </span>
        </div>
      )}

      {target && (
        <p className={lessonStyles.resumeWhere}>
          {started && !allDone && (
            <span className={styles.resumeStage}>{labels.stageOf(target.number, stages.length)} · </span>
          )}
          <span dir={script.dir} lang={script.code}>
            {target.letters.join(" ")}
          </span>
        </p>
      )}

      <div className={lessonStyles.resumeAction}>
        {target && !allDone && (
          <Link className={learnStyles.buttonPrimary} href={alphabetStageHref(target.id)}>
            {started ? own.continueStage : own.firstStage}
          </Link>
        )}
        {allDone && stages[0] && (
          <Link className={learnStyles.buttonPrimary} href={alphabetStageHref(stages[0].id)}>
            {own.reviewFromStart}
          </Link>
        )}
        {started && (
          <button className={`${learnStyles.link} ${styles.resetLink}`} type="button" onClick={resetAlphabetProgress}>
            {own.resetProgress}
          </button>
        )}
      </div>
    </section>
  );
}

/** One stage card, marked finished or "you are here" from the saved progress. */
export function AlphabetStageList({
  stages,
  uiLanguage,
}: {
  stages: readonly StageSummary[];
  uiLanguage: LanguageCode;
}) {
  const progress = useAlphabetProgress();
  const script = rulesFor(SCRIPT_LANGUAGE);
  const labels = labelsFor(uiLanguage);
  const own = alphabetLabelsFor(uiLanguage);
  const ids = stages.map((stage) => stage.id);
  const started = progress !== null && (progress.last !== null || progress.done.length > 0);
  const resumeId = started && progress ? stageToResume(ids, progress) : null;

  return (
    <ul className={lessonStyles.lessonList}>
      {stages.map((stage) => {
        const done = progress?.done.includes(stage.id) ?? false;
        const current = stage.id === resumeId;
        return (
          <li key={stage.id}>
            <Link
              className={current ? lessonStyles.lessonCardCurrent : lessonStyles.lessonCard}
              href={alphabetStageHref(stage.id)}
              aria-current={current ? "step" : undefined}
            >
              <span className={lessonStyles.lessonNumber}>
                {labels.stageOf(stage.number, stages.length)}
                {done && <span className={styles.stageDone}> ✓ {own.stageDone}</span>}
                {current && !done && <span className={styles.stageHere}> · {own.youAreHere}</span>}
              </span>
              <span className={styles.letterStrip} dir={script.dir} lang={script.code}>
                {stage.letters.join(" ")}
              </span>
              <span className={learnStyles.cardBody}>{own.stageLetters(stage.letters.length)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The stage screen's own strip: every stage as a numbered step, finished ones
 * ticked, this one marked, so a learner can move back and forth between
 * stages. Opening a stage records it as the place to continue from.
 */
export function AlphabetStageNav({
  stages,
  currentId,
  uiLanguage,
}: {
  stages: readonly StageSummary[];
  currentId: string;
  uiLanguage: LanguageCode;
}) {
  const progress = useAlphabetProgress();
  const labels = labelsFor(uiLanguage);
  const own = alphabetLabelsFor(uiLanguage);
  const ui = rulesFor(uiLanguage);

  useEffect(() => {
    markStageVisited(currentId);
  }, [currentId]);

  return (
    <nav aria-label={own.stagesNav} dir={ui.dir} lang={ui.code}>
      <ol className={styles.stageNav}>
        {stages.map((stage) => {
          const done = progress?.done.includes(stage.id) ?? false;
          const here = stage.id === currentId;
          const className = [
            styles.stageNavItem,
            done ? styles.stageNavDone : "",
            here ? styles.stageNavHere : "",
          ].join(" ");
          return (
            <li key={stage.id}>
              <Link
                className={className}
                href={alphabetStageHref(stage.id)}
                aria-current={here ? "page" : undefined}
                aria-label={`${labels.stageOf(stage.number, stages.length)}${done ? ` — ${own.stageDone}` : ""}`}
              >
                {done ? "✓" : stage.number.toLocaleString(ui.code)}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
