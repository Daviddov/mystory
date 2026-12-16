/**
 * /lesson/[slug]/[mode]/[stage] — one stage of 7-8 words, in one of the five
 * modes.
 *
 * WHICH SCREEN EACH MODE GETS, and why they are not all the same:
 *
 *   לימוד (learn)    one word at a time, large, marked, with its audio and its
 *                    one-line note. A first meeting, reported as `met`.
 *   מילים (words)    the whole stage as rows: meaning on one side, word on the
 *                    other, audio at the end. Nothing to answer; this is the
 *                    page a learner comes back to.
 *   תרגול (practice) the meaning, and the word to pick out of its own stage's
 *                    siblings, answered straight away.
 *   מבחן (test)      the word, and the meaning to pick, with the answers held
 *                    back to the end.
 *   דיבור (speak)    listen and say it. Nothing is scored, and the screen says
 *                    so rather than letting a tick be read as a verdict.
 *
 * MARKS. The teaching modes always show them — being able to pronounce the word
 * is the point. The asking modes follow the learner's `nikudLevel`, because
 * recognising the plain spelling is what running text demands and marks shown
 * to a reader past needing them measurably slow reading down (architecture
 * rule 3). `marksShownIn` is the single place that decides.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { findStage, stagePositions } from "@learn/components/lesson/groups";
import { labelsFor } from "@learn/components/lesson/labels";
import { LessonHead } from "@learn/components/lesson/LessonHead";
import Notice from "@learn/components/lesson/Notice";
import { marksShownIn, stageProgress } from "@learn/components/lesson/progress";
import { lessonHref, modeHref, stageHref } from "@learn/components/lesson/routes";
import StageQuiz from "@learn/components/lesson/StageQuiz";
import StageSpeak from "@learn/components/lesson/StageSpeak";
import StageWalk from "@learn/components/lesson/StageWalk";
import { WordRows } from "@learn/components/lesson/WordRow";
import NextStep from "@learn/components/lesson/NextStep";
import { lessonIsDone, nextSteps } from "@learn/components/lesson/next";
import type { NextFacts } from "@learn/components/lesson/next";
import styles from "@learn/components/lesson/lesson.module.css";
import { isLessonModeId } from "@learn/components/lesson/types";
import type { Lesson, LessonModeId, LessonStage } from "@learn/components/lesson/types";
import { loadLesson } from "../../../load";
import { loadNextFacts } from "../../../next";
import { finishStage } from "./actions";
import HearPick from "@learn/components/games/HearPick";
import { buildHearItems, pictureWords } from "@learn/components/games/hear";
import { readsYet } from "@learn/lib/reading-mode.server";

/**
 * The stage's own name, or nothing when it would only repeat the lesson's.
 * Comparison is on the exact strings, which are both content from the same
 * source: no normalizing, no language-specific trimming.
 */
function stageHeading(stageName: string, lessonTitle: string): string | undefined {
  return stageName === lessonTitle ? undefined : stageName;
}

export default async function LessonStagePage({
  params,
}: {
  params: Promise<{ slug: string; mode: string; stage: string }>;
}) {
  const { slug, mode, stage: stageId } = await params;
  if (!isLessonModeId(mode)) return notFound();

  const result = await loadLesson(slug);
  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind !== "ok") {
    return <Notice uiLanguage={result.request.uiLanguage} kind={result.kind} />;
  }

  const { lesson, record } = result;
  const stage = findStage(lesson, stageId);
  if (!stage) {
    return (
      <Notice
        uiLanguage={lesson.uiLanguage}
        kind="missing"
        backHref={modeHref(lesson.slug, mode)}
      />
    );
  }

  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const position = stagePositions(lesson.stages).get(stage.id);
  const stageName = stageHeading(stage.title ?? labels.group[stage.group], lesson.title);
  const progress = stageProgress(stage, mode, record);
  const showMarks = marksShownIn(mode, lesson);

  // THE END OF THE MODE is the only place that needs to know what else there
  // is, so it is the only place that pays for it: everywhere else the next
  // step is the next stage and `loadNextFacts` is never called.
  const atEnd = lesson.stages[lesson.stages.length - 1]?.id === stage.id;
  const facts = atEnd ? await loadNextFacts(lesson, result.request, record, mode) : undefined;
  const after = <AfterStage lesson={lesson} stage={stage} mode={mode} facts={facts} />;

  // A learner who cannot read yet practises by ear: hear a word of the stage,
  // tap its picture. Wrong pictures may come from the rest of the lesson.
  // Only when the stage has at least two pictured words to ask.
  const hearItems =
    mode === "practice" && !(await readsYet()) && pictureWords(stage.words).length >= 2
      ? buildHearItems(stage.words, `${stage.id}:${Date.now()}`, {
          pool: lesson.stages.flatMap((other) => other.words),
          max: stage.words.length,
        })
      : [];

  return (
    <div>
      <LessonHead
        lesson={lesson}
        compact
        crumbs={
          <ul className={styles.crumbs}>
            <li>
              <Link className={learnStyles.link} href={lessonHref(lesson.slug)}>
                {labels.backToLesson}
              </Link>
            </li>
            <li>
              <Link className={learnStyles.link} href={modeHref(lesson.slug, mode)}>
                {labels.mode[mode]}
              </Link>
            </li>
          </ul>
        }
      />

      {/* The heading says what this screen adds to the one above it, and no
          more. A lesson IS a theme here, so the stage's group name is usually
          the lesson's own title — printing it again directly under the <h1>
          said "חיות" twice and told the learner nothing. The position and the
          mode counter are what is new, so when the name would repeat, only
          those are shown. */}
      <section className={styles.stageSection} dir={ui.dir} lang={ui.code} aria-labelledby="stage">
        <h2 className={learnStyles.sectionHead} id="stage">
          {stageName ?? labels.mode[mode]}
          {position && (
            <span className={styles.groupMeta}>
              {labels.stageOf(position.index, position.total)} ·{" "}
              {/* The mode's name is in the heading already when the stage has
                  no name of its own; saying it twice is noise. */}
              {stageName ? `${labels.mode[mode]} ` : ""}
              {labels.progressOf(progress.done, progress.total)}
            </span>
          )}
        </h2>
      </section>

      {mode === "learn" && (
        <StageWalk
          stage={stage}
          targetLanguage={lesson.targetLanguage}
          uiLanguage={lesson.uiLanguage}
          onFinish={finishStage.bind(null, slug)}
          afterSlot={after}
        />
      )}

      {mode === "words" && (
        <section dir={ui.dir} lang={ui.code}>
          <WordRows
            words={stage.words}
            label={labels.wordsInStage}
            targetLanguage={lesson.targetLanguage}
            uiLanguage={lesson.uiLanguage}
          />
          {after}
        </section>
      )}

      {hearItems.length > 0 && (
        <HearPick
          items={hearItems}
          targetLanguage={lesson.targetLanguage}
          uiLanguage={lesson.uiLanguage}
          stageId={stage.id}
          onFinish={finishStage.bind(null, slug)}
          afterSlot={after}
        />
      )}

      {(mode === "test" || (mode === "practice" && hearItems.length === 0)) && (
        <StageQuiz
          stage={stage}
          mode={mode}
          targetLanguage={lesson.targetLanguage}
          uiLanguage={lesson.uiLanguage}
          showMarks={showMarks}
          onFinish={finishStage.bind(null, slug)}
          afterSlot={after}
        />
      )}

      {mode === "speak" && (
        <StageSpeak
          stage={stage}
          targetLanguage={lesson.targetLanguage}
          uiLanguage={lesson.uiLanguage}
          onFinish={finishStage.bind(null, slug)}
          afterSlot={after}
        />
      )}
    </div>
  );
}

/**
 * Where a finished stage goes.
 *
 * ONE PRIMARY ACTION. This used to be three controls side by side — "next"
 * filled, "back to the parts of the lesson" outlined, "back to the lesson" as
 * a link — and the last two are the same idea twice: both go back up, one
 * level apart. A learner finishing a stage has one obvious next step, and the
 * way back up is a quiet link beside it, not a competing button.
 *
 * MID-MODE that step is the next stage, and nothing else needs loading.
 *
 * AT THE END OF THE MODE there is no next stage, and until now the only thing
 * on offer was the way back up — from a lesson which, once all five modes were
 * done, had nothing left in it either. That was the end of the product: a
 * learner who finished was handed a loop. So the end of a mode now offers what
 * there actually is — another mode, the next lesson, a book of the library
 * whose page uses these words, or a game made of them — decided by
 * `nextSteps` and loaded by `loadNextFacts`. `facts` is absent mid-mode, and
 * absent at the end only if a caller forgot to load them, in which case the
 * screen falls back to the way back up rather than to nothing.
 */
function AfterStage({
  lesson,
  stage,
  mode,
  facts,
}: {
  lesson: Lesson;
  stage: LessonStage;
  mode: LessonModeId;
  /** Only at the end of the mode; see the page body. */
  facts?: NextFacts;
}) {
  const labels = labelsFor(lesson.uiLanguage);
  const at = lesson.stages.findIndex((candidate) => candidate.id === stage.id);
  const next = at >= 0 ? lesson.stages[at + 1] : undefined;

  if (next) {
    return (
      <div className={styles.actions}>
        <Link className={learnStyles.buttonPrimary} href={stageHref(lesson.slug, mode, next.id)}>
          {labels.next}
        </Link>
        <Link className={learnStyles.link} href={lessonHref(lesson.slug)}>
          {labels.backToLesson}
        </Link>
      </div>
    );
  }

  if (!facts) {
    return (
      <div className={styles.actions}>
        <Link className={learnStyles.buttonPrimary} href={lessonHref(lesson.slug)}>
          {labels.backToLesson}
        </Link>
      </div>
    );
  }

  return (
    <NextStep
      slug={lesson.slug}
      steps={nextSteps(lesson, mode, facts)}
      // Both claims come from the lesson's own counters, not from the learner
      // having reached the end of a screen: see NextStep's header.
      modeDone={!facts.unfinished.includes(mode)}
      lessonDone={lessonIsDone(facts)}
      uiLanguage={lesson.uiLanguage}
    />
  );
}
