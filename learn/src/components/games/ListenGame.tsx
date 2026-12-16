"use client";

/**
 * "שמעו ובחרו תרגום" — hear a sentence, choose what it says.
 *
 * Built to come alive the moment the data arrives, and honest until then. Two
 * things are missing today and the component states which:
 *
 *  - narration. An item with no `audio` is not shown with a dead play button:
 *    the screen says the sentence has not been recorded and the exercise falls
 *    back to reading it, which is a real exercise, just not this one.
 *  - the sentence pairs themselves. `Page.translations` is in the contract and
 *    nothing fills it yet (architecture gap 3), so the page above this one
 *    usually has no items at all to pass in.
 *
 * When there IS audio the sentence is hidden until the learner answers —
 * otherwise this is a reading exercise with a speaker next to it. "Show the
 * sentence" is always available, because a learner who cannot hear the clip
 * must not be locked out of the item.
 *
 * THE TWO LANGUAGES. The sentence is in the language being LEARNED and the
 * options are in the language the learner reads the app in; both travel on the
 * item, and each side carries its own `dir` and `lang` from the registry.
 */
import SayAloud from "@learn/components/learn/SayAloud";
import Translit from "@learn/components/learn/Translit";
import { useRef, useState } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import { gameLabelsFor } from "./labels";
import type { ListenItem } from "./types";

export default function ListenGame({
  items,
  uiLanguage,
}: {
  items: readonly ListenItem[];
  uiLanguage: LanguageCode;
}) {
  const labels = gameLabelsFor(uiLanguage);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [shown, setShown] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const item = items[index];

  if (!item) {
    return (
      <section className={learn.result} aria-label={labels.roundLabel}>
        <h2 className={learn.sectionHead}>{labels.roundOver}</h2>
        <p>{labels.listenSummary(right, items.length)}</p>
      </section>
    );
  }

  const answered = picked !== null;
  const correct = item.choices.find((choice) => choice.correct);

  /** Plays the clip of this sentence, or the page audio when it has no bounds. */
  function play() {
    const audio = audioRef.current;
    if (!audio) return;
    const clip = item.clip;
    if (!clip) {
      void audio.play().catch(() => undefined);
      return;
    }
    audio.currentTime = clip.start;
    const stop = () => {
      if (audio.currentTime >= clip.end) {
        audio.pause();
        audio.removeEventListener("timeupdate", stop);
      }
    };
    audio.addEventListener("timeupdate", stop);
    void audio.play().catch(() => audio.removeEventListener("timeupdate", stop));
  }

  function choose(text: string, isCorrect: boolean) {
    if (answered) return;
    setPicked(text);
    if (isCorrect) setRight((count) => count + 1);
  }

  function next() {
    setIndex(index + 1);
    setPicked(null);
    setShown(false);
  }

  return (
    <section aria-label={labels.listenLabel}>
      <p className={learn.counter} role="status">
        {labels.sentenceOf(index + 1, items.length)}
      </p>

      <p className={learn.sectionLede}>
        <SayAloud text={labels.howTo.listen} language={uiLanguage} />
      </p>

      <div className={learn.reviewCard}>
        {item.audio ? (
          <>
            <audio ref={audioRef} src={item.audio} preload="none" />
            <div className={learn.buttonRow}>
              <button className={learn.buttonPrimary} type="button" onClick={play}>
                {labels.listenPlay}
              </button>
              {!shown && !answered && (
                <button
                  className={learn.buttonQuiet}
                  type="button"
                  onClick={() => setShown(true)}
                >
                  {labels.listenShow}
                </button>
              )}
            </div>
          </>
        ) : (
          <p className={styles.missing}>{labels.listenNotRecorded}</p>
        )}

        {(shown || answered || !item.audio) && (
          <p className={learn.sentence} lang={item.lang} dir={rulesFor(item.lang).dir}>
            {item.sentence}
          </p>
        )}
        {(shown || answered || !item.audio) && (
          <Translit text={item.sentence} language={item.lang} block />
        )}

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
                  lang={item.help}
                  dir={rulesFor(item.help).dir}
                  disabled={answered}
                  onClick={() => choose(choice.text, choice.correct)}
                >
                  {choice.text}
                  {/* The corpus's own transliteration of THIS option, when it
                      has one: scaffolding beside the text, never instead of
                      it. `dir="ltr"`-free — the span inherits the option's
                      direction from src/lib/lang like everything else. */}
                  {choice.hint && <span className={styles.hint}>{choice.hint}</span>}
                </button>
              </li>
            );
          })}
        </ul>

        <p
          className={`${styles.feedback} ${
            answered
              ? picked === correct?.text
                ? styles.feedbackRight
                : styles.feedbackWrong
              : ""
          }`}
          role="status"
        >
          {answered
            ? picked === correct?.text
              ? labels.right
              : labels.listenWrong(correct?.text ?? "")
            : " "}
        </p>

        <p className={learn.source}>
          {labels.source(item.source.bookTitle, item.source.pageIndex + 1)}
        </p>

        {answered && (
          <div className={learn.gradeRow}>
            <button className={learn.buttonPrimary} type="button" onClick={next}>
              {index + 1 < items.length ? labels.next : labels.finishRound}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
