/**
 * /lesson/[slug] — the lesson overview. The screen the learner lands on.
 *
 * A lesson is a PATH: story → word review → games → stories to read → quiz
 * (see @learn/components/lesson/flow for why that order). The screen shows the
 * five steps with the one to do now highlighted, so a learner never has to
 * work out what comes next; the story the lesson opens with is shown inside
 * step 1, with the words it teaches.
 *
 * Under the path: what the learner has learned (words, stages, books), and the
 * lesson's stages for anyone who wants to go to a particular one.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import { lessonGameHref, lessonWordBoard } from "@/app/learn/games/entry";
import learnStyles from "@learn/components/learn/learn.module.css";
import { EXTRA_MODES } from "@learn/components/lesson/flow";
import { labelsFor } from "@learn/components/lesson/labels";
import LearningProgress from "@learn/components/lesson/LearningProgress";
import { LessonHead } from "@learn/components/lesson/LessonHead";
import LessonPath from "@learn/components/lesson/LessonPath";
import Notice from "@learn/components/lesson/Notice";
import { knownLemmasIn, learningTally } from "@learn/components/lesson/progress";
import { LESSON_ROOT } from "@learn/components/lesson/routes";
import StageList from "@learn/components/lesson/StageList";
import { loadFlow, storyChips } from "../flow";
import { loadLesson } from "../load";

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadLesson(slug, { withBooks: true });

  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind !== "ok") {
    return <Notice uiLanguage={result.request.uiLanguage} kind={result.kind} />;
  }

  const { lesson, record, booksOpened } = result;
  const ui = rulesFor(lesson.uiLanguage);
  const labels = labelsFor(lesson.uiLanguage);
  const flow = loadFlow(result.request.learnerId, lesson, record);

  // Offered only when a round could really be built from the words this
  // learner knows — never as a hopeful link into an empty screen.
  const gameHref = lessonWordBoard(
    knownLemmasIn(lesson),
    lesson.targetLanguage,
    lesson.uiLanguage,
  )
    ? lessonGameHref(lesson.slug)
    : undefined;

  return (
    <div>
      <LessonHead lesson={lesson} />

      <LessonPath
        slug={lesson.slug}
        flow={flow}
        story={lesson.story}
        storyChips={storyChips(lesson)}
        targetLanguage={lesson.targetLanguage}
        uiLanguage={lesson.uiLanguage}
        gameHref={gameHref}
        extras={EXTRA_MODES}
      />

      <LearningProgress
        tally={learningTally(lesson, record, booksOpened)}
        uiLanguage={lesson.uiLanguage}
      />

      {/* The stages, with the "words" mode's counts: it is the mode whose
          progress is honest for every learner, because it is derived from word
          strength rather than from a record we may not have. */}
      <StageList lesson={lesson} mode="words" record={record} />

      <nav className={learnStyles.footerNav} aria-label={labels.lessons} dir={ui.dir} lang={ui.code}>
        <Link className={learnStyles.link} href={LESSON_ROOT}>
          {labels.lessons}
        </Link>
      </nav>
    </div>
  );
}
