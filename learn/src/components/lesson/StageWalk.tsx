"use client";

/**
 * לימוד — the learn mode: one word at a time, met for the first time.
 *
 * The card is the word large and marked, its meaning under it, an audio button,
 * and the one-line note when the word has one. The word being taught is ALWAYS
 * shown with its reading marks when it has them, whatever the learner's level:
 * the level fades marks in running text, where they slow a fluent reader down,
 * but here the entire purpose of the card is to be able to pronounce the word.
 * Same reasoning as the pre-teach card in `src/app/learn/preteach`.
 *
 * The only counter is "word 3 of 8", which tells the learner how long this is.
 * Nothing here awards anything.
 *
 * On finish the stage's words are reported as `met`, never as recalled: the
 * learner has seen them, which is strength `KNOWN_THRESHOLD` and not a rung
 * more.
 */
import { useState, useTransition } from "react";
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import AudioButton from "./AudioButton";
import { labelsFor } from "./labels";
import { marksAddSomething, wordDisplay } from "./marks";
import MeaningSide, { meaningLabel } from "./MeaningSide";
import RunProgress from "./RunProgress";
import styles from "./lesson.module.css";
import type { FinishStage, LessonStage, LessonWord } from "./types";

export interface StageWalkProps {
  stage: LessonStage;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  onFinish?: FinishStage;
  /** Where the learner goes after the stage. Rendered as a link by the caller. */
  afterSlot?: ReactNode;
}

export default function StageWalk({
  stage,
  targetLanguage,
  uiLanguage,
  onFinish,
  afterSlot,
}: StageWalkProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);

  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  if (stage.words.length === 0) {
    return <p className={learnStyles.empty}>{labels.noWords}</p>;
  }

  const word = stage.words[index];
  const last = index >= stage.words.length - 1;

  function finish(): void {
    setFailed(false);
    if (!onFinish) {
      setDone(true);
      return;
    }
    startSaving(async () => {
      try {
        await onFinish({
          stageId: stage.id,
          mode: "learn",
          met: stage.words.map((entry) => entry.lemma),
          recalled: [],
          missed: [],
        });
        setDone(true);
      } catch {
        setFailed(true);
      }
    });
  }

  if (done) {
    return (
      <section dir={ui.dir} lang={ui.code} className={learnStyles.result}>
        <h2 className={learnStyles.sectionHead}>{labels.stageComplete}</h2>
        <p className={learnStyles.cardBody}>
          {labels.wordCount(stage.words.length)} · {labels.tallyNote}
        </p>
        {afterSlot}
      </section>
    );
  }

  return (
    <section dir={ui.dir} lang={ui.code}>
      <RunProgress
        text={labels.progressOf(index + 1, stage.words.length)}
        at={index + 1}
        total={stage.words.length}
      />

      <TeachCard word={word} targetLanguage={targetLanguage} uiLanguage={uiLanguage} />

      <div className={styles.actions}>
        <button
          className={learnStyles.buttonQuiet}
          type="button"
          onClick={() => setIndex(index - 1)}
          disabled={index === 0 || saving}
        >
          {labels.previous}
        </button>
        {last ? (
          <button
            className={learnStyles.buttonPrimary}
            type="button"
            onClick={finish}
            disabled={saving}
          >
            {labels.finish}
          </button>
        ) : (
          <button
            className={learnStyles.buttonPrimary}
            type="button"
            onClick={() => setIndex(index + 1)}
          >
            {labels.next}
          </button>
        )}
      </div>

      {failed && (
        <p className={learnStyles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}
    </section>
  );
}

/**
 * One word, large. Used by the walk-through, revealed by the quiz, and — with
 * `showAudio` off — by the speaking stage.
 *
 * WHY `showAudio` EXISTS. The card's listen button is normally the only way to
 * hear the word, so it belongs in the card. In the speaking stage it is not:
 * there the model clip has to stand beside the learner's own recording of the
 * same word, at the same size, or the two cannot be compared. That stage draws
 * the pair itself (`./RecordCompare.tsx`) and turns this one off, rather than
 * leaving two buttons for one clip on the screen.
 */
export function TeachCard({
  word,
  targetLanguage,
  uiLanguage,
  showMeaning = true,
  showAudio = true,
}: {
  word: LessonWord;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  showMeaning?: boolean;
  /** The card's own listen button. Off where the caller draws one of its own. */
  showAudio?: boolean;
}) {
  const target = rulesFor(targetLanguage);
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  // Always marked here: pronouncing the word is the point of the card.
  const display = wordDisplay(word, target, true);
  const plainDiffers = marksAddSomething(word, target) && display !== word.target;

  return (
    <div className={styles.teachCard}>
      <p className={styles.teachWord} dir={target.dir} lang={target.code}>
        {display}
      </p>
      {plainDiffers && (
        <p className={styles.teachTranslit} dir={ui.dir} lang={ui.code}>
          {labels.plainSpelling}:{" "}
          <span dir={target.dir} lang={target.code}>
            {word.target}
          </span>
        </p>
      )}
      {word.translit && (
        <p className={styles.teachTranslit} dir={ui.dir} lang={ui.code}>
          {word.translit}
        </p>
      )}
      {/* The corpus illustration first and the gloss second, with a named
          gap where there is no gloss: MeaningSide owns that order and the
          reason for it. */}
      {showMeaning && <MeaningSide word={word} uiLanguage={ui.code} size="card" />}
      {showAudio && (
        <div className={styles.teachAudio}>
          <AudioButton
            word={word}
            targetLanguage={target.code}
            uiLanguage={ui.code}
            describedBy={meaningLabel(word, ui.code)}
          />
        </div>
      )}
      {/* The one line of explaining, under the word it is about. */}
      {word.note && (
        <p className={styles.teachNote} dir={ui.dir} lang={ui.code}>
          {word.note}
        </p>
      )}
    </div>
  );
}
