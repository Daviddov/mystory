"use client";

/**
 * One card per word, then the book.
 *
 * What each card shows, in this order: the word as the book spells it (pointed,
 * so it can be pronounced), the plain form, its meaning when there is one, and
 * the sentence it appears in with the word marked. The sentence is the teaching
 * material — the word is never shown alone.
 *
 * `nikudLevel` follows the learner, as rule 3 of the architecture doc requires:
 * it decides whether the example SENTENCE is pointed. The word being taught is
 * always pointed when the book has a pointed spelling, because pronouncing it
 * is the entire purpose of the card.
 *
 * TWO LANGUAGES ON ONE SCREEN, and they are different props.
 * `uiLanguage` is the language the learner reads the app in and everything this
 * component SAYS comes from `preTeachLabelsFor(uiLanguage)` — it used to be
 * Hebrew literals, down to "מילה 3 מתוך 7", on a screen an English-reading
 * learner reaches one click after the chooser. `targetLanguage` is the
 * language of the BOOK, and it is what the word and the sentence are tagged
 * with: `lang="he"` was written into the card, so a learner reading an Arabic
 * book had its words announced to them with Hebrew phonics.
 *
 * Both are CODES, not tables and not `LanguageRules`, for the reason
 * `src/components/lesson/AudioButton.tsx` sets out: a label table holds
 * functions and a rules row holds a RegExp, and neither may cross the server
 * boundary. The lookups happen here.
 *
 * No progress rewards, no points, nothing that counts days. The only counter is
 * "word 3 of 7", which tells the learner how long the lesson is.
 */
import { useState, useTransition } from "react";
import Link from "next/link";
import type { LanguageCode } from "@learn/lib/lang";
import type { NikudLevel } from "@learn/lib/types";
import styles from "@learn/components/learn/learn.module.css";
import { preTeachLabelsFor } from "@learn/components/learn/labels";
import type { PreTeachLabels } from "@learn/components/learn/labels";
import type { WordGloss } from "@learn/components/learn/types";
import { splitAround } from "@learn/components/learn/highlight";
import { finishPreTeach } from "./actions";

export default function PreTeachLesson({
  words,
  bookTitle,
  bookSlug,
  nikudLevel,
  uiLanguage,
  targetLanguage,
}: {
  words: WordGloss[];
  bookTitle: string;
  bookSlug: string;
  nikudLevel: NikudLevel;
  /** The language the lesson's own words are written in. */
  uiLanguage: LanguageCode;
  /** The language of the book, and so of every word on a card. */
  targetLanguage: LanguageCode;
}) {
  const labels = preTeachLabelsFor(uiLanguage);

  const [index, setIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startFinishing] = useTransition();

  const last = index >= words.length - 1;
  const word = words[index];

  function finish() {
    setFailed(false);
    startFinishing(async () => {
      try {
        await finishPreTeach(
          bookSlug,
          words.map((entry) => entry.lemma),
        );
      } catch {
        // finishPreTeach ends in redirect(), which throws by design.
        setFailed(true);
      }
    });
  }

  return (
    <section aria-label={labels.lessonLabel(bookTitle)}>
      <p className={styles.counter} role="status">
        {labels.wordOf(index + 1, words.length)}
      </p>

      <WordCard
        word={word}
        nikudLevel={nikudLevel}
        labels={labels}
        targetLanguage={targetLanguage}
        heading
      />

      <div className={styles.buttonRow}>
        {index > 0 && (
          <button
            className={styles.buttonQuiet}
            type="button"
            onClick={() => setIndex(index - 1)}
            disabled={pending}
          >
            {labels.previousWord}
          </button>
        )}
        {last ? (
          <button
            className={styles.buttonPrimary}
            type="button"
            onClick={finish}
            disabled={pending}
          >
            {pending ? labels.finishing : labels.startReading}
          </button>
        ) : (
          <button
            className={styles.buttonPrimary}
            type="button"
            onClick={() => setIndex(index + 1)}
          >
            {labels.nextWord}
          </button>
        )}
        <button
          className={styles.buttonQuiet}
          type="button"
          onClick={() => setShowAll(!showAll)}
          aria-expanded={showAll}
          aria-controls="preteach-all"
        >
          {showAll ? labels.hideAll : labels.showAll}
        </button>
      </div>

      {failed && (
        <p className={styles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}

      <div id="preteach-all" hidden={!showAll}>
        <h2 className={styles.sectionHead}>{labels.allWordsHead}</h2>
        <ul className={styles.wordList}>
          {words.map((entry) => (
            <li className={styles.wordItem} key={entry.lemma}>
              <WordCard
                word={entry}
                nikudLevel={nikudLevel}
                labels={labels}
                targetLanguage={targetLanguage}
              />
            </li>
          ))}
        </ul>
      </div>

      <nav className={styles.footerNav} aria-label={labels.moreActions}>
        <Link className={styles.link} href="/learn/learn">
          {labels.toShelfWithout}
        </Link>
      </nav>
    </section>
  );
}

function WordCard({
  word,
  nikudLevel,
  labels,
  targetLanguage,
  heading = false,
}: {
  word: WordGloss;
  nikudLevel: NikudLevel;
  labels: PreTeachLabels;
  targetLanguage: LanguageCode;
  heading?: boolean;
}) {
  const pointedSentence = nikudLevel === "none" ? undefined : word.sentenceNikud;
  const sentence = pointedSentence ?? word.sentence;
  const target = pointedSentence ? (word.nikud ?? word.surface) : word.surface;
  const split = sentence ? splitAround(sentence, target) : null;

  const Word = heading ? "h2" : "p";

  return (
    <div className={heading ? styles.reviewCard : undefined}>
      <Word
        className={word.nikud ? styles.wordNikud : styles.wordLemma}
        lang={targetLanguage}
      >
        {word.nikud ?? word.surface}
      </Word>
      {word.nikud && word.nikud !== word.surface && (
        <p className={styles.cardBody}>
          {labels.plainSpelling} <span lang={targetLanguage}>{word.surface}</span>
        </p>
      )}
      {word.translit && <p className={styles.wordTranslit}>{word.translit}</p>}

      {word.meaning ? (
        <p className={styles.wordMeaning}>{word.meaning}</p>
      ) : (
        sentence && <p className={styles.cardBody}>{labels.meaningFromContext}</p>
      )}

      {sentence && (
        <p className={styles.wordSentence} lang={targetLanguage}>
          {split ? (
            <>
              {split.before}
              <strong className={styles.highlight}>{split.match}</strong>
              {split.after}
            </>
          ) : (
            sentence
          )}
        </p>
      )}

      {word.pageIndex !== undefined && (
        <p className={styles.source}>{labels.page(word.pageIndex + 1)}</p>
      )}

      {!sentence && <p className={styles.source}>{labels.noSentence}</p>}
    </div>
  );
}
