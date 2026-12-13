/**
 * The stages of a lesson, grouped by meaning.
 *
 * GROUPED BY MEANING, NOT BY FREQUENCY — the reason is in `./types` next to
 * `WORD_GROUPS`, and this is where it shows: the headings are "pronouns",
 * "prepositions and conjunctions", "question words", "family", "verbs", and the
 * `1/3` on each row is the stage's position WITHIN ITS GROUP. "Stage 1 of 3" is
 * a statement about one idea's worth of words, so counting it across the whole
 * lesson would say nothing.
 *
 * Each row also carries the stage's own `done/total` for the mode being
 * browsed, because a learner picking a stage wants to know which one they left
 * half finished.
 *
 * The preview line is the stage's first few words in the target language, with
 * its own direction and `lang` — it is what tells the learner which stage this
 * is, faster than the heading does.
 */
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { stageGroups, stagePositions } from "./groups";
import { labelsFor } from "./labels";
import { wordDisplay } from "./marks";
import { stageProgress } from "./progress";
import { stageHref } from "./routes";
import styles from "./lesson.module.css";
import type { Lesson, LessonModeId, LessonProgressRecord, LessonStage } from "./types";

/** Enough words to recognise the stage, few enough to stay on one line. */
const PREVIEW_WORDS = 4;

export interface StageListProps {
  lesson: Lesson;
  /** The mode whose progress the rows show, and where the rows link to. */
  mode: LessonModeId;
  record?: LessonProgressRecord;
}

export default function StageList({ lesson, mode, record }: StageListProps) {
  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const positions = stagePositions(lesson.stages);
  const groups = stageGroups(lesson.stages);

  if (groups.length === 0) {
    return <p className={learnStyles.empty}>{labels.noWords}</p>;
  }

  return (
    <div dir={ui.dir} lang={ui.code}>
      {groups.map(({ group, stages }) => (
        <section className={styles.groupBlock} key={group} aria-labelledby={`group-${group}`}>
          <h2 className={styles.groupHead} id={`group-${group}`}>
            {labels.group[group]}
            <span className={styles.groupMeta}>
              {labels.stageCount(stages.length)} ·{" "}
              {labels.wordCount(stages.reduce((n, stage) => n + stage.words.length, 0))}
            </span>
          </h2>
          <ul className={styles.stageList}>
            {stages.map((stage) => (
              <li key={stage.id}>
                <StageRow
                  lesson={lesson}
                  stage={stage}
                  mode={mode}
                  record={record}
                  position={positions.get(stage.id)?.index ?? 1}
                  positionTotal={positions.get(stage.id)?.total ?? stages.length}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function StageRow({
  lesson,
  stage,
  mode,
  record,
  position,
  positionTotal,
}: {
  lesson: Lesson;
  stage: LessonStage;
  mode: LessonModeId;
  record?: LessonProgressRecord;
  position: number;
  positionTotal: number;
}) {
  const target = rulesFor(lesson.targetLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const progress = stageProgress(stage, mode, record);
  const preview = stage.words
    .slice(0, PREVIEW_WORDS)
    .map((word) => wordDisplay(word, target, true))
    .join(" · ");

  return (
    <Link className={styles.stageRow} href={stageHref(lesson.slug, mode, stage.id)}>
      {/* "1/3": the stage's place in its own meaning group. */}
      <span className={styles.stagePosition}>
        <span aria-hidden="true">{labels.progressOf(position, positionTotal)}</span>
        <span className={learnStyles.srOnly}>{labels.stageOf(position, positionTotal)}</span>
      </span>
      <span className={styles.stageTitle}>{stage.title ?? labels.group[stage.group]}</span>
      <span className={styles.stageCount}>
        <span aria-hidden="true">{labels.progressOf(progress.done, progress.total)}</span>
        <span className={learnStyles.srOnly}>
          {labels.mode[mode]}: {labels.progressOf(progress.done, progress.total)}
        </span>
      </span>
      {preview && (
        <span className={styles.stagePreview} dir={target.dir} lang={target.code}>
          {preview}
          {stage.words.length > PREVIEW_WORDS ? " …" : ""}
        </span>
      )}
    </Link>
  );
}
