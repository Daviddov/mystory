"use client";

/**
 * An instruction with a speaker beside it: "which picture fits?" said aloud.
 *
 * Every game and quiz puts one on its question line, so a learner who cannot
 * read the instruction can still hear it. For a learner who chose "cannot read
 * yet" on the language screen it also speaks by itself whenever the text
 * changes (a new question), without a tap.
 */
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { speakInstruction, stopSpeaking, type SpeechLanguage } from "@learn/components/reader/speak";
import { readsYetOnClient } from "@learn/lib/reading-mode";
import styles from "./say-aloud.module.css";

const LISTEN: Record<SpeechLanguage, string> = {
  he: "להקשיב להוראה",
  ar: "استمع إلى التعليمات",
  en: "Hear the instruction",
};

export default function SayAloud({
  text,
  language,
  children,
  className,
  autoPlay = true,
}: {
  /** What is said. Usually the same words the line shows. */
  text: string;
  /** The language `text` is written in: the interface's. */
  language: SpeechLanguage;
  /** What is shown; defaults to `text`. */
  children?: ReactNode;
  className?: string;
  /** Speak by itself for a non-reader. Off where the screen speaks something else first. */
  autoPlay?: boolean;
}) {
  const [playing, setPlaying] = useState(false);

  function say(): void {
    setPlaying(true);
    void speakInstruction(text, language)
      .catch(() => undefined)
      .finally(() => setPlaying(false));
  }

  useEffect(() => {
    if (!autoPlay || readsYetOnClient()) return;
    const timer = setTimeout(say, 250);
    return () => {
      clearTimeout(timer);
      stopSpeaking();
    };
    // Said again only when the instruction itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, language, autoPlay]);

  return (
    <span className={`${styles.line} ${className ?? ""}`}>
      <button
        type="button"
        className={`${styles.button} ${playing ? styles.playing : ""}`}
        onClick={say}
        aria-label={LISTEN[language]}
        title={LISTEN[language]}
      >
        <span aria-hidden="true">🔊</span>
      </button>
      <span>{children ?? text}</span>
    </span>
  );
}
