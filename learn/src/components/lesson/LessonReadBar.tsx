/**
 * The bar over (and under) a library book opened from a lesson: which lesson,
 * the lesson words to look for in this book, the way back, and the next step
 * of the path. The reader itself marks the same words in the text.
 */
import Translit from "@learn/components/learn/Translit";
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { flowLabelsFor } from "./flow-labels";
import type { FlowStep } from "./flow";
import { labelsFor } from "./labels";
import { lessonHref } from "./routes";
import styles from "./flow.module.css";

export interface LessonReadBarProps {
  slug: string;
  number: number;
  title: string;
  /** The lesson's words in this book, as shown to the learner. */
  words: readonly string[];
  next?: FlowStep;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  /** The copy under the book shows only the buttons. */
  compact?: boolean;
}

export default function LessonReadBar({
  slug,
  number,
  title,
  words,
  next,
  targetLanguage,
  uiLanguage,
  compact = false,
}: LessonReadBarProps) {
  const ui = rulesFor(uiLanguage);
  const target = rulesFor(targetLanguage);
  const labels = flowLabelsFor(uiLanguage);
  const lessonLabels = labelsFor(uiLanguage);

  return (
    <aside className={styles.readerBar} dir={ui.dir} lang={ui.code} aria-label={lessonLabels.lesson(number)}>
      {!compact && (
        <div className={styles.readerBarWords}>
          <strong>
            {lessonLabels.lesson(number)} · {title}
          </strong>
          {words.length > 0 && (
            <>
              <span>{labels.lookFor}:</span>
              <ul className={styles.chips} lang={target.code} dir={target.dir} style={{ margin: 0 }}>
                {words.map((word) => (
                  <li className={styles.chip} key={word}>
                    {word}
                    <Translit text={word} language={targetLanguage} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      <div className={styles.stepActions} style={{ marginBlockStart: 0 }}>
        {next && (
          <Link className={compact ? learnStyles.buttonPrimary : learnStyles.buttonQuiet} href={next.href}>
            {labels.continueTo(labels.step[next.id])}
          </Link>
        )}
        <Link className={learnStyles.link} href={lessonHref(slug)}>
          {labels.backToLesson}
        </Link>
      </div>
    </aside>
  );
}
