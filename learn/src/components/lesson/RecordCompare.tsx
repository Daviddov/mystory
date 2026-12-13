"use client";

/**
 * Hear the word, record yourself, hear both, record again.
 *
 * THE TWO CLIPS ARE THE WHOLE FEATURE. The model on one side, the learner's own
 * take on the other, the same circle at the same size, each with its name above
 * it in the learner's own language. The learner plays one, plays the other, and
 * decides. Nothing on this screen tells them whether they were right, and the
 * absence is the design: see the header of `./StageSpeak.tsx` for why no number
 * appears here and why no recogniser is called.
 *
 * WHY THE MODEL BUTTON LIVES HERE AND NOT IN THE CARD ABOVE. `TeachCard` draws
 * its own listen button, and in this mode it is told not to (`showAudio`): two
 * buttons for the same clip, one of them far from the learner's own, is how a
 * comparison stops being a comparison. The one button is `AudioButton`, with
 * all three of its sources — a span of real narration, a single-word file,
 * `POST /api/say` — unchanged and unduplicated.
 *
 * THE LEARNER'S CLIP has its own small `<audio>` and a PLAY TRIANGLE rather
 * than a speaker, so the two buttons differ in shape and not only in position.
 * It appears only once there is something in it: an empty circle that does
 * nothing when pressed is the dead button this file is written to avoid.
 *
 * STATE WITHOUT COLOUR. Recording changes three things at once — the glyph
 * becomes a stop square, the border thickens, and the word "recording" is
 * printed beside the button — so it reads on a greyscale screen and to someone
 * who cannot tell the accent colour from the paper. The pulsing dot is
 * decoration, it is `aria-hidden`, and it stops under
 * `prefers-reduced-motion`.
 *
 * ANNOUNCED LIKE EVERY OTHER AUDIO CONTROL IN THIS FOLDER: one visually hidden
 * `role="status"` span, present in the accessibility tree at all times and
 * holding the current state as a sentence, exactly as `AudioButton.tsx` does
 * it. `hidden` would stop it being announced; `srOnly` does not.
 *
 * HONEST FAILURE. A browser with no `MediaRecorder` gets the line saying so and
 * NO record button. A learner who refuses the microphone gets the line saying
 * what they can do about it and KEEPS the button, because allowing the
 * microphone in the browser and pressing again is a real repair. Either way the
 * model clip still plays and the stage still finishes.
 */
import { useRef, useState } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import AudioButton from "./AudioButton";
import { labelsFor } from "./labels";
import { meaningLabel } from "./MeaningSide";
import { canOfferRecording, troubleOf } from "./recorder";
import { useRecorder } from "./useRecorder";
import styles from "./lesson.module.css";
import type { LessonWord } from "./types";

export interface RecordCompareProps {
  word: LessonWord;
  /** The language of the word, for the model clip. */
  targetLanguage: LanguageCode;
  /** The language every label on this row is written in. */
  uiLanguage: LanguageCode;
}

export default function RecordCompare({
  word,
  targetLanguage,
  uiLanguage,
}: RecordCompareProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  // The word's id resets the recorder: one word's take is not the learner
  // saying the next one, and the clip is revoked rather than carried over.
  const recorder = useRecorder({ resetKey: word.id });

  const ownRef = useRef<HTMLAudioElement | null>(null);
  const [ownPlaying, setOwnPlaying] = useState(false);

  // A retake replaces the clip under the player, so whatever was playing is
  // not playing any more and must not still be announced.
  //
  // Adjusted DURING RENDER against the clip this component last saw, rather
  // than in an effect watching `clipUrl`. An effect would run after the new
  // clip had already been painted with "playing" still announced beside it,
  // and React permits exactly this shape — a component setting its own state
  // while rendering — for the case of state that has to follow a value from
  // outside. It re-renders before anything reaches the screen.
  const [seenClip, setSeenClip] = useState(recorder.clipUrl);
  if (seenClip !== recorder.clipUrl) {
    setSeenClip(recorder.clipUrl);
    setOwnPlaying(false);
  }

  const recording = recorder.status === "recording";
  const asking = recorder.status === "asking";
  const trouble = troubleOf(recorder.status);

  function playOwn(): void {
    const element = ownRef.current;
    if (!element) return;
    element.currentTime = 0;
    setOwnPlaying(true);
    void element.play().catch(() => setOwnPlaying(false));
  }

  /** The record button's accessible name, which is also printed beside it. */
  const recordName = recording
    ? labels.recordStop
    : recorder.clipUrl
      ? labels.recordAgain
      : labels.recordStart;

  const troubleLine =
    trouble === "denied"
      ? labels.recordDenied
      : trouble === "unsupported"
        ? labels.recordUnsupported
        : trouble === "failed"
          ? labels.recordFailed
          : "";

  /** One sentence for the live region: where the recorder is, right now. */
  const announcement = asking
    ? labels.recordAsking
    : recording
      ? labels.recordBusy
      : troubleLine ||
        (ownPlaying
          ? labels.recordPlaying
          : recorder.status === "clip"
            ? labels.recordReady
            : "");

  return (
    <div className={styles.recordRow} dir={ui.dir} lang={ui.code}>
      {/* Not printed at a browser that cannot record: inviting someone to do
          something impossible is its own kind of dead button. */}
      {canOfferRecording(recorder.status) && (
        <p className={styles.recordHint}>{labels.recordLead}</p>
      )}

      <div className={styles.clipPair}>
        <div className={styles.clip}>
          <span className={styles.clipLabel}>{labels.recordModel}</span>
          <AudioButton
            word={word}
            targetLanguage={targetLanguage}
            uiLanguage={uiLanguage}
            describedBy={meaningLabel(word, uiLanguage)}
          />
        </div>

        {/* Only once there is something to play. */}
        {recorder.clipUrl && (
          <div className={styles.clip}>
            <span className={styles.clipLabel}>{labels.recordMine}</span>
            <audio
              ref={ownRef}
              src={recorder.clipUrl}
              preload="auto"
              onEnded={() => setOwnPlaying(false)}
            />
            <button
              type="button"
              className={`${styles.audioButton} ${ownPlaying ? styles.audioButtonPlaying : ""}`}
              onClick={playOwn}
              aria-label={labels.recordPlay}
            >
              <span className={styles.audioGlyph} aria-hidden="true">
                <Play />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* No button at all where pressing one could not work. */}
      {canOfferRecording(recorder.status) && (
        <div className={styles.recordActions}>
          <button
            type="button"
            className={`${styles.recordButton} ${recording ? styles.recordButtonLive : ""}`}
            onClick={recording ? recorder.stop : recorder.start}
            disabled={asking}
            aria-label={recordName}
          >
            <span className={styles.audioGlyph} aria-hidden="true">
              {recording ? <StopSquare /> : <Microphone />}
            </span>
          </button>
          {recording ? (
            <span className={styles.recordLive}>
              <span className={styles.recordDot} aria-hidden="true" />
              {labels.recordBusy}
            </span>
          ) : (
            <span className={styles.recordHint}>{asking ? labels.recordAsking : recordName}</span>
          )}
        </div>
      )}

      {troubleLine && <p className={learnStyles.warning}>{troubleLine}</p>}

      {/* Said the first time the learner reaches for the microphone, and kept
          on screen afterwards: a microphone button that does not explain
          itself is a reason not to press it. */}
      {recorder.everRecorded && <p className={learnStyles.note}>{labels.recordPrivacy}</p>}

      {/* Visually hidden, still in the accessibility tree, so every state the
          recorder reaches is announced. Same pattern as AudioButton. */}
      <span role="status" className={learnStyles.srOnly}>
        {announcement}
      </span>
    </div>
  );
}

function Microphone() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false" aria-hidden="true">
      <rect x="9.25" y="2.75" width="5.5" height="11" rx="2.75" fill="currentColor" />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.25M8.75 21.25h6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StopSquare() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false" aria-hidden="true">
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function Play() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false" aria-hidden="true">
      <path d="M8 5.5 18.5 12 8 18.5z" fill="currentColor" />
    </svg>
  );
}
