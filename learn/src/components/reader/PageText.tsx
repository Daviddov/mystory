"use client";

import { Fragment } from "react";
import type { ReaderWord } from "./nikud";
import styles from "./Reader.module.css";

export interface PageTextProps {
  /** The page's words, grouped by its line breaks. */
  lines: ReaderWord[][];
  /** The word being played, the word waiting for audio, the word last tapped. */
  playingIndex: number | null;
  loadingIndex: number | null;
  selectedIndex: number | null;
  onWordTap: (word: ReaderWord) => void;
}

/**
 * The text of one page. Every word is a real <button>, because every word does
 * something when you press it: tapping plays it, tapping it again opens the
 * translation. A div with an onClick would be invisible to the keyboard and to
 * assistive technology, and this screen is where the learner spends nearly all
 * of their time.
 *
 * The accessible name of each button is the Hebrew word itself, marked
 * `lang="he"` so a screen reader pronounces it with Hebrew phonetics instead of
 * spelling it out in the interface language. What the buttons do is explained
 * once, visibly, below the text (Reader renders the hint) rather than repeated
 * into every one of a hundred buttons as a description.
 */
export function PageText({ lines, playingIndex, loadingIndex, selectedIndex, onWordTap }: PageTextProps) {
  return (
    <div className={styles.text} lang="he" dir="rtl">
      {lines.map((line, lineIndex) => (
        <p className={styles.line} key={lineIndex}>
          {line.map((word, position) => (
            <Fragment key={word.index}>
              {position > 0 ? " " : null}
              <button
                type="button"
                lang="he"
                className={styles.word}
                data-playing={word.index === playingIndex ? "" : undefined}
                data-loading={word.index === loadingIndex ? "" : undefined}
                data-selected={word.index === selectedIndex ? "" : undefined}
                data-known={word.known ? "" : undefined}
                aria-current={word.index === selectedIndex ? "true" : undefined}
                onClick={() => onWordTap(word)}
              >
                {word.display}
              </button>
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
