/**
 * /learn/alphabet/[stage] — one shape family group: its letters, their forms,
 * and a short recognition check.
 *
 * THE SHAPE OF THE SCREEN, and why in this order:
 *
 *   the family line   what the shared skeleton is and what tells its members
 *                     apart. One line per family, and it comes first because
 *                     it is the reason these four or five letters are on one
 *                     screen rather than on four.
 *   the letters       one card each: the letter, the Hebrew letter it is
 *                     written with, its name, its dots, whether it joins, and
 *                     the same letter again in each position it has.
 *   the check         a few questions about exactly these letters — which
 *                     letter is this, and which of these has the dots.
 *
 * NO AUDIO ANYWHERE ON IT, and the screen says so in one line rather than
 * leaving a gap where every other screen in this app has a play button. There
 * is no recording of a single Arabic letter in this project:
 * `src/lib/pronounce` is a dictionary of WORDS lifted out of narrated pages,
 * and 22 pages in the whole corpus carry any Arabic narration at all.
 *
 * WHAT IS REUSED, and what had to be written. The stylesheets, the quiz card,
 * the option buttons, the verdict line, the note line, the card, the counter,
 * the buttons and the crumbs are all the lesson module's, and so are the
 * chrome's words — `stageOf`, `progressOf`, `next`, `finish`, `right`,
 * `wrong`, `revealed`, `testSummary`. What is new is only what a letter needs
 * and a word does not: the four positional forms, the dot patterns, and a
 * question whose answer is a Hebrew letter rather than a meaning. `LessonHead`
 * is deliberately NOT used — it takes a whole `Lesson`, and manufacturing one
 * (with a slug, a nikud level and an empty list of stages) in order to borrow
 * a heading would be a lie in a type the rest of the app trusts.
 *
 * Per-request because the chrome's language comes from the learner's cookie;
 * no `force-dynamic`, and no `generateStaticParams` either. The six ids are
 * fixed and could be enumerated, but every screen in this app reads the
 * learner's cookie — the root layout does it for `dir` and `lang` — so the
 * route renders per-request whatever the params say, and no other route here
 * enumerates its own. `stageById` is what makes a seventh id a 404.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import {
  ALPHABET_STAGES,
  FAMILY_BY_ID,
  NOTE_LANGUAGE,
  SCRIPT_LANGUAGE,
  STAGE_COUNT,
  lettersOf,
  stageById,
} from "@learn/lib/alphabet";
import type { AlphabetStage } from "@learn/lib/alphabet";
import { checkFor } from "@learn/lib/alphabet/questions";
import { uiLanguage } from "@learn/lib/ui-language";
import learnStyles from "@learn/components/learn/learn.module.css";
import lessonStyles from "@learn/components/lesson/lesson.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import LetterCard from "../LetterCard";
import StageCheck from "../StageCheck";
import { AlphabetStageNav } from "../AlphabetProgressView";
import { alphabetLabelsFor } from "../labels";
import { ALPHABET_ROOT, alphabetStageHref } from "../routes";
import styles from "../alphabet.module.css";

export async function generateMetadata({ params }: { params: Promise<{ stage: string }> }) {
  const [{ stage: stageId }, code] = await Promise.all([params, uiLanguage()]);
  const stage = stageById(stageId);
  const labels = labelsFor(code);
  const own = alphabetLabelsFor(code);
  return {
    title: stage
      ? `${own.title} — ${labels.stageOf(stage.number, STAGE_COUNT)}`
      : own.title,
  };
}

export default async function AlphabetStagePage({
  params,
}: {
  params: Promise<{ stage: string }>;
}) {
  const { stage: stageId } = await params;
  const stage = stageById(stageId);
  if (!stage) return notFound();

  const code = await uiLanguage();
  const ui = rulesFor(code);
  const script = rulesFor(SCRIPT_LANGUAGE);
  const note = rulesFor(NOTE_LANGUAGE);
  const labels = labelsFor(code);
  const own = alphabetLabelsFor(code);

  const letters = lettersOf(stage.letters);
  const questions = checkFor(stage);
  const families = stage.families
    .map((id) => FAMILY_BY_ID.get(id))
    .filter((family) => family !== undefined);

  return (
    <div>
      <header className={lessonStyles.lessonHead} dir={ui.dir} lang={ui.code}>
        <nav aria-label={own.title}>
          <ul className={lessonStyles.crumbs}>
            <li>
              <Link className={learnStyles.link} href={ALPHABET_ROOT}>
                {own.backToAlphabet}
              </Link>
            </li>
          </ul>
        </nav>
        <AlphabetStageNav
          stages={ALPHABET_STAGES.map(({ id, number, letters }) => ({ id, number, letters }))}
          currentId={stage.id}
          uiLanguage={code}
        />
        <span className={lessonStyles.lessonNumber}>
          {labels.stageOf(stage.number, STAGE_COUNT)}
        </span>
        {/* The letters ARE the heading: naming the stage in words would say
            less than the letters themselves do, and would have to be said in
            three languages to say it. */}
        <h1 className={styles.letterStrip} dir={script.dir} lang={script.code}>
          {stage.letters.join(" ")}
        </h1>
        <p className={learnStyles.lede}>{own.stageLetters(stage.letters.length)}</p>
      </header>

      {/* One line per family that has more than one member. In Hebrew, as the
          letters' own notes are, and tagged as Hebrew whatever the chrome is. */}
      {families.some((family) => family.note) && (
        <section className={learnStyles.section} dir={note.dir} lang={note.code}>
          {families.map((family) =>
            family.note ? (
              <p key={family.id} className={learnStyles.note}>
                <span className={styles.letterStrip} dir={script.dir} lang={script.code}>
                  {family.letters.join(" ")}
                </span>{" "}
                {family.note}
              </p>
            ) : null,
          )}
        </section>
      )}

      <section className={learnStyles.section} aria-labelledby="stage-letters">
        <h2 className={learnStyles.sectionHead} id="stage-letters" dir={ui.dir} lang={ui.code}>
          {own.lettersHeading}
        </h2>
        <ul className={styles.letterList}>
          {letters.map((letter) => (
            <li key={letter.arabic}>
              <LetterCard letter={letter} uiLanguage={code} />
            </li>
          ))}
        </ul>
        {/* Where a learner would want to hear a letter. Said, not offered. */}
        <p className={learnStyles.note} dir={ui.dir} lang={ui.code}>
          {own.noAudio}
        </p>
      </section>

      <section className={learnStyles.section} aria-labelledby="stage-check">
        <h2 className={learnStyles.sectionHead} id="stage-check" dir={ui.dir} lang={ui.code}>
          {own.checkHeading}
        </h2>
        <p className={learnStyles.sectionLede} dir={ui.dir} lang={ui.code}>
          {own.checkLede}
        </p>
        <StageCheck
          stageId={stage.id}
          questions={questions}
          uiLanguage={code}
          afterSlot={<AfterStage stage={stage} uiLanguage={code} />}
        />
      </section>
    </div>
  );
}

/**
 * Where a finished stage goes: ONE primary action, with the way back up as a
 * quiet link beside it — the same rule the lesson's stage screen follows. On
 * the last stage there is no next stage, so the way back up becomes the
 * primary action and the screen never ends without one.
 */
function AfterStage({
  stage,
  uiLanguage,
}: {
  stage: AlphabetStage;
  uiLanguage: Parameters<typeof labelsFor>[0];
}) {
  const labels = labelsFor(uiLanguage);
  const own = alphabetLabelsFor(uiLanguage);
  const next = stage.number < STAGE_COUNT ? String(stage.number + 1) : undefined;
  const previous = stage.number > 1 ? String(stage.number - 1) : undefined;
  const back = previous && (
    <Link className={learnStyles.link} href={alphabetStageHref(previous)}>
      {own.previousStage}
    </Link>
  );

  return (
    <div className={lessonStyles.actions}>
      {next ? (
        <>
          <Link className={learnStyles.buttonPrimary} href={alphabetStageHref(next)}>
            {own.nextStage}
          </Link>
          <Link className={learnStyles.link} href={ALPHABET_ROOT}>
            {own.backToAlphabet}
          </Link>
          {back}
        </>
      ) : (
        <>
          <Link className={learnStyles.buttonPrimary} href={ALPHABET_ROOT}>
            {own.backToAlphabet}
          </Link>
          <Link className={learnStyles.link} href="/learn/lesson">
            {labels.lessons}
          </Link>
          {back}
        </>
      )}
    </div>
  );
}
