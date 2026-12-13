"use client";

/**
 * The stepped placement form. One frequency band per step, then the two
 * reading preferences that `Learner` needs, then a summary the learner
 * confirms before anything is written.
 *
 * Self-report is stated on every step: the heading asks which words the
 * learner KNOWS, never which ones are "correct". No score, no streak, no
 * points — the only number shown is how many words the estimate covers,
 * because that is the number the product acts on.
 *
 * SERIALIZABLE PROPS ONLY, for the reason `src/components/lesson/AudioButton.tsx`
 * sets out at length: this is a client component, so it takes the language CODE
 * and looks the table up itself. `PlacementLabels` holds functions, and a
 * function cannot cross the server boundary.
 *
 * The forty words are Hebrew — `src/lib/vocab` indexes the Hebrew corpus and
 * nothing else — while the chrome around them is in whatever language the
 * learner chose. Each word is tagged `lang="he"` for that reason: the document
 * now says `lang="en"` for an English-reading learner, and an untagged Hebrew
 * word inside it is read aloud with English phonics.
 */
import { useMemo, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import type { Learner, Lemma, NikudLevel } from "@learn/lib/types";
import styles from "@learn/components/learn/learn.module.css";
import { placementLabelsFor } from "@learn/components/learn/labels";
import type { PlacementLabels } from "@learn/components/learn/labels";
import type { PlacementBandId } from "@learn/components/learn/types";
import { estimateBoundary } from "./estimate";
import type { BandResult } from "./estimate";
import { savePlacement } from "./actions";

export interface PlacementBand {
  id: PlacementBandId;
  from: number;
  to: number;
  items: Lemma[];
}

/** The language of the placement items. See the note above. */
const CORPUS_LANGUAGE: LanguageCode = "he";

/** The three levels `NikudLevel` has, in the order the learner meets them. */
const NIKUD_CHOICES: readonly NikudLevel[] = ["full", "partial", "none"];

const HELP_CHOICES: ReadonlyArray<Learner["helpLanguage"]> = ["en", "ar"];

export default function PlacementTest({
  bands,
  maxItems,
  uiLanguage,
}: {
  bands: PlacementBand[];
  maxItems: number;
  /** The language the form is written in. A code, never a label table. */
  uiLanguage: LanguageCode;
}) {
  const labels: PlacementLabels = placementLabelsFor(uiLanguage);
  const ui = rulesFor(uiLanguage);

  const [step, setStep] = useState(0);
  const [claimed, setClaimed] = useState<ReadonlySet<Lemma>>(new Set());
  const [nikudLevel, setNikudLevel] = useState<NikudLevel>("full");
  const [helpLanguage, setHelpLanguage] = useState<Learner["helpLanguage"]>("en");
  const [failed, setFailed] = useState(false);
  const [pending, startSaving] = useTransition();

  const prefsStep = bands.length;
  const summaryStep = bands.length + 1;
  const stepCount = bands.length + 2;

  const results = useMemo<BandResult[]>(
    () =>
      bands.map((band) => ({
        from: band.from,
        to: band.to,
        asked: band.items.length,
        claimed: band.items.filter((lemma) => claimed.has(lemma)).length,
      })),
    [bands, claimed],
  );

  const boundary = estimateBoundary(results);

  function toggle(lemma: Lemma) {
    setClaimed((prev) => {
      const next = new Set(prev);
      if (next.has(lemma)) next.delete(lemma);
      else next.add(lemma);
      return next;
    });
  }

  function submit() {
    setFailed(false);
    startSaving(async () => {
      try {
        await savePlacement({
          bands: results,
          claimed: [...claimed],
          nikudLevel,
          helpLanguage,
        });
      } catch {
        // A successful save ends in redirect(), which throws on purpose and is
        // not caught here; anything that reaches this point is a real failure.
        setFailed(true);
      }
    });
  }

  const band = step < bands.length ? bands[step] : null;

  return (
    <form
      dir={ui.dir}
      lang={ui.code}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (step < summaryStep) setStep(step + 1);
        else submit();
      }}
    >
      <ol className={styles.stepDots} aria-hidden="true">
        {Array.from({ length: stepCount }, (_, i) => (
          <li key={i} className={i <= step ? styles.dotActive : styles.dot} />
        ))}
      </ol>
      <p className={styles.progress} role="status">
        {labels.step(step + 1, stepCount)}
        {band ? labels.stepCap(maxItems) : ""}
      </p>

      {band && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>
            {labels.wordsLegend}{" "}
            <span className={styles.sectionCount}>({labels.band[band.id]})</span>
          </legend>
          <ul className={styles.choiceGrid}>
            {band.items.map((lemma, index) => {
              const id = `placement-${step}-${index}`;
              const on = claimed.has(lemma);
              return (
                <li key={id}>
                  <label className={on ? styles.choiceSelected : styles.choice} htmlFor={id}>
                    <input
                      className={styles.checkbox}
                      id={id}
                      type="checkbox"
                      checked={on}
                      onChange={() => toggle(lemma)}
                    />
                    <span lang={CORPUS_LANGUAGE}>{lemma}</span>
                    <span className={styles.srOnly}>
                      {on ? labels.marked : labels.notMarked}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      {step === prefsStep && (
        <>
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>{labels.nikudLegend}</legend>
            <ul className={styles.choiceGrid}>
              {NIKUD_CHOICES.map((value) => {
                const id = `nikud-${value}`;
                const on = nikudLevel === value;
                return (
                  <li key={value}>
                    <label className={on ? styles.choiceSelected : styles.choice} htmlFor={id}>
                      <input
                        className={styles.checkbox}
                        id={id}
                        type="radio"
                        name="nikud"
                        value={value}
                        checked={on}
                        onChange={() => setNikudLevel(value)}
                      />
                      <span>
                        {labels.nikud[value]}
                        <span className={styles.srOnly}> — {labels.nikudHint[value]}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className={styles.sectionLede}>{labels.nikudNote}</p>
          </fieldset>

          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>{labels.helpLegend}</legend>
            <ul className={styles.choiceGrid}>
              {HELP_CHOICES.map((value) => {
                const id = `help-${value}`;
                const on = helpLanguage === value;
                return (
                  <li key={value}>
                    <label className={on ? styles.choiceSelected : styles.choice} htmlFor={id}>
                      <input
                        className={styles.checkbox}
                        id={id}
                        type="radio"
                        name="help"
                        value={value}
                        checked={on}
                        onChange={() => setHelpLanguage(value)}
                      />
                      <span>{labels.helpLanguage[value]}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </>
      )}

      {step === summaryStep && (
        <div className={styles.result}>
          <h2 className={styles.sectionHead}>{labels.summaryHead}</h2>
          <p>
            <span className={styles.resultNumber}>{labels.count(boundary)}</span>
            {labels.summaryBoundary}
          </p>
          <p className={styles.cardBody}>
            {labels.summaryBody(
              claimed.size,
              results.reduce((sum, r) => sum + r.asked, 0),
            )}
          </p>
          {boundary === 0 && <p className={styles.warning}>{labels.summaryNone}</p>}
        </div>
      )}

      {failed && (
        <p className={styles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}

      <div className={styles.buttonRow}>
        {step > 0 && (
          <button
            className={styles.buttonQuiet}
            type="button"
            onClick={() => setStep(step - 1)}
            disabled={pending}
          >
            {labels.back}
          </button>
        )}
        <button className={styles.buttonPrimary} type="submit" disabled={pending}>
          {step < summaryStep ? labels.next : pending ? labels.saving : labels.finish}
        </button>
      </div>
    </form>
  );
}
