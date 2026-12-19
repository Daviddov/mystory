"use client";

/**
 * "שלושים שניות" — one timed round: a sentence, four pictures, the clock.
 *
 * THE CLOCK IS THE GAME, NOT A HABIT. It starts when the learner presses
 * start, it runs for RACE_SECONDS, and when it stops the round is over and
 * nothing is carried out of it: no streak, no points balance, no league, no
 * daily goal. That line is drawn in docs/ARCHITECTURE.md and this component
 * stays on the right side of it — the only number it keeps is how many
 * pictures were matched in this half minute, and it is gone when the page is.
 *
 * Items are PROPS and come from ./pictures, so the three wrong pictures of
 * every item are from three different other books, exactly as in the untimed
 * game. Speed is never a reason to lower that bar: a timed item that the
 * learner cannot answer from the sentence alone would just be a race against
 * an unfair question.
 *
 * Under time pressure a wrong pick is NOT dwelt on, but it is still never
 * shown as right: the correct picture is flashed as correct for a moment
 * before the next item.
 */
import SayAloud from "@learn/components/learn/SayAloud";
import { useCallback, useEffect, useRef, useState } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import type { SentenceTranslits } from "@learn/lib/translit/sentence";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import HearSentence from "./HearSentence";
import { gameLabelsFor } from "./labels";
import { PictureButton } from "./PictureMatch";
import { SentenceReading, TranslitToggle } from "./SentenceReading";
import { RACE_SECONDS } from "./types";
import type { PicturePickItem } from "./types";

export interface PictureRaceProps {
  items: readonly PicturePickItem[];
  /** Hebrew-letter readings by sentence, built on the server. */
  translits: SentenceTranslits;
  /** The language the learner reads the app in. */
  uiLanguage: LanguageCode;
  /** Length of one round. Default RACE_SECONDS. */
  seconds?: number;
}

type Phase = "ready" | "running" | "over";

/** How long the right answer stays on screen before the next item. */
const REVEAL_MS = 650;

export default function PictureRace({
  items,
  translits,
  uiLanguage,
  seconds = RACE_SECONDS,
}: PictureRaceProps) {
  const labels = gameLabelsFor(uiLanguage);
  const [phase, setPhase] = useState<Phase>("ready");
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [answers, setAnswers] = useState(0);
  const [left, setLeft] = useState(seconds);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (advance.current) clearTimeout(advance.current);
    advance.current = null;
    setPhase("over");
  }, []);

  // One interval for the whole round, driven by a deadline rather than by
  // counting ticks: a tab the browser throttles then reports the real time
  // left instead of a clock that quietly ran slow.
  useEffect(() => {
    if (phase !== "running") return;
    const deadline = Date.now() + seconds * 1000;
    const tick = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) stop();
    }, 200);
    return () => clearInterval(tick);
  }, [phase, seconds, stop]);

  useEffect(() => () => {
    if (advance.current) clearTimeout(advance.current);
  }, []);

  const item = items[index];

  function start() {
    setPhase("running");
    setIndex(0);
    setPicked(null);
    setRight(0);
    setAnswers(0);
    setLeft(seconds);
  }

  function answer(id: string, correct: boolean) {
    if (phase !== "running" || picked !== null) return;
    setPicked(id);
    setAnswers((count) => count + 1);
    if (correct) setRight((count) => count + 1);

    advance.current = setTimeout(() => {
      if (index + 1 >= items.length) {
        stop();
        return;
      }
      setIndex(index + 1);
      setPicked(null);
    }, REVEAL_MS);
  }

  if (phase === "ready") {
    return (
      <section aria-label={labels.raceLabel}>
        <p className={learn.cardBody}>{labels.raceLede(seconds)}</p>
        <div className={learn.buttonRow}>
          <button className={learn.buttonPrimary} type="button" onClick={start}>
            {labels.raceStart}
          </button>
        </div>
      </section>
    );
  }

  if (phase === "over" || !item) {
    return (
      <section className={learn.result} aria-label={labels.roundLabel}>
        <h2 className={learn.sectionHead}>{labels.raceOver}</h2>
        <p>{labels.raceSummary(right, answers)}</p>
        <div className={learn.buttonRow}>
          <button className={learn.buttonPrimary} type="button" onClick={start}>
            {labels.raceAgain}
          </button>
        </div>
      </section>
    );
  }

  const answered = picked !== null;
  const share = Math.max(0, Math.min(100, (left / seconds) * 100));

  return (
    <section aria-label={labels.raceLabel}>
      <p className={styles.clock}>
        <span role="timer" aria-live="off">
          {labels.raceSecondsLeft(left)}
        </span>
        <span className={styles.clockTrack} aria-hidden="true">
          <span className={styles.clockFill} style={{ inlineSize: `${share}%` }} />
        </span>
        <span>{labels.raceRightSoFar(right)}</span>
      </p>

      <p className={learn.sectionLede}>
        <SayAloud text={labels.howTo.race} language={uiLanguage} />
      </p>

      <TranslitToggle translits={translits} uiLanguage={uiLanguage} />

      <div className={learn.reviewCard}>
        <div className={styles.sentenceRow}>
          <HearSentence
            key={item.id}
            text={item.text}
            language={item.lang}
            label={labels.listenPlay}
          />
          <p className={learn.sentence} lang={item.lang} dir={rulesFor(item.lang).dir}>
            {item.text}
          </p>
        </div>
        <SentenceReading text={item.text} translits={translits} uiLanguage={uiLanguage} />
        <ul className={styles.pictureGrid}>
          {item.options.map((option) => (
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
      </div>

      <div className={learn.buttonRow}>
        <button className={learn.buttonQuiet} type="button" onClick={stop}>
          {labels.raceStop}
        </button>
      </div>
    </section>
  );
}
