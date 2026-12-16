"use client";

/**
 * The language chooser: two questions, and the first thing a new learner sees.
 *
 * WHY IT IS TWO QUESTIONS AND NOT ONE. `Learner` carries `uiLanguage` and
 * `learning` separately and they are not derivable from each other — the same
 * Hebrew speaker may be learning Arabic this month and English next, and a
 * learner who cannot read the interface cannot get as far as choosing anything.
 * So: which language we speak to you in, then which language you are learning.
 *
 * ONLY PAIRINGS THAT HAVE CONTENT ARE OFFERED. `pairs` comes from
 * `teachablePairs()` — the directions for which `src/lib/meaning` actually has
 * words with a meaning we would defend. The corpus has no Arabic-English page
 * pairs to align, so `ar -> en` and `en -> ar` have no glossary and are not
 * offerable; an option that led to an empty lesson would be worse than its
 * absence, so it is absent and the screen says how many words each pairing has
 * instead of implying they are all equal.
 *
 * NO LANGUAGE IS HARD-CODED. Each option's own name comes from
 * `rulesFor(code).name` — "עברית", "العربية", "English" — written in its own
 * script, which is the one label a learner who cannot yet read the interface
 * can still recognise. Direction comes from `rulesFor(ui).dir`.
 *
 * Radio groups rather than buttons, because this is a choice among alternatives
 * and not an action: a screen reader announces "2 of 3", and the browser's own
 * arrow-key handling works. The labels are 2.75rem targets from
 * learn.module.css and keep their focus ring.
 */
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import styles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import { readingLabelsFor, setReadsYet } from "@learn/lib/reading-mode";

/** One offerable pairing, as the server measured it. */
export interface PairOption {
  learning: LanguageCode;
  help: LanguageCode;
  teachable: number;
}

export interface LanguagePickerProps {
  pairs: readonly PairOption[];
  /** The learner's current choice, when they have one. */
  currentUi?: LanguageCode;
  currentLearning?: LanguageCode;
  /**
   * What to select when the learner has no choice yet. The page passes the
   * same default it rendered its own heading in, so the heading and the radio
   * buttons cannot disagree about which language the screen is speaking.
   */
  fallbackUi: LanguageCode;
  /** False when this device chose "cannot read yet". */
  currentReads?: boolean;
  /** Server action. Redirects on success, so it does not return. */
  /** Saves, and returns where to go next. See actions.ts for why it does not redirect. */
  onSave: (choice: { uiLanguage: LanguageCode; learning: LanguageCode }) => Promise<string>;
}

export default function LanguagePicker({
  pairs,
  currentUi,
  currentLearning,
  fallbackUi,
  currentReads = true,
  onSave,
}: LanguagePickerProps) {
  const [reads, setReads] = useState(currentReads);
  const uiOptions = useMemo(() => {
    const seen = new Set<LanguageCode>();
    const out: LanguageCode[] = [];
    for (const pair of pairs) {
      if (seen.has(pair.help)) continue;
      seen.add(pair.help);
      out.push(pair.help);
    }
    return out;
  }, [pairs]);

  const preferred = currentUi ?? fallbackUi;
  const [ui, setUi] = useState<LanguageCode | undefined>(
    uiOptions.includes(preferred) ? preferred : uiOptions[0],
  );

  const learningOptions = useMemo(
    () => pairs.filter((pair) => pair.help === ui),
    [pairs, ui],
  );

  const [learning, setLearning] = useState<LanguageCode | undefined>(currentLearning);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const [saving, startSaving] = useTransition();

  // A pairing that is no longer on offer for the chosen interface language
  // must not stay selected: the learner would press "start" and get nothing.
  const chosen = learningOptions.some((pair) => pair.learning === learning)
    ? learning
    : learningOptions[0]?.learning;

  // Labels follow the chosen interface language as soon as it is chosen, so the
  // screen is already speaking the learner's language before they commit.
  const labels = labelsFor(ui ?? fallbackUi);
  const rules = rulesFor(ui ?? fallbackUi);

  if (uiOptions.length === 0) {
    return (
      <p className={styles.warning} role="alert">
        {labels.chooseNone}
      </p>
    );
  }

  function save(): void {
    if (!ui || !chosen) return;
    setReadsYet(reads);
    setFailed(false);
    startSaving(async () => {
      try {
        const next = await onSave({ uiLanguage: ui, learning: chosen });
        router.push(next);
      } catch {
        // The action no longer redirects, so nothing reaches here but a real
        // failure. It used to: `redirect()` throws, this caught it, and the
        // learner was told the save had failed when it had succeeded.
        setFailed(true);
      }
    });
  }

  return (
    <div dir={rules.dir} lang={rules.code}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>{labels.chooseUi}</legend>
        <p className={styles.note}>{labels.chooseUiNote}</p>
        <ul className={styles.choiceGrid}>
          {uiOptions.map((code) => {
            const option = rulesFor(code);
            return (
              <li key={code}>
                <label className={ui === code ? styles.choiceSelected : styles.choice}>
                  <input
                    className={styles.checkbox}
                    type="radio"
                    name="ui-language"
                    value={code}
                    checked={ui === code}
                    onChange={() => setUi(code)}
                    disabled={saving}
                  />
                  <span dir={option.dir} lang={option.code}>
                    {option.name}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>{labels.chooseLearning}</legend>
        <p className={styles.note}>{labels.chooseLearningNote}</p>
        <ul className={styles.choiceGrid}>
          {learningOptions.map((pair) => {
            const option = rulesFor(pair.learning);
            return (
              <li key={pair.learning}>
                <label className={chosen === pair.learning ? styles.choiceSelected : styles.choice}>
                  <input
                    className={styles.checkbox}
                    type="radio"
                    name="learning-language"
                    value={pair.learning}
                    checked={chosen === pair.learning}
                    onChange={() => setLearning(pair.learning)}
                    disabled={saving}
                  />
                  <span>
                    <span dir={option.dir} lang={option.code}>
                      {option.name}
                    </span>
                    <span className={styles.cardMeta}>{labels.chooseAvailable(pair.teachable)}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>{readingLabelsFor(ui ?? fallbackUi).question}</legend>
        <p className={styles.note}>{readingLabelsFor(ui ?? fallbackUi).note}</p>
        <ul className={styles.choiceGrid}>
          {[true, false].map((value) => (
            <li key={String(value)}>
              <label className={reads === value ? styles.choiceSelected : styles.choice}>
                <input
                  className={styles.checkbox}
                  type="radio"
                  name="reads-yet"
                  checked={reads === value}
                  onChange={() => {
                    setReads(value);
                    setReadsYet(value);
                  }}
                  disabled={saving}
                />
                <span>
                  {value ? "📖 " : "🖼️🔊 "}
                  {value ? readingLabelsFor(ui ?? fallbackUi).reads : readingLabelsFor(ui ?? fallbackUi).notYet}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className={`${styles.buttonRow} ${styles.stickyActions}`}>
        <button
          className={styles.buttonPrimary}
          type="button"
          onClick={save}
          disabled={saving || !ui || !chosen}
        >
          {labels.chooseSave}
        </button>
      </div>

      {failed && (
        <p className={styles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}
    </div>
  );
}
