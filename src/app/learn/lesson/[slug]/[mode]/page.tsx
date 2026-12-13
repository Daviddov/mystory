/**
 * /lesson/[slug]/[mode] — one of the five modes, and its stages.
 *
 * A mode is a PAGE, not a tab: the learner can land on it, bookmark it and go
 * back to it, and the browser's back button does what they expect. The header
 * carries that mode's own `done/total`, and the stage list carries one
 * `done/total` and one `1/3` per stage, so a learner who left a stage half
 * finished can see which one it was.
 *
 * An unknown mode in the URL is a 404 rather than a redirect to the first mode:
 * a mistyped path should say so, not silently show something else.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import { LessonHead } from "@learn/components/lesson/LessonHead";
import Meter from "@learn/components/lesson/Meter";
import ModeGrid from "@learn/components/lesson/ModeGrid";
import Notice from "@learn/components/lesson/Notice";
import { isComplete, lessonModeProgress, modeProgress } from "@learn/components/lesson/progress";
import { lessonHref } from "@learn/components/lesson/routes";
import StageList from "@learn/components/lesson/StageList";
import styles from "@learn/components/lesson/lesson.module.css";
import { isLessonModeId } from "@learn/components/lesson/types";
import { loadLesson } from "../../load";

export default async function LessonModePage({
  params,
}: {
  params: Promise<{ slug: string; mode: string }>;
}) {
  const { slug, mode } = await params;
  if (!isLessonModeId(mode)) return notFound();

  const result = await loadLesson(slug);
  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind !== "ok") {
    return <Notice uiLanguage={result.request.uiLanguage} kind={result.kind} />;
  }

  const { lesson, record } = result;
  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const progress = modeProgress(lesson, mode, record);

  return (
    <div>
      <LessonHead
        lesson={lesson}
        crumbs={
          <ul className={styles.crumbs}>
            <li>
              <Link className={learnStyles.link} href={lessonHref(lesson.slug)}>
                {labels.backToLesson}
              </Link>
            </li>
          </ul>
        }
      />

      <section className={learnStyles.section} dir={ui.dir} lang={ui.code} aria-labelledby="mode">
        <h2 className={learnStyles.sectionHead} id="mode">
          {labels.mode[mode]}
          <span className={styles.modeCount}>
            <span aria-hidden="true">{labels.progressOf(progress.done, progress.total)}</span>
            <span className={learnStyles.srOnly}>
              {labels.progressOf(progress.done, progress.total)}
              {isComplete(progress) ? ` — ${labels.modeComplete}` : ""}
            </span>
          </span>
        </h2>
        <p className={learnStyles.sectionLede}>{labels.modeLede[mode]}</p>
        <Meter progress={progress} />
      </section>

      <StageList lesson={lesson} mode={mode} record={record} />

      <section className={learnStyles.section} aria-label={labels.parts}>
        <ModeGrid
          slug={lesson.slug}
          progress={lessonModeProgress(lesson, record)}
          uiLanguage={lesson.uiLanguage}
          current={mode}
        />
      </section>
    </div>
  );
}
