/**
 * The lesson path: five numbered steps, one of them marked "now", each with
 * its own button. Replaces the resume card and the five equal mode tiles on
 * the lesson overview: a learner should never have to work out what to do
 * next. See ./flow for the order and why.
 */
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { flowLabelsFor } from "./flow-labels";
import type { FlowStep } from "./flow";
import { flowIsDone } from "./flow";
import { labelsFor } from "./labels";
import { modeHref } from "./routes";
import styles from "./flow.module.css";
import type { LessonModeId, LessonStorySummary } from "./types";

export interface LessonPathProps {
  slug: string;
  flow: readonly FlowStep[];
  story?: LessonStorySummary;
  /** The story's words as the learner should see them (pointed where possible). */
  storyChips: readonly string[];
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  /** The word games of /learn/games for this lesson, when a board can be built. */
  gameHref?: string;
  /** The modes beside the path. */
  extras: readonly LessonModeId[];
}

export default function LessonPath({
  slug,
  flow,
  story,
  storyChips,
  targetLanguage,
  uiLanguage,
  gameHref,
  extras,
}: LessonPathProps) {
  const ui = rulesFor(uiLanguage);
  const target = rulesFor(targetLanguage);
  const labels = flowLabelsFor(uiLanguage);
  const lessonLabels = labelsFor(uiLanguage);

  return (
    <section dir={ui.dir} lang={ui.code} aria-labelledby="path-title">
      <h2 className={learnStyles.sectionHead} id="path-title">
        {labels.pathTitle}
      </h2>
      {flowIsDone(flow) && <p className={styles.allDone}>{labels.allDone}</p>}
      <ol className={styles.path}>
        {flow.map((step, index) => (
          <li
            key={step.id}
            className={styles.step}
            data-state={step.state}
            aria-current={step.state === "next" ? "step" : undefined}
          >
            <span className={styles.badge} aria-hidden="true">
              {step.state === "done" ? "✓" : index + 1}
            </span>
            <div className={styles.stepTop}>
              <h3 className={styles.stepName}>{labels.step[step.id]}</h3>
              <span className={styles.stepState}>
                {[
                  step.state === "done" ? labels.done : step.state === "next" ? labels.now : "",
                  step.progress
                    ? lessonLabels.progressOf(step.progress.done, step.progress.total)
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className={learnStyles.srOnly}>{labels.stepOf(index + 1, flow.length)}</span>
            </div>
            <p className={styles.stepLede}>{labels.stepLede[step.id]}</p>

            {step.id === "story" && story && (
              <div>
                <div className={styles.storyCard}>
                  {story.image && (
                    <img className={styles.storyImage} src={story.image} alt="" />
                  )}
                  <div>
                    <p className={styles.storyTitle}>{story.title}</p>
                    <p className={styles.storyMeta}>
                      {story.kind === "tale" ? `${labels.taleBy} · ` : ""}
                      {labels.storyUses(story.words.length)}
                    </p>
                  </div>
                </div>
                {storyChips.length > 0 && (
                  <ul className={styles.chips} lang={target.code} dir={target.dir}>
                    {storyChips.map((chip) => (
                      <li className={styles.chip} key={chip}>
                        {chip}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className={styles.stepActions}>
              <Link
                className={step.state === "next" ? learnStyles.buttonPrimary : learnStyles.buttonQuiet}
                href={step.href}
              >
                {step.state === "done" ? `${labels.stepAction[step.id]} · ${labels.again}` : labels.stepAction[step.id]}
              </Link>
              {step.id === "games" && gameHref && (
                <Link className={learnStyles.link} href={gameHref}>
                  {labels.toGames}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ol>

      {extras.length > 0 && (
        <nav aria-label={labels.extras}>
          <h3 className={learnStyles.srOnly}>{labels.extras}</h3>
          <div className={styles.extras}>
            {extras.map((mode) => (
              <Link key={mode} className={learnStyles.buttonQuiet} href={modeHref(slug, mode)}>
                {lessonLabels.mode[mode]}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </section>
  );
}
