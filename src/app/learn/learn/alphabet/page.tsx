/**
 * /learn/alphabet — THE BIGGEST HOLE IN THE PRODUCT, filled.
 *
 * A learner is shown Arabic words from lesson 1 and, until this route existed,
 * was never taught the script they are written in. The transliteration module
 * is what made that bearable — `src/lib/translit` writes every Arabic word in
 * Hebrew letters so it can be read aloud — and docs/ARABIC-SPOKEN.md says
 * plainly that reading the Arabic itself is "a later level". This is that
 * level: 28 letters in six stages, grouped by the shape they share.
 *
 * THE ORDER IS NOT THE ALPHABET'S. It is `ALPHABET_STAGES`, which goes by
 * shape family, because ف and ق are one skeleton and a dot apart and the
 * alphabet puts nine letters between them. The reasoning is in
 * `src/lib/alphabet/stages.ts`.
 *
 * THE HEBREW LETTER BESIDE EVERY ARABIC ONE comes from
 * `src/lib/translit/convention.ts` and from nowhere else, so the letter a
 * learner is taught here is character-for-character the letter they have been
 * reading in the lessons — including the owner's decision that ق is א and the
 * mergers of ث ذ ض ظ into the letters the dialect actually says.
 *
 * NEEDS NO LEARNER AND NO LIBRARY. The alphabet is fixed content, so this
 * screen reads no word store, queries no book and cannot fail the way the
 * shelf can: a learner with no session, or one whose Supabase is unreachable,
 * still gets the whole of it. It reads `uiLanguage()` only, which is the one
 * read that cannot throw.
 *
 * Per-request because the chrome's language comes from the learner's cookie;
 * no `force-dynamic`.
 */
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import {
  ALPHABET_SIZE,
  ALPHABET_STAGES,
  NON_JOINING,
  NOTE_LANGUAGE,
  OFF_ALPHABET_ROWS,
  SCRIPT_LANGUAGE,
  STAGE_COUNT,
} from "@learn/lib/alphabet";
import type { AlphabetStage } from "@learn/lib/alphabet";
import { uiLanguage } from "@learn/lib/ui-language";
import learnStyles from "@learn/components/learn/learn.module.css";
import lessonStyles from "@learn/components/lesson/lesson.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import { alphabetLabelsFor } from "./labels";
import { alphabetStageHref } from "./routes";
import styles from "./alphabet.module.css";

export async function generateMetadata() {
  return { title: alphabetLabelsFor(await uiLanguage()).title };
}

export default async function AlphabetIndexPage() {
  const code = await uiLanguage();
  const ui = rulesFor(code);
  const script = rulesFor(SCRIPT_LANGUAGE);
  // The Hebrew column is Hebrew whatever the chrome is, so it is tagged from
  // the registry's Hebrew row and not from the interface's.
  const note = rulesFor(NOTE_LANGUAGE);
  const labels = labelsFor(code);
  const own = alphabetLabelsFor(code);
  const first = ALPHABET_STAGES[0];

  return (
    <div dir={ui.dir} lang={ui.code}>
      <header className={learnStyles.header}>
        <h1 className={learnStyles.h1}>{own.title}</h1>
        <p className={learnStyles.lede}>{own.lede}</p>
        <p className={lessonStyles.groupMeta}>
          {own.letterCount(ALPHABET_SIZE)} · {labels.stageCount(STAGE_COUNT)}
        </p>
      </header>

      {/* ONE primary action, as every other index in this app has. */}
      {first && (
        <section className={lessonStyles.resume} aria-labelledby="alphabet-start">
          <p className={lessonStyles.resumeLead} id="alphabet-start">
            {labels.startHere}
          </p>
          <p className={lessonStyles.resumeWhere} dir={script.dir} lang={script.code}>
            {first.letters.join(" ")}
          </p>
          <div className={lessonStyles.resumeAction}>
            <Link className={learnStyles.buttonPrimary} href={alphabetStageHref(first.id)}>
              {own.firstStage}
            </Link>
          </div>
        </section>
      )}

      {/* The four facts that make the first letter make sense. Four, because a
          page of orientation is a page a learner skips. */}
      <section className={learnStyles.section} aria-labelledby="alphabet-how">
        <h2 className={learnStyles.sectionHead} id="alphabet-how">
          {own.howTitle}
        </h2>
        <ul className={styles.howList}>
          <li>{own.howFamilies}</li>
          <li>{own.howForms}</li>
          <li>
            {own.howNonJoining}{" "}
            <span dir={script.dir} lang={script.code}>
              {[...NON_JOINING].join(" ")}
            </span>
          </li>
          <li>{own.howHarakat}</li>
        </ul>
      </section>

      <section className={learnStyles.section} aria-labelledby="alphabet-stages">
        <h2 className={learnStyles.sectionHead} id="alphabet-stages">
          {labels.parts}{" "}
          <span className={learnStyles.sectionCount}>({STAGE_COUNT})</span>
        </h2>
        <ul className={lessonStyles.lessonList}>
          {ALPHABET_STAGES.map((stage) => (
            <li key={stage.id}>
              <StageCard stage={stage} uiLanguage={code} />
            </li>
          ))}
        </ul>
      </section>

      {/* Not letters, and not taught as letters — but a learner meets them in
          the first week, so they are named instead of discovered. */}
      <section className={learnStyles.section} aria-labelledby="alphabet-extras">
        <h2 className={learnStyles.sectionHead} id="alphabet-extras">
          {own.extrasTitle}
        </h2>
        <p className={learnStyles.sectionLede}>{own.extrasBody}</p>
        <ul className={styles.extrasList}>
          {OFF_ALPHABET_ROWS.map((row) => (
            <li key={row.arabic} className={styles.extrasItem}>
              <span dir={script.dir} lang={script.code}>
                {row.arabic}
              </span>
              {row.hebrew !== null && (
                <span className={styles.extrasHebrew} dir={note.dir} lang={note.code}>
                  {row.hebrew}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Said once, where every other screen in this app has a play button. */}
      <p className={learnStyles.note}>{own.noAudio}</p>
    </div>
  );
}

/**
 * One stage, as a card. The lesson index's own card, because a stage of the
 * alphabet is the same kind of thing as a lesson's stage: its position, what
 * it contains, and how much of it there is. What a lesson card shows and this
 * one cannot is a progress meter — nothing stores which letters a learner
 * knows, and a zero would claim they know none. See `StageCheck`.
 */
function StageCard({
  stage,
  uiLanguage,
}: {
  stage: AlphabetStage;
  uiLanguage: Parameters<typeof labelsFor>[0];
}) {
  const script = rulesFor(SCRIPT_LANGUAGE);
  const labels = labelsFor(uiLanguage);
  const own = alphabetLabelsFor(uiLanguage);

  return (
    <Link className={lessonStyles.lessonCard} href={alphabetStageHref(stage.id)}>
      <span className={lessonStyles.lessonNumber}>
        {labels.stageOf(stage.number, STAGE_COUNT)}
      </span>
      <span className={styles.letterStrip} dir={script.dir} lang={script.code}>
        {stage.letters.join(" ")}
      </span>
      <span className={learnStyles.cardBody}>{own.stageLetters(stage.letters.length)}</span>
    </Link>
  );
}
