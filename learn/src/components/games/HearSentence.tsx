"use client";

/**
 * A speaker beside a sentence in the language being learned: tap to hear it.
 *
 * The picture games show the sentence as text only, so a learner who cannot
 * read it yet — or wants to hear how it sounds — had no way in. This reads it
 * with `speakPage`: the server's voice, else the device's. It never plays by
 * itself; hearing the sentence is the learner's choice, not part of the
 * question.
 */
import { useEffect, useState } from "react";
import { speakPage, stopSpeaking } from "@learn/components/reader/speak";
import type { LanguageCode } from "@learn/lib/lang";
import sayStyles from "@learn/components/learn/say-aloud.module.css";

/** Turns off the highlight of the speaker that is playing: a stopped clip never reports its end. */
let release: (() => void) | null = null;

export default function HearSentence({
  text,
  language,
  label,
}: {
  /** The sentence, in the language being learned. */
  text: string;
  language: LanguageCode;
  /** Accessible name, in the learner's own language. */
  label: string;
}) {
  const [playing, setPlaying] = useState(false);

  // A new question silences the last sentence.
  useEffect(() => () => stopSpeaking(), [text]);

  function play(): void {
    release?.();
    const off = () => setPlaying(false);
    release = off;
    setPlaying(true);
    void speakPage(text, language)
      .catch(() => undefined)
      .finally(() => {
        off();
        if (release === off) release = null;
      });
  }

  return (
    <button
      type="button"
      className={`${sayStyles.button} ${playing ? sayStyles.playing : ""}`}
      onClick={play}
      aria-label={label}
      title={label}
    >
      <span aria-hidden="true">🔊</span>
    </button>
  );
}
