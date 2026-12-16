/**
 * /lesson/[slug]/story — step 1 of the lesson path: the lesson's story.
 *
 * A library book opens in the study reader, which marks the lesson's words in
 * the text and leads on to the next step (see /learn/read/[slug]); this route
 * only sends the learner there, so "the lesson's story" has one address
 * whatever the story is. A written lesson story (src/lib/lessons/tales) is
 * shown right here, its words as buttons that say them aloud.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import { taleAudio, taleFor, talePicture, talePieces } from "@learn/lib/lessons/tales";
import learnStyles from "@learn/components/learn/learn.module.css";
import { flowLabelsFor } from "@learn/components/lesson/flow-labels";
import { lessonReadHref, stepAfter } from "@learn/components/lesson/flow";
import { labelsFor } from "@learn/components/lesson/labels";
import { LessonHead } from "@learn/components/lesson/LessonHead";
import MarkStep from "@learn/components/lesson/MarkStep";
import Notice from "@learn/components/lesson/Notice";
import { lessonHref } from "@learn/components/lesson/routes";
import TaleView, { type TaleWordView } from "@learn/components/lesson/TaleView";
import styles from "@learn/components/lesson/lesson.module.css";
import flowStyles from "@learn/components/lesson/flow.module.css";
import { isWordGroupId } from "@learn/components/lesson/types";
import { markLessonStep } from "../../actions";
import { loadFlow } from "../../flow";
import { loadLesson } from "../../load";

export default async function LessonStoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadLesson(slug);
  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind !== "ok") {
    return <Notice uiLanguage={result.request.uiLanguage} kind={result.kind} />;
  }

  const { lesson, record } = result;
  const story = lesson.story;
  if (!story) return redirect(lessonHref(lesson.slug));
  if (story.kind === "book" && story.bookSlug) {
    return redirect(lessonReadHref(story.bookSlug, lesson.slug, "story"));
  }

  const tale = isWordGroupId(lesson.slug)
    ? taleFor(lesson.targetLanguage, lesson.uiLanguage, lesson.slug)
    : undefined;
  if (!tale) return redirect(lessonHref(lesson.slug));

  const ui = rulesFor(lesson.uiLanguage);
  const labels = flowLabelsFor(lesson.uiLanguage);
  const lessonLabels = labelsFor(lesson.uiLanguage);

  const words: Record<string, TaleWordView> = {};
  for (const stage of lesson.stages) {
    for (const word of stage.words) {
      words[word.target] = {
        target: word.target,
        shown: word.targetMarked ?? word.target,
        ...(word.translit ? { translit: word.translit } : {}),
        ...(word.meaning ? { meaning: word.meaning } : {}),
      };
    }
  }

  const next = stepAfter(loadFlow(result.request.learnerId, lesson, record), "story");

  return (
    <div>
      <MarkStep mark={markLessonStep.bind(null, lesson.slug, "story", undefined)} />
      <LessonHead
        lesson={lesson}
        compact
        crumbs={
          <ul className={styles.crumbs}>
            <li>
              <Link className={learnStyles.link} href={lessonHref(lesson.slug)}>
                {lessonLabels.backToLesson}
              </Link>
            </li>
          </ul>
        }
      />
      <section dir={ui.dir} lang={ui.code} aria-labelledby="tale-title">
        <h2 className={learnStyles.sectionHead} id="tale-title">
          {tale.title}
        </h2>
        <p className={learnStyles.sectionLede}>
          {labels.taleBy} · {labels.storyUses(story.words.length)}
        </p>
      </section>

      <TaleView
        pages={tale.pages.map((page, index) => {
          const image = talePicture(tale, index);
          const audio = taleAudio(tale, index);
          return {
          art: page.art,
          ...(image ? { image } : {}),
          ...(audio ? { audio } : {}),
          pieces: talePieces(page.text),
          ...(page.refrain ? { refrain: tale.refrain } : {}),
          };
        })}
        words={words}
        targetLanguage={lesson.targetLanguage}
        uiLanguage={lesson.uiLanguage}
        listenLabel={labels.taleListen}
        stopLabel={labels.taleStop}
        endSlot={
          <div className={flowStyles.stepActions} dir={ui.dir} lang={ui.code}>
            <span className={learnStyles.sectionLede}>{labels.taleEnd}</span>
            {next && (
              <Link className={learnStyles.buttonPrimary} href={next.href}>
                {labels.continueTo(labels.step[next.id])}
              </Link>
            )}
            <Link className={learnStyles.link} href={lessonHref(lesson.slug)}>
              {labels.backToLesson}
            </Link>
          </div>
        }
      />
    </div>
  );
}
