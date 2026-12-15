"use client";

/**
 * A written lesson story (src/lib/lessons/tales), page under page. Each lesson
 * word in the text is a button: the word as the lesson spells it (pointed),
 * its transliteration under it, and a tap says it aloud the same way the word
 * cards do.
 */
import { useEffect, useRef, useState } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { useWordAudio } from "@learn/components/reader/useWordAudio";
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
}

export default function TaleView({
  pages,
  words,
  targetLanguage,
  uiLanguage,
  listenLabel,
  stopLabel,
}: TaleViewProps) {
  const target = rulesFor(targetLanguage);
  const ui = rulesFor(uiLanguage);
  const audio = useWordAudio({ timings: null });
  const [order] = useState(() => Object.keys(words));
  const reader = useRef<HTMLAudioElement | null>(null);
  const [reading, setReading] = useState<number | null>(null);

  useEffect(() => () => reader.current?.pause(), []);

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

  return (
    <div className={styles.tale} dir={ui.dir} lang={ui.code}>
      {pages.map((page, pageIndex) => (
        <section className={styles.talePage} key={pageIndex} aria-label={`${pageIndex + 1}`}>
          {page.image ? (
            // Small static pictures from public/: a plain img, no optimizer round trip.
            <img className={styles.taleArt} src={page.image} alt="" loading={pageIndex < 2 ? "eager" : "lazy"} />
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
      ))}
    </div>
  );
}
