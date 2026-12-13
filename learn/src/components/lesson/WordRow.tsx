/**
 * One word, as a row.
 *
 * THE ROW, left to right or right to left as the chrome runs: what the word
 * means on one side — the corpus illustration where there is one, the gloss in
 * the learner's own language where there is one, both where both exist, and a
 * named "no translation" line where there is no gloss — the target word with
 * its reading marks on the other, an audio button at the end, and, only where
 * the word has a feature that needs saying, ONE line under it. That note is the
 * whole of the grammar in this product: it is attached to the word that needs
 * it and there is no grammar page elsewhere for it to live in instead.
 *
 * `MeaningSide` owns the order of picture and gloss and the reason for it.
 *
 * BIDI. The meaning and the word are in two different languages, on one line,
 * and either of them can be right-to-left. Each side is `unicode-bidi: isolate`
 * with its own `dir` and `lang` from the language registry, so neither can
 * reorder the other and a reader's screen reader switches voice correctly. No
 * component here knows which direction it is in.
 *
 * NO "use client" — the row holds no state. It is safe to render from a server
 * component or from inside a client one, and it takes language CODES rather
 * than `LanguageRules`, so nothing non-serializable is ever handed across the
 * boundary by a caller that did not think about it.
 */
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import AudioButton from "./AudioButton";
import { labelsFor } from "./labels";
import { marksAddSomething, wordDisplay } from "./marks";
import MeaningSide, { meaningLabel } from "./MeaningSide";
import { isKnown } from "./progress";
import styles from "./lesson.module.css";
import type { LessonWord } from "./types";

export interface WordRowProps {
  word: LessonWord;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  /** False in the modes that test recognition of the plain spelling. */
  showMarks?: boolean;
  /** Shows the "a word you know" flag. Off in the testing modes, which would give it away. */
  showKnown?: boolean;
}

export function WordRow({
  word,
  targetLanguage,
  uiLanguage,
  showMarks = true,
  showKnown = true,
}: WordRowProps) {
  const target = rulesFor(targetLanguage);
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  const known = isKnown(word);
  const display = wordDisplay(word, target, showMarks);
  const marked = showMarks && marksAddSomething(word, target);

  return (
    <div className={`${styles.wordRow} ${known && showKnown ? styles.wordRowKnown : ""}`}>
      <div className={styles.wordRowMain}>
        <MeaningSide word={word} uiLanguage={uiLanguage} size="row" />

        <div className={styles.wordRowSide}>
          <p className={styles.wordRowTarget} dir={target.dir} lang={target.code}>
            <span className={learnStyles.srOnly}>{labels.word}: </span>
            {display}
          </p>
          {word.translit && (
            <p className={styles.wordRowTranslit} dir={ui.dir} lang={ui.code}>
              {word.translit}
            </p>
          )}
          {/* Only when the marks are what is on screen AND the plain spelling
              differs, because the plain spelling is what running text uses. */}
          {marked && display !== word.target && (
            <p className={styles.wordRowTranslit} dir={target.dir} lang={target.code}>
              <span dir={ui.dir} lang={ui.code}>
                {labels.plainSpelling}:{" "}
              </span>
              {word.target}
            </p>
          )}
        </div>

        <AudioButton
          word={word}
          targetLanguage={targetLanguage}
          uiLanguage={uiLanguage}
          describedBy={meaningLabel(word, uiLanguage)}
        />
      </div>

      {word.note && (
        <p className={styles.wordNote} dir={ui.dir} lang={ui.code}>
          {word.note}
        </p>
      )}

      {known && showKnown && (
        <p className={styles.wordFlag} dir={ui.dir} lang={ui.code}>
          {labels.knownWord}
        </p>
      )}
    </div>
  );
}

export interface WordRowsProps extends Omit<WordRowProps, "word"> {
  words: readonly LessonWord[];
  /** Accessible name of the list. */
  label: string;
}

export function WordRows({ words, label, ...row }: WordRowsProps) {
  const labels = labelsFor(row.uiLanguage);
  if (words.length === 0) {
    return <p className={learnStyles.empty}>{labels.noWords}</p>;
  }
  return (
    <ul className={styles.wordRows} aria-label={label}>
      {words.map((word) => (
        <li key={word.id}>
          <WordRow word={word} {...row} />
        </li>
      ))}
    </ul>
  );
}
