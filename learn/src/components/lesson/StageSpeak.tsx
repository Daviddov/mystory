"use client";

/**
 * דיבור והגייה — speaking and pronunciation.
 *
 * WHAT IT DOES: plays the word, shows it with its marks and its read-aloud aid
 * where there is one, and lets the learner RECORD THEMSELVES saying it, hear
 * their own take beside the model, record again as many times as they like, and
 * tick the word off. Marks and the transliteration both matter more here than
 * anywhere else — this is the one mode where the learner has to produce the
 * sounds — so this mode always shows them, whatever the learner's level.
 *
 * WHAT IT DOES NOT DO: score the learner. Nothing listens to the recording.
 * There is no percentage, no star, no "good"/"try again", no waveform and no
 * call to any speech service, and the screen says so in one line rather than
 * letting a tick be read as a verdict.
 *
 * WHY NOT, since the recording now exists and a recogniser could be pointed at
 * it. Published evaluation of the pronunciation-assessment services concentrates
 * their errors on exactly the sounds a Hebrew speaker finds hardest in Arabic —
 * the emphatics, the pharyngeals, and uvular ق — and this product teaches urban
 * Levantine, where ق is a glottal stop (docs/ARABIC-SPOKEN.md). A standard
 * recogniser would therefore mark CORRECT Levantine speech wrong, on the very
 * words the learner most needs to be encouraged on. A score that is wrong in a
 * patterned way is worse than no score: the learner would trust it, and it
 * would teach them to avoid the dialect they are being taught.
 *
 * So the comparison is the learner's. Model clip, own clip, the same size side
 * by side, and a retake. They are the judge, and `./RecordCompare.tsx` draws
 * that pair.
 *
 * NOTHING IS UPLOADED AND NOTHING IS STORED. The take is a Blob in the tab and
 * a Blob URL pointing at it; it is revoked on a retake, on moving to the next
 * word and on leaving the screen, and it dies with the tab. No request carries
 * it anywhere. `./useRecorder.ts` is the whole of that, and the learner is told
 * it in one line the first time they reach for the microphone.
 *
 * A BROWSER WITH NO MICROPHONE IS NOT A BROKEN SCREEN. Without `MediaRecorder`,
 * or with the microphone refused, the stage says so plainly in the learner's own
 * language and everything else still works: the word, its marks, the model clip
 * and the tick. There is never a button that does nothing.
 *
 * So a finished stage reports its words as `met`, not as recalled. Saying a
 * word after hearing it is an exposure; we have no evidence it was a recall and
 * do not claim one.
 */
import { useState, useTransition } from "react";
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "./labels";
import styles from "./lesson.module.css";
import RecordCompare from "./RecordCompare";
import { TeachCard } from "./StageWalk";
import type { FinishStage, LessonStage } from "./types";

export interface StageSpeakProps {
  stage: LessonStage;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  onFinish?: FinishStage;
  afterSlot?: ReactNode;
}

export default function StageSpeak({
  stage,
  targetLanguage,
  uiLanguage,
  onFinish,
  afterSlot,
}: StageSpeakProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);

  const [said, setSaid] = useState<readonly string[]>([]);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  if (stage.words.length === 0) {
    return <p className={learnStyles.empty}>{labels.noWords}</p>;
  }

  const index = Math.min(said.length, stage.words.length - 1);
  const word = stage.words[index];
  const complete = said.length >= stage.words.length;

  function finish(all: readonly string[]): void {
    setFailed(false);
    if (!onFinish) {
      setDone(true);
      return;
    }
    startSaving(async () => {
      try {
        await onFinish({
          stageId: stage.id,
          mode: "speak",
          met: stage.words.filter((entry) => all.includes(entry.id)).map((entry) => entry.lemma),
          recalled: [],
          missed: [],
        });
        setDone(true);
      } catch {
        setFailed(true);
      }
    });
  }

  function markSaid(): void {
    const all = [...said, word.id];
    setSaid(all);
    if (all.length >= stage.words.length) finish(all);
  }

  if (done) {
    return (
      <section dir={ui.dir} lang={ui.code} className={learnStyles.result}>
        <h2 className={learnStyles.sectionHead}>{labels.stageComplete}</h2>
        <p className={learnStyles.cardBody}>{labels.speakNoScore}</p>
        {afterSlot}
      </section>
    );
  }

  return (
    <section dir={ui.dir} lang={ui.code}>
      <p className={learnStyles.counter} role="status">
        {labels.progressOf(said.length, stage.words.length)}
      </p>
      <p className={learnStyles.lede}>{labels.speakLead}</p>

      {/* The card's own listen button is off: the model clip belongs beside the
          learner's own recording of the same word, not above it. */}
      <TeachCard
        word={word}
        targetLanguage={targetLanguage}
        uiLanguage={uiLanguage}
        showAudio={false}
      />

      <RecordCompare word={word} targetLanguage={targetLanguage} uiLanguage={uiLanguage} />

      <div className={styles.speakRow}>
        <button
          className={learnStyles.buttonPrimary}
          type="button"
          onClick={markSaid}
          disabled={saving || complete}
        >
          {labels.speakSaid}
        </button>
        {said.length > 0 && !complete && (
          <button
            className={learnStyles.buttonQuiet}
            type="button"
            onClick={() => finish(said)}
            disabled={saving}
          >
            {labels.finish}
          </button>
        )}
      </div>

      {/* Said plainly, so a tick is never mistaken for a verdict. */}
      <p className={learnStyles.note}>{labels.speakNoScore}</p>

      {failed && (
        <p className={learnStyles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}
    </section>
  );
}
