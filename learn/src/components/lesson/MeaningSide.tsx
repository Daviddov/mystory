/**
 * What a word MEANS, as the one place that decides how to say it.
 *
 * THE ORDER IS THE PRODUCT. A picture out of the corpus comes first, the gloss
 * in the learner's own language second, and where there is no gloss the screen
 * says so in the learner's own language rather than leaving a gap.
 *
 * Why that order and not the other one: a picture maps the Arabic word onto the
 * thing. A Hebrew gloss maps the Arabic word onto a Hebrew word, which the
 * learner then maps onto the thing — one more hop, through the language they
 * are trying to stop leaning on. 6,373 of the corpus's 6,426 pages carry an
 * illustration, so for concrete nouns the shorter route is nearly always
 * available, and it is the one thing a text-only competitor cannot copy
 * (docs/ARCHITECTURE.md, "Illustrations").
 *
 * ACCESSIBILITY, and why `alt` is not invented. 2,430 pages carry `imageAlt`
 * and the rest do not. Where the corpus describes the picture, that description
 * is the image's accessible name, because for a learner with low vision the
 * picture is comprehension support and not decoration. Where it does not, the
 * image is marked decorative (`alt=""`) and the gloss carries the meaning — a
 * description nobody wrote is exactly the invented content the brief forbids.
 *
 * AND THE DESCRIPTION CARRIES ITS OWN LANGUAGE. Many of this corpus's
 * descriptions are English sentences on Hebrew books. The alt is never
 * rendered as visible text and never translated; it is tagged with the script
 * it is written in, so a screen reader does not read English words with Hebrew
 * phonics. A description in a script the registry does not know is left
 * untagged rather than guessed at.
 * A word with a picture and NO alt and NO gloss would be meaningless to a
 * screen reader; `src/lib/lessons` does not ship one, and if one ever arrives
 * the honest label below is what is read out.
 *
 * No state, no "use client": safe from a server component and from inside a
 * client one. Language CODES rather than `LanguageRules`, so nothing
 * non-serializable crosses a boundary.
 */
import { rulesFor, scriptOf } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "./labels";
import styles from "./lesson.module.css";
import type { LessonWord } from "./types";

export interface MeaningSideProps {
  word: LessonWord;
  uiLanguage: LanguageCode;
  /** `card` is the big one-word screen, `row` the list. */
  size?: "card" | "row";
  /** Off in the quiz, where the picture IS the question. */
  showMissingNote?: boolean;
}

/** The accessible name of the meaning side, for a caller that needs a string. */
export function meaningLabel(word: LessonWord, uiLanguage: LanguageCode): string {
  const labels = labelsFor(uiLanguage);
  return word.meaning ?? word.picture?.alt ?? labels.pictureMeaning;
}

/** True when there is anything at all to show. `src/lib/lessons` guarantees it. */
export function hasMeaning(word: LessonWord): boolean {
  return word.meaning !== undefined || word.picture !== undefined;
}

export default function MeaningSide({
  word,
  uiLanguage,
  size = "row",
  showMissingNote = true,
}: MeaningSideProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  const picture = word.picture;

  return (
    <div className={size === "card" ? styles.meaningCard : styles.meaningRow}>
      {picture && (
        // /media/* is a
        // same-origin redirect to a signed storage URL; next/image would route
        // the optimizer through it and sign every variant for no benefit here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={size === "card" ? styles.meaningPictureCard : styles.meaningPicture}
          src={picture.src}
          alt={picture.alt ?? ""}
          // The description is the corpus's own and is often written in a
          // different language from the book — English prose on a Hebrew
          // page is common here. `lang` decides which voice reads it out, so
          // it is asked of the registry rather than assumed to be the
          // interface's. Nothing is translated and nothing is invented.
          lang={picture.alt ? scriptOf(picture.alt) : undefined}
          loading="lazy"
          decoding="async"
        />
      )}

      {word.meaning !== undefined ? (
        <p
          className={size === "card" ? styles.teachMeaning : styles.wordRowMeaning}
          dir={ui.dir}
          lang={ui.code}
        >
          <span className={learnStyles.srOnly}>{labels.meaning}: </span>
          {word.meaning}
        </p>
      ) : (
        showMissingNote && (
          <p className={styles.wordNote} dir={ui.dir} lang={ui.code}>
            {labels.noMeaning}
          </p>
        )
      )}
    </div>
  );
}
