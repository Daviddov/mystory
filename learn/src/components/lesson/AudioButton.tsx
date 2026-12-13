"use client";

/**
 * Hear one word.
 *
 * A real <button> with a real accessible name, 2.75rem square, and an inline
 * SVG speaker that is `aria-hidden` — the name is text, so a screen reader says
 * which word it will play rather than reading a glyph.
 *
 * THREE SOURCES, and the order matters because two of them are free:
 *
 * 1. `word.audio` WITH a span — a word read aloud inside a longer recording.
 *    Architecture rule 4: the narration already exists, so the tap seeks into
 *    it and stops at the word's end, and it costs nothing. Handled by the
 *    reading view's `useWordAudio`, which already does exactly this and is
 *    reused rather than reimplemented.
 * 2. `word.audio` with NO span — the file is this one word. `useWordAudio`
 *    cannot express that (it reaches a whole clip only through /api/say), so
 *    this is the one branch with its own element. It is a few lines and it
 *    keeps the type honest: a per-word clip is a real thing a content pipeline
 *    will produce.
 * 3. No `word.audio` at all — `POST /api/say`, the same endpoint the reader
 *    uses, through the same hook and the same in-tab cache.
 *
 * LANGUAGE. The form sent to /api/say is stripped of its reading marks through
 * the language registry (`speakableForm`), not through the reader's
 * `speakableWord`, whose regex is a Hebrew range and would leave Arabic
 * tashkīl in place.
 *
 * SERIALIZABLE PROPS ONLY. This is a client component, so it takes language
 * CODES and looks up the rules and the labels itself: `LanguageRules` holds a
 * RegExp and `LessonLabels` holds functions, and neither crosses the server
 * boundary.
 */
import { useRef, useState } from "react";
import { rulesFor } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import type { LanguageCode } from "@learn/lib/lang";
import { useWordAudio } from "@learn/components/reader/useWordAudio";
import type { WordTiming } from "@learn/lib/types";
import { labelsFor } from "./labels";
import { speakableForm } from "./marks";
import styles from "./lesson.module.css";
import type { LessonWord } from "./types";

export interface AudioButtonProps {
  word: LessonWord;
  /** The language of the word. Decides how marks are stripped before /api/say. */
  targetLanguage: LanguageCode;
  /** The language the button's own label is written in. */
  uiLanguage: LanguageCode;
  /** Appended to the accessible name, e.g. the meaning, so a list of buttons differs. */
  describedBy?: string;
}

export default function AudioButton({
  word,
  targetLanguage,
  uiLanguage,
  describedBy,
}: AudioButtonProps) {
  const rules = rulesFor(targetLanguage);
  const labels = labelsFor(uiLanguage);

  // Case 1: one span of a longer recording. `useWordAudio` indexes timings by
  // word position, and this component owns exactly one word, so it is index 0.
  const span: WordTiming[] | null = word.audio?.span ? [word.audio.span] : null;
  const hookAudio = useWordAudio({
    audioSrc: span ? word.audio?.src : undefined,
    timings: span,
  });

  // Case 2: the file is this one word.
  const clipRef = useRef<HTMLAudioElement | null>(null);
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipFailed, setClipFailed] = useState(false);
  const wholeClip = word.audio && !word.audio.span ? word.audio.src : null;

  const playing = clipPlaying || hookAudio.playing !== null;
  const loading = hookAudio.loading !== null;
  const failed = clipFailed || hookAudio.failed;

  function play(): void {
    if (wholeClip) {
      const element = clipRef.current;
      if (!element) return;
      setClipFailed(false);
      element.currentTime = 0;
      setClipPlaying(true);
      void element.play().catch(() => {
        setClipPlaying(false);
        setClipFailed(true);
      });
      return;
    }
    hookAudio.play({ index: 0, plain: speakableForm(word.targetMarked ?? word.target, rules) });
  }

  const name = describedBy ? `${labels.listen}: ${describedBy}` : labels.listen;

  return (
    <>
      {wholeClip && (
        <audio
          ref={clipRef}
          src={wholeClip}
          preload="none"
          onEnded={() => setClipPlaying(false)}
        />
      )}
      <button
        type="button"
        className={`${styles.audioButton} ${playing ? styles.audioButtonPlaying : ""}`}
        onClick={play}
        disabled={loading}
        aria-label={name}
      >
        <span className={styles.audioGlyph} aria-hidden="true">
          <Speaker />
        </span>
      </button>
      {/* Visually hidden but still in the accessibility tree, so the state of
          the button is announced. `hidden` would stop it being announced. */}
      <span role="status" className={learnStyles.srOnly}>
        {loading ? labels.listenLoading : failed ? labels.listenFailed : playing ? labels.listening : ""}
      </span>
    </>
  );
}

function Speaker() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false" aria-hidden="true">
      <path
        d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z"
        fill="currentColor"
      />
      <path
        d="M15.5 8.6a4.6 4.6 0 0 1 0 6.8M18 6a8 8 0 0 1 0 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
