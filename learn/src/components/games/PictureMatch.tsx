"use client";

/**
 * "ציור או משפט" — the matching game, in both directions.
 *
 * Why pictures. An illustration carries the meaning of the sentence without a
 * detour through the learner's first language, so this game needs neither the
 * glossary nor narration — and the corpus has a picture on nearly every page.
 *
 * Items are PROPS, built in ./pictures, where the rule that keeps the game
 * honest is enforced: the three wrong pictures always come from three
 * different OTHER books. Inside one book the palette and the cast are the
 * same on every page, so four pictures from one story would test which page
 * was which rather than whether the sentence was understood.
 *
 * ALT TEXT. Every picture on offer carries the corpus's own `imageAlt` — the
 * builder refuses a page without one, because a picture nobody described is
 * both an unlabelled button and a picture there is no evidence shows anything
 * in particular. It is used verbatim and never substituted: a made-up
 * description on an answer option would read the answer out to a screen-reader
 * user.
 *
 * AND IT IS LABELLED WITH ITS OWN LANGUAGE. The descriptions in this corpus
 * are written by whoever made the book and are frequently English on a Hebrew
 * book. The image used to be marked with the BOOK's language, so a screen
 * reader read English words with Hebrew phonics; `scriptOf` asks the language
 * registry which script the description is actually in. Nothing is translated
 * and nothing is rewritten — the alt is the corpus's, in the corpus's
 * language, correctly labelled.
 *
 * A round keeps its own count and nothing else: no streak, no points, no goal.
 */
import SayAloud from "@learn/components/learn/SayAloud";
import { useState } from "react";
import { rulesFor, scriptOf } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import type { SentenceTranslits } from "@learn/lib/translit/sentence";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import HearSentence from "./HearSentence";
import { gameLabelsFor } from "./labels";
import type { PictureRound } from "./pictures";
import { SentenceReading, TranslitToggle } from "./SentenceReading";
import type { PictureOption } from "./types";

export interface PictureMatchProps {
  rounds: readonly PictureRound[];
  /** Hebrew-letter readings by sentence, built on the server. */
  translits: SentenceTranslits;
  /** The language the learner reads the app in. */
  uiLanguage: LanguageCode;
}

export default function PictureMatch({ rounds, translits, uiLanguage }: PictureMatchProps) {
  const labels = gameLabelsFor(uiLanguage);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);

  const round = rounds[index];

  if (!round) {
    return (
      <section className={learn.result} aria-label={labels.roundLabel}>
        <h2 className={learn.sectionHead}>{labels.roundOver}</h2>
        <p>{labels.picturesSummary(right, rounds.length)}</p>
      </section>
    );
  }

  const answered = picked !== null;

  function answer(id: string, correct: boolean) {
    if (picked !== null) return;
    setPicked(id);
    if (correct) setRight((count) => count + 1);
  }

  function next() {
    setIndex(index + 1);
    setPicked(null);
  }

  return (
    <section aria-label={labels.picturesLabel}>
      <p className={learn.counter} role="status">
        {labels.questionOf(index + 1, rounds.length)}
      </p>

      <TranslitToggle translits={translits} uiLanguage={uiLanguage} />

      <div className={learn.reviewCard}>
        {round.kind === "picture" ? (
          <>
            <div className={styles.sentenceRow}>
              <HearSentence
                key={round.item.id}
                text={round.item.text}
                language={round.item.lang}
                label={labels.listenPlay}
              />
              <p
                className={learn.sentence}
                lang={round.item.lang}
                dir={rulesFor(round.item.lang).dir}
              >
                {round.item.text}
              </p>
            </div>
            <SentenceReading text={round.item.text} translits={translits} uiLanguage={uiLanguage} />
            <p className={learn.sectionLede}>
              <SayAloud text={labels.whichPicture} language={uiLanguage} />
            </p>
            <ul className={styles.pictureGrid}>
              {round.item.options.map((option) => (
                <li key={option.id}>
                  <PictureButton
                    option={option}
                    uiLanguage={uiLanguage}
                    answered={answered}
                    chosen={picked === option.id}
                    onPick={() => answer(option.id, option.correct)}
                  />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className={styles.prompt}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={styles.promptImage}
                src={round.item.picture.image}
                alt={round.item.picture.imageAlt}
                lang={scriptOf(round.item.picture.imageAlt)}
              />
            </div>
            <p className={learn.sectionLede}>
              <SayAloud text={labels.whichSentence} language={uiLanguage} />
            </p>
            <ul className={styles.optionList}>
              {round.item.choices.map((choice) => {
                const chosen = picked === choice.text;
                const mark = !answered
                  ? ""
                  : choice.correct
                    ? styles.optionRight
                    : chosen
                      ? styles.optionWrong
                      : "";
                return (
                  <li key={choice.text} className={styles.sentenceRow}>
                    <HearSentence
                      text={choice.text}
                      language={round.item.lang}
                      label={labels.listenPlay}
                    />
                    <button
                      type="button"
                      className={`${styles.option} ${mark}`}
                      lang={round.item.lang}
                      dir={rulesFor(round.item.lang).dir}
                      disabled={answered}
                      onClick={() => answer(choice.text, choice.correct)}
                    >
                      {choice.text}
                      <SentenceReading
                        text={choice.text}
                        translits={translits}
                        uiLanguage={uiLanguage}
                      />
                      {answered && choice.correct && (
                        <span className={styles.optionMark}>{labels.theRightSentence}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p
          className={`${styles.feedback} ${
            answered ? (isRight(round, picked) ? styles.feedbackRight : styles.feedbackWrong) : ""
          }`}
          role="status"
        >
          {answered ? (isRight(round, picked) ? labels.right : labels.pictureWrong) : " "}
        </p>

        <p className={learn.source}>
          {labels.source(round.item.source.bookTitle, round.item.source.pageIndex + 1)}
        </p>

        {answered && (
          <div className={learn.gradeRow}>
            <button className={learn.buttonPrimary} type="button" onClick={next}>
              {index + 1 < rounds.length ? labels.next : labels.finishRound}
            </button>
          </div>
        )}
      </div>

    </section>
  );
}

function isRight(round: PictureRound, picked: string | null): boolean {
  if (picked === null) return false;
  return round.kind === "picture"
    ? round.item.options.some((option) => option.id === picked && option.correct)
    : round.item.choices.some((choice) => choice.text === picked && choice.correct);
}

export function PictureButton({
  option,
  uiLanguage,
  answered,
  chosen,
  onPick,
}: {
  option: PictureOption;
  uiLanguage: LanguageCode;
  answered: boolean;
  chosen: boolean;
  onPick: () => void;
}) {
  const labels = gameLabelsFor(uiLanguage);
  const mark = !answered
    ? ""
    : option.correct
      ? styles.pictureRight
      : chosen
        ? styles.pictureWrong
        : "";

  return (
    <button
      type="button"
      className={`${styles.pictureOption} ${mark}`}
      disabled={answered}
      onClick={onPick}
    >
      {/* A plain <img>: the media route answers with a redirect to a signed
          storage URL, which next/image would have to be told about in
          next.config.ts — a file this module does not own. Same choice the
          reader made. */}
      {/* The description IS the button's accessible name — which is why the
          builder refuses a picture that has none — and it is tagged with the
          language it is actually written in, not with the book's. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.pictureImage}
        src={option.image}
        alt={option.imageAlt}
        lang={scriptOf(option.imageAlt)}
        loading="lazy"
      />
      {answered && option.correct && (
        <span className={styles.pictureLabel}>{labels.theRightPicture}</span>
      )}
    </button>
  );
}
