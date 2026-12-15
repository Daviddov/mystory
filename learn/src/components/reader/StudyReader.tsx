"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { LanguageCode } from "@learn/lib/lang";
import type { Book } from "@learn/lib/types";
import styles from "./Reader.module.css";
import study from "./StudyReader.module.css";
import { STUDY_LABELS } from "./study-labels";
import { isWord, type StudyPage, type StudyWord } from "./study-types";
import { NoVoiceError, speakPage, speakWord, stopSpeaking } from "./speak";

export interface StudyReaderProps {
  book: Book;
  /** One entry per page of `book`; null where that page has no translation. */
  pages: (StudyPage | null)[];
  /** The language the learner is learning and reads the story in. */
  learning: "ar" | "en";
  /** The language of the buttons and of the meanings. */
  ui: LanguageCode;
  initialPage?: number;
  /** The book's title in the language being learned, when it has one. */
  targetTitle?: string;
  /**
   * Opened from a lesson: the surface forms of the lesson's words in this
   * book, without marks and lower-cased (see `bareForm` in
   * src/lib/lessons/anchor). These words are marked in the text.
   */
  lessonForms?: readonly string[];
}

const MARKS = /[\u0591-\u05C7\u064B-\u065F\u0670\u0640]/g;

function bare(form: string): string {
  return form.replace(MARKS, "").toLowerCase();
}

const TRANSLIT_KEY = "learn.study.translit";
// Renamed when the Hebrew moved between the lines: it is on by default now.
const ORIGINAL_KEY = "learn.study.between";

function clamp(page: number, total: number): number {
  if (total <= 0 || !Number.isFinite(page)) return 0;
  return Math.min(Math.max(Math.trunc(page), 0), total - 1);
}

function readFlag(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  const value = window.localStorage.getItem(key);
  return value === null ? fallback : value === "1";
}

/**
 * The story in the language being learned, one page at a time.
 *
 *  - Every word is a button: a tap says it and opens a card with its
 *    transliteration and meaning.
 *  - Arabic words carry their transliteration in Hebrew letters underneath,
 *    which the learner can hide once the script is familiar.
 *  - "Listen to the page" reads the whole page aloud.
 *  - The Hebrew sits under each word it translates (or under the sentence,
 *    where no word could be matched), and can be hidden.
 */
export function StudyReader({
  book,
  pages,
  learning,
  ui,
  initialPage = 0,
  targetTitle,
  lessonForms,
}: StudyReaderProps) {
  const lessonSet = new Set(lessonForms ?? []);
  const labels = STUDY_LABELS[ui];
  const total = book.pages.length;
  const textDir = learning === "ar" ? "rtl" : "ltr";
  const uiDir = ui === "en" ? "ltr" : "rtl";

  const [position, setPosition] = useState(() => clamp(initialPage, total));
  const [selected, setSelected] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState<"page" | number | `s${number}` | null>(null);
  const [failed, setFailed] = useState<"" | "failed" | "noVoice">("");
  const [showTranslit, setShowTranslit] = useState(true);
  const [showOriginal, setShowOriginal] = useState(true);
  const token = useRef(0);

  // Remembered between books, read after mount so the server render matches.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowTranslit(readFlag(TRANSLIT_KEY, true));
    setShowOriginal(readFlag(ORIGINAL_KEY, true));
  }, []);

  const page = book.pages[position];
  const target = pages[position] ?? null;

  const words: StudyWord[] = target ? target.segments.flatMap((segment) => segment.tokens).filter(isWord) : [];
  const selectedWord = selected === null ? null : (words[selected] ?? null);
  const hasTranslit = words.some((w) => w.translit);

  const stop = useCallback(() => {
    token.current += 1;
    stopSpeaking();
    setSpeaking(null);
  }, []);

  const turn = useCallback(
    (delta: number) => {
      stop();
      setSelected(null);
      setFailed("");
      setPosition((p) => clamp(p + delta, total));
    },
    [stop, total],
  );

  useEffect(() => stop, [stop]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      // The next page is in the direction the text runs.
      const forward = textDir === "rtl" ? "ArrowLeft" : "ArrowRight";
      const back = textDir === "rtl" ? "ArrowRight" : "ArrowLeft";
      if (event.key === forward) turn(1);
      else if (event.key === back) turn(-1);
      else if (event.key === "Escape") setSelected(null);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [turn, textDir]);

  const run = (what: "page" | number | `s${number}`, play: () => Promise<void>) => {
    const mine = ++token.current;
    setSpeaking(what);
    setFailed("");
    play()
      .catch((error: unknown) => {
        if (token.current === mine) setFailed(error instanceof NoVoiceError ? "noVoice" : "failed");
      })
      .finally(() => {
        if (token.current === mine) setSpeaking(null);
      });
  };

  const onWord = (index: number) => {
    const word = words[index];
    if (!word) return;
    setSelected(index);
    run(index, () => speakWord(word.plain, learning));
  };

  const onPage = () => {
    if (!target) return;
    if (speaking === "page") {
      stop();
      return;
    }
    setSelected(null);
    run("page", () => speakPage(target.plainText, learning, target.audio));
  };

  const onSentence = (index: number, text: string) => {
    if (speaking === `s${index}`) {
      stop();
      return;
    }
    run(`s${index}`, () => speakPage(text, learning));
  };

  const toggleTranslit = () => {
    const next = !showTranslit;
    setShowTranslit(next);
    window.localStorage.setItem(TRANSLIT_KEY, next ? "1" : "0");
  };

  const toggleOriginal = () => {
    const next = !showOriginal;
    setShowOriginal(next);
    window.localStorage.setItem(ORIGINAL_KEY, next ? "1" : "0");
  };

  if (!page) return null;

  const hebrew = page.textNikud ?? page.text;
  // Each word's position among the page's words, worked out before rendering.
  let counter = 0;
  const numbered = (target?.segments ?? []).map((segment) => ({
    hebrew: segment.hebrew,
    // The whole Hebrew sentence is shown only where no word of it found its
    // Hebrew word: once the translation sits under the words, a second copy
    // under the line is the same Hebrew twice.
    aligned: segment.tokens.some((t) => isWord(t) && t.gloss),
    spoken: segment.tokens.map((t) => (isWord(t) ? t.plain : t.gap)).join(" "),
    tokens: segment.tokens.map((token) => ({ token, index: isWord(token) ? counter++ : -1 })),
  }));

  return (
    <article className={styles.reader} dir={uiDir} lang={ui}>
      <header className={styles.header}>
        <h1 className={styles.title} lang={targetTitle ? learning : "he"} dir={targetTitle ? textDir : "rtl"}>
          {targetTitle ?? book.title}
          {targetTitle ? (
            <small className={study.subtitle} lang="he" dir="rtl">
              {book.title}
            </small>
          ) : null}
        </h1>
        <p className={styles.progress}>{labels.pageOf(position + 1, total)}</p>
      </header>

      {page.image ? (
        <figure className={`${styles.illustration} ${study.figure}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.image} alt={page.imageAlt ?? ""} className={styles.image} />
        </figure>
      ) : null}

      {target ? (
        <>
          <div className={study.tools}>
            <button
              type="button"
              className={study.tool}
              data-on={speaking === "page" ? "" : undefined}
              onClick={onPage}
            >
              {speaking === "page" ? labels.stopListening : labels.listenPage}
            </button>
            {hasTranslit ? (
              <button type="button" className={study.tool} aria-pressed={showTranslit} onClick={toggleTranslit}>
                {showTranslit ? labels.hideTranslit : labels.showTranslit}
              </button>
            ) : null}
            <button type="button" className={study.tool} aria-pressed={showOriginal} onClick={toggleOriginal}>
              {showOriginal ? labels.hideOriginal : labels.showOriginal}
            </button>
          </div>

          <div className={study.text} lang={learning} dir={textDir}>
            {numbered.map((segment, segmentIndex) => (
              <div className={study.segment} key={segmentIndex}>
              <p className={study.line}>
                <button
                  type="button"
                  className={study.sayLine}
                  data-on={speaking === `s${segmentIndex}` ? "" : undefined}
                  onClick={() => onSentence(segmentIndex, segment.spoken)}
                  aria-label={labels.listenLine}
                  title={labels.listenLine}
                >
                  🔊
                </button>
                {segment.tokens.map(({ token, index }, tokenIndex) => {
                  if (!isWord(token)) return <Fragment key={tokenIndex}>{token.gap}</Fragment>;
                  return (
                    <button
                      key={tokenIndex}
                      type="button"
                      className={study.word}
                      data-selected={selected === index ? "" : undefined}
                      data-lesson={lessonSet.size > 0 && lessonSet.has(bare(token.plain)) ? "" : undefined}
                      data-playing={speaking === index ? "" : undefined}
                      onClick={() => onWord(index)}
                    >
                      <span className={study.wordText}>{token.word}</span>
                      {showTranslit && token.translit ? (
                        <span
                          className={study.translit}
                          data-approximate={token.approximate ? "" : undefined}
                          lang="he"
                          dir="rtl"
                          aria-hidden="true"
                        >
                          {token.translit}
                        </span>
                      ) : null}
                      {showOriginal && token.gloss ? (
                        <span
                          className={study.gloss}
                          data-guess={token.glossGuess ? "" : undefined}
                          lang="he"
                          dir="rtl"
                          aria-hidden="true"
                        >
                          {token.gloss}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </p>
              {showOriginal && segment.hebrew && !segment.aligned ? (
                <p className={study.between} lang="he" dir="rtl">
                  {segment.hebrew}
                </p>
              ) : null}
              </div>
            ))}
          </div>

          <p className={styles.hint}>{labels.hint}</p>
        </>
      ) : (
        <p className={study.missing}>{labels.noTranslation(labels.languageName[learning])}</p>
      )}

      <p className={styles.status} role="status" aria-live="polite">
        {failed === "noVoice" ? labels.noVoice(labels.languageName[learning]) : failed ? labels.playFailed : ""}
      </p>

      {selectedWord ? (
        <aside className={study.card} aria-label={labels.wordCard}>
          <p className={study.cardWord} lang={learning} dir={textDir}>
            {selectedWord.word}
          </p>
          {selectedWord.translit ? (
            <p className={study.cardTranslit} lang="he" dir="rtl">
              {selectedWord.translit}
              {selectedWord.approximate ? <small className={study.approx}> · {labels.approximate}</small> : null}
            </p>
          ) : null}
          <p className={study.cardMeaning}>{selectedWord.meaning ?? selectedWord.gloss ?? labels.noMeaning}</p>
          <div className={study.cardActions}>
            <button type="button" className={study.tool} onClick={() => selected !== null && onWord(selected)}>
              {labels.listenWord}
            </button>
            <button type="button" className={study.tool} onClick={() => setSelected(null)}>
              {labels.close}
            </button>
          </div>
        </aside>
      ) : null}

      {!target ? (
        <section className={study.original} lang="he" dir="rtl" aria-label={labels.originalTitle}>
          {hebrew.split(/\r?\n/).filter((l) => l.trim()).map((line, i) => (
            <p key={i} className={study.originalLine}>
              {line}
            </p>
          ))}
        </section>
      ) : null}

      <nav className={styles.nav} aria-label={labels.pageNav}>
        <button type="button" className={styles.navButton} onClick={() => turn(-1)} disabled={position === 0}>
          {labels.previousPage}
        </button>
        <button
          type="button"
          className={`${styles.navButton} ${study.next}`}
          onClick={() => turn(1)}
          disabled={position >= total - 1}
        >
          {labels.nextPage}
        </button>
      </nav>
    </article>
  );
}
