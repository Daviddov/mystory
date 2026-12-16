"use client";

/**
 * A written lesson story (src/lib/lessons/tales), one page at a time with
 * previous / next arrows (and the keyboard's arrow keys). Each lesson
 * word in the text is a button: the word as the lesson spells it (pointed),
 * its transliteration under it, and a tap says it aloud the same way the word
 * cards do.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { useWordAudio } from "@learn/components/reader/useWordAudio";
import { labelsFor } from "./labels";
import { speakableForm } from "./marks";
import styles from "./flow.module.css";

export interface TaleWordView {
  target: string;
  shown: string;
  translit?: string;
  meaning?: string;
}

export type TalePieceView = { text: string } | { word: string };

export interface TalePageView {
  /** Emoji, shown when the page has no picture. */
  art: string;
  /** The page's drawn picture. */
  image?: string;
  /** The page read aloud. */
  audio?: string;
  pieces: TalePieceView[];
  refrain?: string;
}

export interface TaleViewProps {
  pages: readonly TalePageView[];
  words: Readonly<Record<string, TaleWordView>>;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  listenLabel: string;
  stopLabel: string;
  /** Shown under the last page only: the end of the story and where to go next. */
  endSlot?: ReactNode;
}

export default function TaleView({
  pages,
  words,
  targetLanguage,
  uiLanguage,
  listenLabel,
  stopLabel,
  endSlot,
}: TaleViewProps) {
  const target = rulesFor(targetLanguage);
  const ui = rulesFor(uiLanguage);
  const audio = useWordAudio({ timings: null });
  const [order] = useState(() => Object.keys(words));
  const reader = useRef<HTMLAudioElement | null>(null);
  const [reading, setReading] = useState<number | null>(null);

  const labels = labelsFor(uiLanguage);
  const [current, setCurrent] = useState(0);
  const last = pages.length - 1;
  const card = useRef<HTMLDivElement | null>(null);

  useEffect(() => () => reader.current?.pause(), []);

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(last, to));
      if (next === current) return;
      reader.current?.pause();
      setReading(null);
      setCurrent(next);
      // Keep the card in view when the page above it is long.
      const top = card.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) card.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    },
    [current, last],
  );

  // Arrow keys turn the page. In a right-to-left story the left arrow is "next".
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const forward = (event.key === "ArrowLeft") === (ui.dir === "rtl");
      go(current + (forward ? 1 : -1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, go, ui.dir]);

  // Fetch every picture up front (a story has 6-8 small ones), so turning the
  // page shows the next picture at once.
  useEffect(() => {
    for (const page of pages) if (page.image) new Image().src = page.image;
  }, [pages]);

  function read(pageIndex: number, src: string): void {
    reader.current?.pause();
    if (reading === pageIndex) {
      setReading(null);
      return;
    }
    const clip = new Audio(src);
    reader.current = clip;
    clip.onended = () => setReading((now) => (now === pageIndex ? null : now));
    setReading(pageIndex);
    clip.play().catch(() => setReading(null));
  }

  function say(word: TaleWordView): void {
    reader.current?.pause();
    setReading(null);
    const index = order.indexOf(word.target);
    audio.play({ index: index < 0 ? 0 : index, plain: speakableForm(word.shown, target) });
  }

  const page = pages[current];
  if (!page) return null;
  const pageIndex = current;
  const arrowBack = ui.dir === "rtl" ? "→" : "←";
  const arrowNext = ui.dir === "rtl" ? "←" : "→";

  return (
    <div className={styles.tale} dir={ui.dir} lang={ui.code} ref={card}>
      <section className={styles.talePage} aria-label={labels.progressOf(pageIndex + 1, pages.length)}>
        {page.image ? (
          // Small static pictures from public/: a plain img, no optimizer round trip.
          <img className={styles.taleArt} src={page.image} alt="" key={page.image} />
        ) : (
          <div className={styles.taleWordArt} aria-hidden="true">
            {page.art}
          </div>
        )}
        <p className={styles.taleText}>
          {page.pieces.map((piece, index) => {
            if ("text" in piece) return <span key={index}>{piece.text}</span>;
            const word = words[piece.word];
            if (!word) {
              return (
                <bdi key={index} lang={target.code}>
                  <strong>{piece.word}</strong>
                </bdi>
              );
            }
            const at = order.indexOf(word.target);
            return (
              <button
                key={index}
                type="button"
                className={styles.taleWord}
                onClick={() => say(word)}
                data-playing={audio.playing === at ? "" : undefined}
                title={word.meaning}
              >
                <bdi className={styles.taleWordTarget} lang={target.code} dir={target.dir}>
                  {word.shown}
                </bdi>
                {word.translit && <span className={styles.taleWordTranslit}>{word.translit}</span>}
              </button>
            );
          })}
          {page.refrain && <span className={styles.taleRefrain}>{page.refrain}</span>}
        </p>
        {page.audio && (
          <button
            type="button"
            className={styles.taleListen}
            onClick={() => read(pageIndex, page.audio ?? "")}
            aria-pressed={reading === pageIndex}
          >
            <span aria-hidden="true">{reading === pageIndex ? "⏸" : "🔊"}</span>{" "}
            {reading === pageIndex ? stopLabel : listenLabel}
          </button>
        )}
      </section>

      <nav className={styles.taleNav} aria-label={labels.progressOf(current + 1, pages.length)}>
        <button
          type="button"
          className={styles.taleNavButton}
          onClick={() => go(current - 1)}
          disabled={current === 0}
        >
          <span aria-hidden="true">{arrowBack}</span> {labels.previous}
        </button>
        <span className={styles.taleCounter} role="status">
          {labels.progressOf(current + 1, pages.length)}
        </span>
        <button
          type="button"
          className={styles.taleNavButtonNext}
          onClick={() => go(current + 1)}
          disabled={current === last}
        >
          {labels.next} <span aria-hidden="true">{arrowNext}</span>
        </button>
      </nav>
      <ol className={styles.taleDots} aria-hidden="true">
        {pages.map((_, index) => (
          <li key={index}>
            <button
              type="button"
              tabIndex={-1}
              className={index === current ? styles.taleDotHere : styles.taleDot}
              onClick={() => go(index)}
            />
          </li>
        ))}
      </ol>
      {current === last && endSlot}
    </div>
  );
}
