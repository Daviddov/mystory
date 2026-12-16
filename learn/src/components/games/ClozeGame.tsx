"use client";

/**
 * "השלימו את המשפט" — one round of cloze items.
 *
 * Items are PROPS: the sentence, the blank, the four answers and their order
 * are all decided on the server (see ./cloze and ./distractors), so nothing
 * here invents an answer, and the buttons cannot reorder themselves during
 * hydration.
 *
 * What this component is responsible for:
 *  - showing the sentence with one word blanked, in that language's own
 *    direction, which it asks `src/lib/lang` for;
 *  - locking the item once answered, and ALWAYS revealing which answer was
 *    the right one. A wrong pick is marked wrong and the correct button is
 *    marked correct, because a learner who is left looking at their own wrong
 *    answer has just been taught it;
 *  - counting the round. That count ends with the round: no streak, no points
 *    balance, no daily goal (docs/ARCHITECTURE.md, product decisions).
 *
 * Scheduling is not its job. It hands the answered items to `onFinished`, and
 * the server action applies `review()` to the words it can identify exactly.
 */
import SayAloud from "@learn/components/learn/SayAloud";
import Translit from "@learn/components/learn/Translit";
import { useState, useTransition } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import { gameLabelsFor } from "./labels";
import type { ClozeItem, ClozeResult } from "./types";

export interface ClozeGameProps {
  /** Built on the server. An empty list is the caller's problem, not this one. */
  items: readonly ClozeItem[];
  /** The language the learner reads the app in. Every word below comes from it. */
  uiLanguage: LanguageCode;
  /**
   * Called once, when the round ends, with every answered item that carries a
   * lemma. Items whose word could not be identified exactly are not included —
   * see ./cloze — so nothing is written for a word we are guessing about.
   */
  onFinished?: (results: ClozeResult[]) => Promise<void> | void;
}

export default function ClozeGame({ items, uiLanguage, onFinished }: ClozeGameProps) {
  const labels = gameLabelsFor(uiLanguage);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [results, setResults] = useState<ClozeResult[]>([]);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  const item = items[index];
  const answered = picked !== null;

  function choose(text: string) {
    if (answered || !item) return;
    const correct = text === item.answer;
    setPicked(text);
    if (correct) setRight((count) => count + 1);
    // Only items the builder could identify exactly carry a lemma; the rest
    // are practice that is never written back. No cast, no widening.
    const lemma = item.lemma;
    if (lemma !== undefined) setResults((all) => [...all, { lemma, correct }]);
  }

  function next() {
    if (index + 1 < items.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    setDone(true);
    if (!onFinished) return;
    setFailed(false);
    startSaving(async () => {
      try {
        await onFinished(results);
      } catch {
        setFailed(true);
      }
    });
  }

  if (!item || done) {
    return (
      <section className={learn.result} aria-label={labels.roundLabel}>
        <h2 className={learn.sectionHead}>{labels.roundOver}</h2>
        <p>{labels.clozeSummary(right, items.length)}</p>
        <p className={learn.cardBody}>{labels.clozeReviewNote}</p>
        {failed && (
          <p className={learn.warning} role="alert">
            {labels.clozeSaveFailed}
          </p>
        )}
      </section>
    );
  }

  const { dir } = rulesFor(item.lang);
  const before = item.sentence.slice(0, item.offset);
  const after = item.sentence.slice(item.offset + item.answer.length);

  return (
    <section aria-label={labels.clozeLabel}>
      <p className={learn.counter} role="status">
        {labels.sentenceOf(index + 1, items.length)}
      </p>

      <p className={learn.sectionLede}>
        <SayAloud text={labels.howTo.cloze} language={uiLanguage} />
      </p>

      <div className={learn.reviewCard}>
        <p className={learn.sentence} lang={item.lang} dir={dir}>
          {before}
          {answered ? (
            <strong className={learn.highlight}>{item.answer}</strong>
          ) : (
            <span className={learn.cloze}>
              <span className={learn.srOnly}>{labels.clozeMissingWord}</span>
              <span aria-hidden="true">?</span>
            </span>
          )}
          {after}
        </p>
        {answered && (
          <Translit text={`${before}${item.answer}${after}`} language={item.lang} block />
        )}

        <p className={learn.source}>
          {labels.source(item.source.bookTitle, item.source.pageIndex + 1)}
        </p>

        <ul className={styles.optionList}>
          {item.choices.map((choice) => {
            const chosen = picked === choice.text;
            const mark = !answered
              ? ""
              : choice.correct
                ? styles.optionRight
                : chosen
                  ? styles.optionWrong
                  : "";
            return (
              <li key={choice.text}>
                <button
                  type="button"
                  className={`${styles.option} ${mark}`}
                  lang={item.lang}
                  dir={dir}
                  disabled={answered}
                  onClick={() => choose(choice.text)}
                >
                  {choice.text}
                  <Translit text={choice.text} language={item.lang} block />
                  {answered && choice.correct && (
                    <span className={styles.optionMark}>{labels.clozeRightWord}</span>
                  )}
                  {answered && chosen && !choice.correct && (
                    <span className={styles.optionMark}>{labels.clozeNotThisOne}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <p
          className={`${styles.feedback} ${
            answered ? (picked === item.answer ? styles.feedbackRight : styles.feedbackWrong) : ""
          }`}
          role="status"
        >
          {answered
            ? picked === item.answer
              ? labels.right
              : labels.clozeWrong(item.answer)
            : " "}
        </p>

        {answered && (
          <div className={learn.gradeRow}>
            <button
              className={learn.buttonPrimary}
              type="button"
              onClick={next}
              disabled={saving}
            >
              {index + 1 < items.length ? labels.clozeNext : labels.finishRound}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
