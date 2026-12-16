"use client";

/**
 * "שמעו ובחרו ציור" — a game for a learner who cannot read yet.
 *
 * One lesson word is SAID (never shown first), four pictures are on offer,
 * and the learner taps the one that goes with what they heard. Nothing on the
 * question side needs reading: the word plays by itself, a big speaker plays
 * it again, and the instruction has its own speaker (and is said by itself to
 * a learner who chose "cannot read yet"). After the answer the word is shown,
 * with its reading marks and its Hebrew-letter transliteration, for whoever
 * is reading along.
 *
 * Items are PROPS, built on the server from the lesson words that have a
 * picture (src/app/learn/games/hear.ts): the three wrong pictures are other
 * words' pictures, never the same picture twice.
 *
 * A round keeps its own count and nothing else: no streak, no points.
 */
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { FinishStage } from "@learn/components/lesson/types";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { readsYetOnClient } from "@learn/lib/reading-mode";
import { speakInstruction, speakWord, stopSpeaking } from "@learn/components/reader/speak";
import SayAloud from "@learn/components/learn/SayAloud";
import Translit from "@learn/components/learn/Translit";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import type { HearItem } from "./types";

interface HearLabels {
  prompt: string;
  again: string;
  right: string;
  wrong: string;
  next: string;
  finish: string;
  done: (right: number, of: number) => string;
  playAgain: string;
  picture: (n: number) => string;
}

const LABELS: Readonly<Record<LanguageCode, HearLabels>> = {
  he: {
    prompt: "הקשיבו למילה ולחצו על הציור שלה",
    again: "לשמוע שוב",
    right: "כל הכבוד!",
    wrong: "לא הפעם — זה הציור הנכון",
    next: "הבא",
    finish: "סיום",
    done: (right, of) => `${right} מתוך ${of} נכון`,
    playAgain: "לשחק עוד סבב",
    picture: (n) => `ציור ${n}`,
  },
  ar: {
    prompt: "استمع إلى الكلمة واضغط على صورتها",
    again: "اسمع مرّة أخرى",
    right: "أحسنت!",
    wrong: "ليس هذه المرّة — هذه هي الصورة الصحيحة",
    next: "التالي",
    finish: "إنهاء",
    done: (right, of) => `${right} من ${of} صحيحة`,
    playAgain: "جولة أخرى",
    picture: (n) => `صورة ${n}`,
  },
  en: {
    prompt: "Listen to the word and tap its picture",
    again: "Hear it again",
    right: "Well done!",
    wrong: "Not this time — this is the right picture",
    next: "Next",
    finish: "Finish",
    done: (right, of) => `${right} of ${of} right`,
    playAgain: "Play another round",
    picture: (n) => `Picture ${n}`,
  },
};

export function hearLabelsFor(code: LanguageCode): HearLabels {
  return LABELS[code];
}

/** How long a right answer stays before the next word, for a non-reader. */
const AUTO_NEXT_MS = 1600;

export default function HearPick({
  items,
  targetLanguage,
  uiLanguage,
  onAgain,
  stageId,
  onFinish,
  afterSlot,
}: {
  items: readonly HearItem[];
  /** In a lesson: the stage, its save action, and where to go next. */
  stageId?: string;
  onFinish?: FinishStage;
  afterSlot?: ReactNode;
  /** The language of the words. */
  targetLanguage: LanguageCode;
  /** The language the learner reads the app in. */
  uiLanguage: LanguageCode;
  /** Another round; defaults to reloading the page, which builds a new one. */
  onAgain?: () => void;
}) {
  const labels = LABELS[uiLanguage];
  const ui = rulesFor(uiLanguage);
  const target = rulesFor(targetLanguage);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const autoNext = useRef<ReturnType<typeof setTimeout> | null>(null);
  const results = useRef<Map<string, boolean>>(new Map());

  useEffect(() => {
    if (!done || !onFinish || !stageId) return;
    const all = items.filter((it) => it.lemma && results.current.has(it.id));
    void Promise.resolve(
      onFinish({
        stageId,
        mode: "practice",
        // As in the practice quiz: a right answer is an exposure, not a recall.
        met: all.filter((it) => results.current.get(it.id)).map((it) => it.lemma!),
        recalled: [],
        missed: all.filter((it) => !results.current.get(it.id)).map((it) => it.lemma!),
      }),
    ).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const item = items[index];
  const answered = picked !== null;
  const speechTarget = targetLanguage === "he" ? "he" : targetLanguage;

  function sayWord(): void {
    if (!item) return;
    void speakWord(item.word, speechTarget as "ar" | "en").catch(() => undefined);
  }

  // Each new word is said by itself; the first one after the instruction
  // for a learner who cannot read it.
  useEffect(() => {
    if (!item || done) return;
    const timer = setTimeout(() => {
      if (index === 0 && !readsYetOnClient()) {
        void speakInstruction(labels.prompt, uiLanguage)
          .catch(() => undefined)
          .finally(sayWord);
      } else {
        sayWord();
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  useEffect(() => () => {
    if (autoNext.current) clearTimeout(autoNext.current);
  }, []);

  if (items.length === 0) return null;

  if (done) {
    return (
      <section className={learn.result} dir={ui.dir} lang={ui.code}>
        <p className={styles.hearDone} aria-hidden="true">
          {"⭐".repeat(Math.max(1, Math.round((right / items.length) * 5)))}
        </p>
        <p className={learn.cardBody}>{labels.done(right, items.length)}</p>
        {afterSlot ?? (
          <div className={learn.gradeRow}>
            <button
              className={learn.buttonPrimary}
              type="button"
              onClick={() => (onAgain ? onAgain() : window.location.reload())}
            >
              🔁 {labels.playAgain}
            </button>
          </div>
        )}
      </section>
    );
  }

  function next(): void {
    if (autoNext.current) clearTimeout(autoNext.current);
    autoNext.current = null;
    setPicked(null);
    if (index + 1 >= items.length) setDone(true);
    else setIndex(index + 1);
  }

  function answer(id: string, correct: boolean): void {
    if (answered) return;
    setPicked(id);
    results.current.set(item.id, correct);
    if (correct) setRight(right + 1);
    const nonReader = !readsYetOnClient();
    if (nonReader) {
      void speakInstruction(correct ? labels.right : labels.wrong, uiLanguage)
        .catch(() => undefined)
        .finally(() => {
          if (!correct) sayWord();
        });
      if (correct) autoNext.current = setTimeout(next, AUTO_NEXT_MS);
    } else if (!correct) {
      sayWord();
    }
  }

  const isRight = answered && item.options.some((o) => o.id === picked && o.correct);

  return (
    <section dir={ui.dir} lang={ui.code}>
      <p className={learn.counter} role="status">
        {"●".repeat(index + 1)}
        {"○".repeat(items.length - index - 1)}
      </p>

      <div className={styles.hearCard}>
        <p className={learn.sectionLede}>
          <SayAloud text={labels.prompt} language={uiLanguage} autoPlay={false} />
        </p>

        <button
          type="button"
          className={styles.hearSpeaker}
          onClick={sayWord}
          aria-label={labels.again}
          title={labels.again}
        >
          <span aria-hidden="true">🔊</span>
        </button>

        {answered && (
          <p className={styles.hearWord}>
            <span dir={target.dir} lang={target.code}>
              {item.marked ?? item.word}
            </span>
            <Translit text={item.word} language={targetLanguage} known={item.translit} block />
            {item.meaning && <span className={styles.hearMeaning}>{item.meaning}</span>}
          </p>
        )}

        <ul className={styles.pictureGrid}>
          {item.options.map((option, n) => {
            const chosen = picked === option.id;
            const mark = !answered
              ? ""
              : option.correct
                ? styles.pictureRight
                : chosen
                  ? styles.pictureWrong
                  : "";
            return (
              <li key={option.id}>
                <button
                  type="button"
                  className={`${styles.pictureOption} ${mark}`}
                  disabled={answered}
                  onClick={() => answer(option.id, option.correct)}
                  aria-label={option.imageAlt || labels.picture(n + 1)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={styles.pictureImage} src={option.image} alt="" loading="lazy" />
                  {answered && option.correct && (
                    <span className={styles.pictureLabel} aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <p
          className={`${styles.feedback} ${answered ? (isRight ? styles.feedbackRight : styles.feedbackWrong) : ""}`}
          role="status"
        >
          {answered ? (isRight ? `😀 ${labels.right}` : `🙂 ${labels.wrong}`) : " "}
        </p>

        {answered && (
          <div className={learn.gradeRow}>
            <button className={learn.buttonPrimary} type="button" onClick={next}>
              {index + 1 < items.length ? `${labels.next} ${ui.dir === "rtl" ? "⬅" : "➡"}` : labels.finish}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
