/**
 * ONE LETTER, as a card: the letter, the Hebrew letter it is written with, its
 * name, its dots, whether it joins, and the same letter again in each of its
 * positions.
 *
 * NO "use client" and no state, exactly like `src/components/lesson/WordRow.tsx`:
 * it is safe to render from a server component, and it takes language CODES
 * rather than `LanguageRules`, so nothing non-serializable crosses a boundary.
 *
 * WHY IT IS NOT `WordRow`. That component is the right shape for a word and the
 * wrong one for a letter: it renders a meaning side (a picture, a gloss, or a
 * named "we have no translation" line) and an `AudioButton` for every row. A
 * letter has no meaning to show — ب does not mean anything — and there is no
 * recording of a single letter anywhere in this project, so reusing the row
 * would have put a dead play button and an empty meaning on all 28 cards. What
 * IS reused is everything that fits: the lesson stylesheet's card, note and
 * caption styling, the learn stylesheet's primitives, and the rule that every
 * piece of text carries its own `dir` and `lang` from the language registry.
 *
 * NO AUDIO BUTTON, and the screens say so once in a sentence rather than
 * leaving a learner to wonder which button is missing — see `labels.noAudio`.
 *
 * BIDI. Three scripts can meet on this card: the Arabic letter, the Hebrew
 * letter it maps to, and a romanized name in Latin. Each is in its own element
 * with `unicode-bidi: isolate` and its own `dir`/`lang`, so none of them can
 * reorder another and a screen reader switches voice for each.
 */
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { NOTE_LANGUAGE, POSITIONS, SCRIPT_LANGUAGE } from "@learn/lib/alphabet";
import type { AlphabetLetter } from "@learn/lib/alphabet";
import learnStyles from "@learn/components/learn/learn.module.css";
import lessonStyles from "@learn/components/lesson/lesson.module.css";
import { alphabetLabelsFor } from "./labels";
import styles from "./alphabet.module.css";

export interface LetterCardProps {
  letter: AlphabetLetter;
  uiLanguage: LanguageCode;
}

export default function LetterCard({ letter, uiLanguage }: LetterCardProps) {
  const script = rulesFor(SCRIPT_LANGUAGE);
  const note = rulesFor(NOTE_LANGUAGE);
  const ui = rulesFor(uiLanguage);
  const labels = alphabetLabelsFor(uiLanguage);

  return (
    <div className={styles.letterCard} dir={ui.dir} lang={ui.code}>
      <div className={styles.letterTop}>
        <p className={styles.letterGlyph} dir={script.dir} lang={script.code}>
          {letter.forms.isolated}
        </p>
        {/* The Hebrew letter is the answer to "what do I read this as", so it
            sits opposite the letter rather than in the list below. It is in
            Hebrew whatever the interface language is, so it is tagged as
            Hebrew and not as the chrome. */}
        {letter.hebrew !== null && (
          <p className={styles.letterHebrew} dir={note.dir} lang={note.code}>
            <span className={learnStyles.srOnly}>{labels.hebrewLabel}: </span>
            {letter.hebrew}
          </p>
        )}
      </div>

      {letter.name !== null && (
        <p className={styles.letterName}>
          <span className={learnStyles.srOnly}>{labels.nameLabel}: </span>
          {letter.name}
        </p>
      )}

      <dl className={styles.letterMeta}>
        {letter.hebrew === null && (
          <div className={styles.metaRow}>
            <dt className={styles.metaLabel}>{labels.hebrewLabel}</dt>
            {/* Said, not blank: the convention has no row for this letter. */}
            <dd className={styles.metaValue}>{labels.noHebrew}</dd>
          </div>
        )}
        {letter.levantine !== null && (
          <div className={styles.metaRow}>
            <dt className={styles.metaLabel}>{labels.soundLabel}</dt>
            {/* IPA is Latin-script phonetic notation in any interface
                language, so it is isolated and left untagged rather than
                claimed as a word of the chrome's language. */}
            <dd className={styles.metaValue}>{letter.levantine}</dd>
          </div>
        )}
        <div className={styles.metaRow}>
          <dt className={styles.metaLabel}>{labels.dotsLabel}</dt>
          <dd className={styles.metaValue}>{labels.dots(letter.dots)}</dd>
        </div>
        <div className={styles.metaRow}>
          <dt className={styles.metaLabel}>{labels.joinLabel}</dt>
          <dd className={styles.metaValue}>
            {letter.joinsLeft ? labels.joins : labels.joinsRightOnly} ·{" "}
            {labels.shapeCount(letter.shapes)}
          </dd>
        </div>
      </dl>

      <LetterForms letter={letter} uiLanguage={uiLanguage} />

      {/* ONE line, under the letter it is about, in the language it was
          written in. Same rule as a word's note: the explaining happens where
          the thing is met, and there is no grammar page elsewhere. */}
      {letter.note && (
        <p className={lessonStyles.wordNote} dir={note.dir} lang={note.code}>
          <span className={learnStyles.srOnly}>{labels.noteLead}: </span>
          {letter.note}
        </p>
      )}
    </div>
  );
}

/**
 * The same letter in each of its positions, with the position named under it.
 *
 * A LETTER THAT DOES NOT JOIN TO THE LEFT HAS TWO SHAPES, not four, so the two
 * cells where it merely repeats itself are marked as repeats and captioned as
 * such. Showing four identical-looking cells with four different captions
 * would teach a learner that د has an initial form that differs from its
 * isolated one, which is the opposite of the fact.
 */
export function LetterForms({
  letter,
  uiLanguage,
}: {
  letter: AlphabetLetter;
  uiLanguage: LanguageCode;
}) {
  const script = rulesFor(SCRIPT_LANGUAGE);
  const labels = alphabetLabelsFor(uiLanguage);

  return (
    <ul className={styles.formsStrip} aria-label={labels.formsHeading}>
      {POSITIONS.map((position) => {
        const repeats =
          !letter.joinsLeft && (position === "initial" || position === "medial");
        return (
          <li
            key={position}
            className={`${styles.formCell} ${repeats ? styles.formCellRepeat : ""}`}
          >
            <span className={styles.formGlyph} dir={script.dir} lang={script.code}>
              {letter.forms[position]}
            </span>
            <span className={styles.formCaption}>
              {labels.position[position]}
              {repeats ? ` · ${labels.sameShape}` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
