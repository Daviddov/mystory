/**
 * /lesson/[slug]/books — step 4 of the lesson path: stories to read.
 *
 * Whole library books that use the lesson's words, simplest and richest
 * first (src/lib/lessons/anchor ranks them), never the lesson's own opening
 * story. Each opens in the study reader with the lesson's words marked.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import { mediaUrl } from "@learn/lib/media/url";
import learnStyles from "@learn/components/learn/learn.module.css";
import { flowLabelsFor } from "@learn/components/lesson/flow-labels";
import { lessonReadHref, stepAfter } from "@learn/components/lesson/flow";
import { labelsFor } from "@learn/components/lesson/labels";
import { LessonHead } from "@learn/components/lesson/LessonHead";
import Notice from "@learn/components/lesson/Notice";
import { lessonHref } from "@learn/components/lesson/routes";
import styles from "@learn/components/lesson/lesson.module.css";
import flowStyles from "@learn/components/lesson/flow.module.css";
import { lessonReading } from "../../books";
import { loadFlow } from "../../flow";
import { loadLesson } from "../../load";

export default async function LessonBooksPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await loadLesson(slug);
  if (result.kind === "no-learner") return redirect("/learn/learn/language");
  if (result.kind !== "ok") {
    return <Notice uiLanguage={result.request.uiLanguage} kind={result.kind} />;
  }

  const { lesson, record } = result;
  const ui = rulesFor(lesson.uiLanguage);
  const target = rulesFor(lesson.targetLanguage);
  const labels = flowLabelsFor(lesson.uiLanguage);
  const lessonLabels = labelsFor(lesson.uiLanguage);
  const books = lessonReading(lesson);
  if (books.length === 0) return redirect(lessonHref(lesson.slug));

  const shown = new Map<string, string>();
  for (const stage of lesson.stages) {
    for (const word of stage.words) shown.set(word.target, word.targetMarked ?? word.target);
  }
  const next = stepAfter(loadFlow(result.request.learnerId, lesson, record), "reading");

  return (
    <div>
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
      <section dir={ui.dir} lang={ui.code} aria-labelledby="reading-title">
        <h2 className={learnStyles.sectionHead} id="reading-title">
          {labels.readingTitle}
        </h2>
        <p className={learnStyles.sectionLede}>{labels.readingLede}</p>

        <ul className={flowStyles.books}>
          {books.map((book) => {
            const image = mediaUrl(book.image);
            return (
              <li className={flowStyles.book} key={book.bookId}>
                {image && (
                  <img className={flowStyles.bookImage} src={image} alt="" loading="lazy" />
                )}
                <p className={flowStyles.storyTitle}>{book.title}</p>
                <p className={flowStyles.storyMeta}>
                  {labels.bookWords(book.words.length)} · {labels.pages(book.pages)}
                </p>
                <ul className={flowStyles.chips} lang={target.code} dir={target.dir}>
                  {book.words.map((word) => (
                    <li className={flowStyles.chip} key={word}>
                      {shown.get(word) ?? word}
                    </li>
                  ))}
                </ul>
                <div className={flowStyles.stepActions}>
                  <Link
                    className={learnStyles.buttonPrimary}
                    href={lessonReadHref(book.slug, lesson.slug, "reading")}
                  >
                    {labels.readStory}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>

        <div className={flowStyles.stepActions}>
          {next && (
            <Link className={learnStyles.buttonQuiet} href={next.href}>
              {labels.continueTo(labels.step[next.id])}
            </Link>
          )}
          <Link className={learnStyles.link} href={lessonHref(lesson.slug)}>
            {labels.backToLesson}
          </Link>
        </div>
      </section>
    </div>
  );
}
