"use client";

/**
 * The Hebrew-letter reading under a sentence, and the one switch that shows or
 * hides it. The choice is remembered on the device and shared with the book
 * reader, which has the same switch.
 */
import { useSyncExternalStore } from "react";
import type { LanguageCode } from "@learn/lib/lang";
import type { SentenceTranslits } from "@learn/lib/translit/sentence";
import learn from "@learn/components/learn/learn.module.css";
import translit from "@learn/components/learn/translit.module.css";
import { STUDY_LABELS } from "@learn/components/reader/study-labels";
import styles from "./games.module.css";

/** Same key as StudyReader. */
const KEY = "learn.study.translit";
const CHANGED = "learn-translit-changed";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function useShown(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(KEY) !== "0",
    () => true,
  );
}

export function TranslitToggle({
  translits,
  uiLanguage,
}: {
  translits: SentenceTranslits;
  uiLanguage: LanguageCode;
}) {
  const shown = useShown();
  // Nothing to show or hide: no switch.
  if (Object.keys(translits).length === 0) return null;
  const labels = STUDY_LABELS[uiLanguage];
  return (
    <button
      type="button"
      className={`${learn.buttonQuiet} ${styles.translitToggle}`}
      onClick={() => {
        window.localStorage.setItem(KEY, shown ? "0" : "1");
        window.dispatchEvent(new Event(CHANGED));
      }}
    >
      {shown ? labels.hideTranslit : labels.showTranslit}
    </button>
  );
}

export function SentenceReading({
  text,
  translits,
  uiLanguage,
}: {
  text: string;
  translits: SentenceTranslits;
  uiLanguage: LanguageCode;
}) {
  const shown = useShown();
  const reading = translits[text];
  if (!shown || !reading) return null;
  return (
    <span
      className={translit.block}
      dir="rtl"
      lang="he"
      title={reading.approximate ? STUDY_LABELS[uiLanguage].approximate : undefined}
    >
      {reading.text}
    </span>
  );
}
