"use client";

/**
 * THE RECOGNITION CHECK for one stage: a handful of questions about the
 * letters just shown, answered on the spot.
 *
 * WHAT IT IS MODELLED ON. `src/components/lesson/StageQuiz.tsx` in its
 * practice setting, down to the vocabulary: a small grey prompt, the thing
 * being asked about as the biggest element on the screen, the options as a row
 * of large buttons, a verdict under them, and the lesson stylesheet's own
 * classes for every one of those. The questions and their option order come
 * from `src/lib/alphabet/questions.ts`, which is deterministic for the same
 * reason that component's are: this screen renders on the server and hydrates
 * on the client, and a random order would reorder the buttons under the
 * learner's finger between the two.
 *
 * WHY IT IS NOT `StageQuiz` ITSELF. That component asks about `LessonWord`s —
 * it draws its options from a stage's words, shows a picture or a gloss as the
 * question, and renders an `AudioButton` beside it. A letter has no gloss, no
 * picture and no recording, and its answer is sometimes a Hebrew letter and
 * sometimes an Arabic one. Passing letters to it would have meant inventing a
 * meaning for each and a play button that cannot play.
 *
 * NOTHING IS SAVED, AND THAT IS NOT AN OVERSIGHT. The only store for progress
 * in this product is `learner_words`, which is keyed by a `Lemma` — a word.
 * A letter is not a word and has no lemma, so there is no honest row to write:
 * recording ب as a known "word" would raise the learner's measured coverage of
 * every book in the library on the strength of a dot. So the check reports to
 * the learner and to nobody else, there is no counter outside this screen, and
 * no `FinishStage` is taken as a prop. See the report.
 *
 * A HIT STILL WAITS FOR A TAP, unlike the practice quiz, which advances itself
 * because "there is nothing to read on a hit". Here there is: the verdict is
 * followed by the letter and the one line about it, which for most learners is
 * the first time they have seen either. So both outcomes stop, and the screen
 * has no timer in it at all.
 */
import { useState } from "react";
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { NOTE_LANGUAGE, SCRIPT_LANGUAGE } from "@learn/lib/alphabet";
import type { CheckOption, CheckQuestion } from "@learn/lib/alphabet/questions";
import { labelsFor } from "@learn/components/lesson/labels";
import learnStyles from "@learn/components/learn/learn.module.css";
import lessonStyles from "@learn/components/lesson/lesson.module.css";
import { alphabetLabelsFor } from "./labels";
import styles from "./alphabet.module.css";

export interface StageCheckProps {
  questions: readonly CheckQuestion[];
  uiLanguage: LanguageCode;
  /** Where the learner goes afterwards. Rendered as links by the caller. */
  afterSlot?: ReactNode;
}

export default function StageCheck({ questions, uiLanguage, afterSlot }: StageCheckProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  const own = alphabetLabelsFor(uiLanguage);

  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [asked, setAsked] = useState(0);
  const [done, setDone] = useState(false);

  if (questions.length === 0) {
    // Cannot happen with the shipped stages — every one of them has letters
    // enough for a choice — and it is said rather than crashed if it ever can.
    return <p className={learnStyles.empty}>{labels.noWords}</p>;
  }

  if (done) {
    return (
      <section dir={ui.dir} lang={ui.code} className={learnStyles.result}>
        <h3 className={learnStyles.sectionHead}>{own.checkDone}</h3>
        <p className={learnStyles.cardBody}>{labels.testSummary(right, asked)}</p>
        {afterSlot}
      </section>
    );
  }

  const question = questions[index];
  const answered = chosen !== null;
  const hit = answered && chosen === question.answerId;
  const last = index + 1 >= questions.length;

  function choose(option: CheckOption): void {
    if (answered) return;
    setChosen(option.id);
    setAsked(asked + 1);
    if (option.correct) setRight(right + 1);
  }

  function advance(): void {
    setChosen(null);
    if (last) setDone(true);
    else setIndex(index + 1);
  }

  return (
    <section dir={ui.dir} lang={ui.code}>
      <p className={learnStyles.counter} role="status">
        {labels.progressOf(index + 1, questions.length)}
      </p>

      <div className={lessonStyles.quizCard}>
        <p className={lessonStyles.quizPrompt}>{promptOf(question, uiLanguage)}</p>

        {/* A which-dots question asks about a pattern and shows nothing: its
            options ARE the thing being looked at. */}
        {question.prompt !== "" && (
          <p
            className={styles.checkGlyph}
            dir={rulesFor(SCRIPT_LANGUAGE).dir}
            lang={rulesFor(SCRIPT_LANGUAGE).code}
          >
            {question.prompt}
          </p>
        )}

        <ul className={lessonStyles.quizOptions}>
          {question.options.map((option) => {
            const picked = chosen === option.id;
            const state = !answered
              ? ""
              : option.correct
                ? lessonStyles.quizOptionRight
                : picked
                  ? lessonStyles.quizOptionWrong
                  : "";
            // A Hebrew answer is read in Hebrew; an Arabic letter in Arabic.
            // Which script the option is in is decided by the question, never
            // by looking at the characters.
            const optionLanguage: LanguageCode =
              question.kind === "which-letter" ? NOTE_LANGUAGE : SCRIPT_LANGUAGE;
            const rules = rulesFor(optionLanguage);
            return (
              <li key={option.id}>
                <button
                  className={`${lessonStyles.quizOption} ${state}`}
                  type="button"
                  onClick={() => choose(option)}
                  disabled={answered}
                  dir={rules.dir}
                  lang={rules.code}
                  // A bare letter has no name a screen reader can read, so the
                  // button is named by the letter's name where it has one.
                  aria-label={
                    question.kind === "which-dots" ? own.letterOption(option.label ?? null) : undefined
                  }
                >
                  <span className={styles.optionGlyph}>{option.text}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {answered && (
          <>
            <p className={lessonStyles.verdict} role="status">
              {hit ? labels.right : `${labels.wrong} — ${labels.revealed(answerText(question))}`}
            </p>
            {/* The letter's own line, shown whichever way the answer went: on
                a miss it is what the learner needed, and on a hit it is still
                the first time most of them have read it. */}
            {question.letter.note && (
              <p
                className={lessonStyles.wordNote}
                dir={rulesFor(NOTE_LANGUAGE).dir}
                lang={rulesFor(NOTE_LANGUAGE).code}
              >
                {question.letter.note}
              </p>
            )}
            <div className={lessonStyles.actions}>
              <button className={learnStyles.buttonPrimary} type="button" onClick={advance}>
                {last ? labels.finish : labels.next}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/** The grey line above the question: what the learner is being asked to do. */
function promptOf(question: CheckQuestion, uiLanguage: LanguageCode): string {
  const own = alphabetLabelsFor(uiLanguage);
  if (question.kind === "which-dots") {
    return own.whichDots(own.dots(question.dots ?? { count: 0, position: null }));
  }
  return own.whichLetter(own.position[question.position ?? "isolated"]);
}

/**
 * What to reveal on a miss: the Hebrew letter for a which-letter question, the
 * Arabic letter for a which-dots one. Taken from the option marked correct, so
 * the reveal cannot disagree with the grading.
 */
function answerText(question: CheckQuestion): string {
  return question.options.find((option) => option.correct)?.text ?? "";
}
