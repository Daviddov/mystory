"use client";

/**
 * "מילה ומשמעות" — the word-level matching board.
 *
 * Pairs are PROPS and come from ./words, which only ever builds a pair from a
 * glossary candidate at or above GLOSS_MIN_CONFIDENCE. A word the glossary
 * cannot place confidently never reaches this component; it is counted and the
 * count is shown, because a board that quietly shrinks from six pairs to two
 * reads as broken.
 *
 * The glossary (`src/lib/gloss`) does not exist yet, so in practice this
 * component is mounted with nothing today. It is written against
 * `glossOf(word, from, to)` and needs no other change when that lands.
 *
 * The two columns are matched by tapping one side and then the other. A wrong
 * pair is refused and says so; it does not lock either card, because being
 * wrong about a pairing is not the same as being finished with the word.
 */
import SayAloud from "@learn/components/learn/SayAloud";
import Translit from "@learn/components/learn/Translit";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import { gameLabelsFor } from "./labels";
import { shuffled } from "./shuffle";
import type { MatchPair, WordMatchResult } from "./types";

export interface WordMatchProps {
  pairs: readonly MatchPair[];
  /**
   * Called once, when every pair is placed. The board reports what it saw;
   * it does not schedule anything itself. See the cloze game for the same
   * split and src/lib/knowledge for the ladder.
   */
  onFinished?: (results: WordMatchResult[]) => Promise<void> | void;
  /**
   * Start another board. Defaults to re-rendering the server component,
   * which picks up the next words due — the round is built there, so a
   * refresh IS a new board.
   */
  onAgain?: () => void;
  /** The language the learner reads the app in. */
  uiLanguage: LanguageCode;
  /** Words the glossary could not place confidently. Shown, not hidden. */
  skipped?: number;
}

export default function WordMatch({ pairs, uiLanguage, skipped = 0, onFinished, onAgain }: WordMatchProps) {
  const labels = gameLabelsFor(uiLanguage);
  const router = useRouter();
  const again = onAgain ?? (() => router.refresh());
  const seed = useMemo(() => pairs.map((pair) => pair.id).join("|"), [pairs]);
  // Seeded, so the server render and the hydrated render agree.
  const glosses = useMemo(() => shuffled(pairs, `${seed}:glosses`), [pairs, seed]);

  const [selected, setSelected] = useState<string | null>(null);
  const [matched, setMatched] = useState<ReadonlySet<string>>(new Set());
  const [wrong, setWrong] = useState(false);
  /** Words that were tried and missed before they were placed. */
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<WordMatchResult[]>([]);
  // A ref, not state: nothing renders it. It exists only so the completion is
  // reported once, and state would mean an extra render of the whole board to
  // record a fact the board never shows.
  const savedRef = useRef(false);

  const first = pairs[0];
  const done = matched.size === pairs.length && pairs.length > 0;

  function pickWord(id: string) {
    setWrong(false);
    setSelected(matched.has(id) ? null : id);
  }

  function pickGloss(id: string) {
    if (selected === null) return;
    if (matched.has(id)) return;
    if (selected === id) {
      const pair = pairs.find((candidate) => candidate.id === id);
      // The last remaining pair can only go one way, so placing it proves
      // nothing and is not reported. Everything before it is real evidence:
      // found at once, or found after a miss.
      const forced = matched.size === pairs.length - 1;
      if (pair && !forced) {
        setResults((all) => [...all, { lemma: pair.lemma, correct: !missed.has(id) }]);
      }
      setMatched(new Set([...matched, id]));
      setSelected(null);
      setWrong(false);
      return;
    }
    setMissed(new Set([...missed, selected]));
    setWrong(true);
  }

  // Reported once the board is complete. `onFinished` owns the schedule.
  useEffect(() => {
    if (!done || savedRef.current || !onFinished) return;
    savedRef.current = true;
    void onFinished(results);
    // `results` is final by the time `done` flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, onFinished]);

  if (pairs.length === 0) return null;

  return (
    <section aria-label={labels.wordsLabel}>
      <p className={learn.counter} role="status">
        {labels.wordsMatchedOf(matched.size, pairs.length)}
      </p>

      <p className={learn.sectionLede}>
        <SayAloud text={labels.howTo.words} language={uiLanguage} />
      </p>

      <div className={styles.matchBoard}>
        <div>
          <h2 className={styles.matchHead}>{labels.wordsWordColumn}</h2>
          <ul className={styles.matchColumn}>
            {pairs.map((pair) => (
              <li key={pair.id}>
                <button
                  type="button"
                  lang={pair.lang}
                  dir={rulesFor(pair.lang).dir}
                  className={`${styles.matchItem} ${
                    matched.has(pair.id)
                      ? styles.matchDone
                      : selected === pair.id
                        ? styles.matchSelected
                        : ""
                  }`}
                  aria-pressed={selected === pair.id}
                  disabled={matched.has(pair.id)}
                  onClick={() => pickWord(pair.id)}
                >
                  {pair.word}
                  <Translit text={pair.word} language={pair.lang} block />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className={styles.matchHead}>{labels.wordsMeaningColumn}</h2>
          <ul className={styles.matchColumn}>
            {glosses.map((pair) => (
              <li key={pair.id}>
                <button
                  type="button"
                  lang={pair.help}
                  dir={rulesFor(pair.help).dir}
                  className={`${styles.matchItem} ${matched.has(pair.id) ? styles.matchDone : ""}`}
                  disabled={matched.has(pair.id) || selected === null}
                  onClick={() => pickGloss(pair.id)}
                >
                  {pair.gloss}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className={`${styles.feedback} ${wrong ? styles.feedbackWrong : ""}`} role="status">
        {done
          ? labels.wordsAllMatched
          : wrong
            ? labels.wordsWrongPair
            : selected === null
              ? labels.wordsPickWord
              : labels.wordsPickMeaning}
      </p>

      {skipped > 0 && first && (
        <p className={styles.missing}>{labels.wordsSkipped(skipped)}</p>
      )}

      {/* A finished board used to end here, with no way on: the round was
          over and the screen simply stopped. One primary action, and the
          section nav above is the way out. */}
      {done && (
        <div className={learn.footerNav}>
          <button type="button" className={learn.buttonPrimary} onClick={again}>
            {labels.wordsAgain}
          </button>
        </div>
      )}
    </section>
  );
}
