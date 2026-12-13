"use client";

/**
 * Review of the words that are due.
 *
 * THE DESIGN RULE, from the architecture doc: a word is surfaced inside a
 * sentence from a story the learner has already read — never as a bare
 * flashcard. That is enforced here rather than merely encouraged: a due word
 * with no example sentence is dropped from the session and counted, because
 * showing it alone would be the wrong exercise. The queue is therefore
 * `due(states)` filtered by what `examples` can illustrate.
 *
 * The sentence appears first with the word blanked out, so recall is tested
 * against context the learner has met before; only then is the word revealed
 * and the learner says whether they had it. `review(state, correct)` does all
 * the scheduling — this component never computes a strength or a due date.
 *
 * Example sentences are PROPS. This component fetches nothing.
 *
 * TWO LANGUAGES ON ONE SCREEN, and this component used to confuse them. Every
 * word of its chrome was a Hebrew literal and both the sentence and the word
 * were marked `lang="he"`, which made it the last Hebrew island on a screen
 * whose page had already been made neutral through `ShelfLabels`. They are
 * separate facts and now come from separate places:
 *
 *   `uiLanguage`       the language the learner reads the app in, from the
 *                      learner. Decides the chrome and this subtree's `dir`.
 *   `example.language` the language of the BOOK the sentence came out of. Decides
 *                      `lang`/`dir` on the sentence, the pointed form and the
 *                      base form, so a Hebrew sentence inside an English
 *                      interface is still laid out right-to-left and is not
 *                      read aloud with English phonics.
 *
 * SERIALIZABLE PROPS ONLY, for the reason `src/components/lesson/AudioButton.tsx`
 * sets out at length: this is a client component, so it takes a language CODE
 * and looks the tables up itself. `ReviewLabels` holds functions and
 * `LanguageRules` holds a RegExp; neither crosses the server boundary.
 *
 * The two empty states are read out of `ShelfLabels` rather than copied into
 * `ReviewLabels`: they are the same two sentences the page says when it filters
 * the session away before this component is ever reached, and one fact said in
 * two tables drifts.
 *
 * Deliberately absent: streaks, points, levels, leagues, daily goals. The one
 * number shown at the end is how many words moved up and how many come back,
 * which is the measured outcome of the product.
 */
import { useMemo, useRef, useState, useTransition } from "react";
import { due, review } from "@learn/lib/knowledge";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import type { Lemma, NikudLevel, WordState } from "@learn/lib/types";
import styles from "./learn.module.css";
import { splitAround } from "./highlight";
import { reviewLabelsFor, shelfLabelsFor } from "./labels";
import type { ReviewExample } from "./types";

export interface ReviewProps {
  /**
   * The learner's word states. `due(states, now)` is applied here, so either
   * all states or an already-filtered list may be passed — the filter is
   * idempotent — and the order is whatever `due` returns: soonest first.
   */
  states: WordState[];
  /**
   * The ISO timestamp to judge "due" against. Pass the one the server used, so
   * the server render and the hydrated render pick exactly the same words.
   * Omitted, the component uses the browser clock.
   */
  now?: string;
  /**
   * Candidate sentences per lemma, taken from books the learner has ALREADY
   * READ. More than one may be supplied; the first is used, so put the clearest
   * sentence first. A lemma with no entry (or an empty array) is skipped.
   */
  examples: Readonly<Record<Lemma, readonly ReviewExample[]>>;
  /** Follows the learner, never the book. Decides whether sentences are pointed. */
  nikudLevel: NikudLevel;
  /** The language the chrome is written in. A code, never a label table. */
  uiLanguage: LanguageCode;
  /**
   * Persists the graded states. Called once when the session ends, with the
   * output of `review()` for every word answered. A server action.
   */
  onGraded: (graded: WordState[]) => Promise<void> | void;
  /** Longest session. Default 12 — a review is minutes, not a shift. */
  maxItems?: number;
}

interface Item {
  state: WordState;
  example: ReviewExample;
}

export default function Review({
  states,
  examples,
  nikudLevel,
  uiLanguage,
  onGraded,
  now,
  maxItems = 12,
}: ReviewProps) {
  const labels = reviewLabelsFor(uiLanguage);
  const shelf = shelfLabelsFor(uiLanguage);
  const ui = rulesFor(uiLanguage);

  const { items, skipped, dueCount } = useMemo(() => {
    const usable: Item[] = [];
    const dueStates = due(states, now ? new Date(now) : undefined);
    let without = 0;

    for (const state of dueStates) {
      const candidates = examples[state.lemma];
      if (!candidates || candidates.length === 0) {
        without += 1;
        continue;
      }
      if (usable.length < maxItems) usable.push({ state, example: candidates[0] });
    }

    return { items: usable, skipped: without, dueCount: dueStates.length };
  }, [states, examples, maxItems, now]);

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [graded, setGraded] = useState<WordState[]>([]);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function save(all: WordState[], finished: boolean) {
    setFailed(false);
    startSaving(async () => {
      try {
        await onGraded(all);
        if (finished) setDone(true);
      } catch {
        setFailed(true);
      }
    });
  }

  function grade(correct: boolean) {
    const item = items[index];
    const next = [...graded, review(item.state, correct)];
    setGraded(next);
    setRevealed(false);

    if (index + 1 >= items.length) save(next, true);
    else setIndex(index + 1);
  }

  /**
   * Plays just this word out of the page audio, using the timings the page
   * already carries (rule 4: existing timings cost nothing). No TTS fallback
   * here — that belongs to whoever owns audio, not to this component.
   */
  function playWord() {
    const audio = audioRef.current;
    const timing = items[index]?.example.timing;
    if (!audio || !timing) return;

    audio.currentTime = timing.start;
    const stop = () => {
      if (audio.currentTime >= timing.end) {
        audio.pause();
        audio.removeEventListener("timeupdate", stop);
      }
    };
    audio.addEventListener("timeupdate", stop);
    void audio.play().catch(() => audio.removeEventListener("timeupdate", stop));
  }

  if (items.length === 0) {
    return (
      <section aria-label={labels.sessionLabel} dir={ui.dir} lang={ui.code}>
        <p className={styles.empty}>
          {dueCount === 0 ? shelf.reviewNoneBody : shelf.reviewWaitingBody(dueCount)}
        </p>
      </section>
    );
  }

  if (done) {
    const up = graded.filter((state, i) => state.strength > items[i].state.strength).length;
    return (
      <section
        aria-label={labels.summaryLabel}
        className={styles.result}
        dir={ui.dir}
        lang={ui.code}
      >
        <h2 className={styles.sectionHead}>{labels.doneTitle}</h2>
        <p>
          <span className={styles.resultNumber}>{labels.movedUpCount(up)}</span>
          {labels.movedUpBody(graded.length - up)}
        </p>
        <p className={styles.cardBody}>{labels.doneNote}</p>
      </section>
    );
  }

  const item = items[index];
  const example = item.example;
  // The book's language, not the learner's. See the note at the top.
  const target = rulesFor(example.language);
  const pointed = nikudLevel === "none" ? undefined : example.sentenceNikud;
  const sentence = pointed ?? example.sentence;
  const targetWord = pointed ? (example.surfaceNikud ?? example.surface) : example.surface;
  const offset = pointed ? example.offsetNikud : example.offset;
  const split = splitAround(sentence, targetWord, offset);

  return (
    <section aria-label={labels.sessionLabel} dir={ui.dir} lang={ui.code}>
      <p className={styles.counter} role="status">
        {labels.wordOf(index + 1, items.length)}
        {skipped > 0 && labels.waitingForSentence(skipped)}
      </p>

      <div className={styles.reviewCard}>
        <p className={styles.sentence} dir={target.dir} lang={target.code}>
          {split ? (
            <>
              {split.before}
              {revealed ? (
                <strong className={styles.highlight}>{split.match}</strong>
              ) : (
                <span className={styles.cloze}>
                  <span className={styles.srOnly} dir={ui.dir} lang={ui.code}>
                    {labels.missingWord}
                  </span>
                  <span aria-hidden="true">?</span>
                </span>
              )}
              {split.after}
            </>
          ) : (
            sentence
          )}
        </p>

        <p className={styles.source}>{labels.source(example.bookTitle, example.pageIndex + 1)}</p>

        {revealed && (
          <div className={styles.answer} role="status">
            <p className={styles.wordNikud} dir={target.dir} lang={target.code}>
              {example.surfaceNikud ?? example.surface}
            </p>
            {example.surface !== item.state.lemma && (
              <p className={styles.cardBody}>
                {labels.baseForm}{" "}
                <span dir={target.dir} lang={target.code}>
                  {item.state.lemma}
                </span>
              </p>
            )}
          </div>
        )}

        {example.audio && example.timing && (
          <>
            <audio ref={audioRef} src={example.audio} preload="none" />
            <div className={styles.buttonRow}>
              <button className={styles.buttonQuiet} type="button" onClick={playWord}>
                {labels.listen}
              </button>
            </div>
          </>
        )}

        {!revealed ? (
          <div className={styles.gradeRow}>
            <button
              className={styles.buttonPrimary}
              type="button"
              onClick={() => setRevealed(true)}
            >
              {labels.reveal}
            </button>
          </div>
        ) : (
          <div className={styles.gradeRow}>
            <button
              className={styles.buttonPrimary}
              type="button"
              onClick={() => grade(true)}
              disabled={saving}
            >
              {labels.knewIt}
            </button>
            <button
              className={styles.buttonQuiet}
              type="button"
              onClick={() => grade(false)}
              disabled={saving}
            >
              {labels.didNotKnow}
            </button>
          </div>
        )}
      </div>

      {failed && (
        <p className={styles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}

      {graded.length > 0 && !saving && (
        <div className={styles.buttonRow}>
          <button
            className={styles.buttonQuiet}
            type="button"
            onClick={() => save(graded, true)}
          >
            {labels.stopAndSave}
          </button>
        </div>
      )}
    </section>
  );
}
