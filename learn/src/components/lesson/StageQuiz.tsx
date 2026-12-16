"use client";

/**
 * תרגול and מבחן — the two asking modes, one component with two settings.
 *
 * WHERE THE QUESTIONS COME FROM. Nothing is invented: every option on screen is
 * a word of THIS stage. The distractors are the stage's own siblings, which
 * means they are words from the same meaning group — three other pronouns, not
 * three random words — and that is the point. A choice between a pronoun and
 * two verbs is answered by elimination and teaches nothing; a choice between
 * four pronouns is answered by knowing the word.
 *
 * A stage with fewer than `MIN_OPTIONS` words cannot offer a choice, and the
 * screen says so instead of padding the options from another group.
 *
 * TWO SETTINGS:
 *   practice — meaning shown, pick the word; the answer comes straight away.
 *   test     — word shown, pick the meaning; no feedback until the end.
 * They are different directions on purpose: producing the word and recognising
 * it are not the same skill, and the test is the one that matches reading.
 *
 * MARKS follow the learner here, unlike the teaching modes: `nikudLevel` is
 * passed through `showMarks`, because recognising the plain spelling is what
 * running text will ask for and marks shown to a reader past needing them
 * measurably slow reading down (architecture rule 3).
 *
 * The order of the options is a deterministic shuffle keyed by the word's id —
 * not `Math.random()`, which would differ between the server render and
 * hydration and reorder the buttons under the learner's finger.
 *
 * WHAT A CORRECT ANSWER IS WORTH, and why practice and the test differ.
 * `src/lib/knowledge/review.ts` is explicit: "Do not re-ask a word in the same
 * session after a correct answer. The first rung above a correct recall is one
 * DAY, deliberately." But five modes in one lesson are five encounters with the
 * same eight words in one sitting — massed practice, which is exactly what the
 * ladder is built not to reward. Grading all of them would take a word from
 * never-met to a 16-day interval in ten minutes, on evidence that is only
 * short-term memory.
 *
 * So: PRACTICE reports a correct answer as `met` — an exposure, strength
 * `KNOWN_THRESHOLD` and no rung — and the TEST, the unaided one at the end,
 * reports it as `recalled` and climbs one rung. A WRONG answer is reported as
 * `missed` by both, because a miss is informative whenever it happens and
 * dropping the word back below the threshold is what keeps coverage honest.
 *
 * Even that lets one sitting reach strength 3. The real fix — not counting a
 * recall until at least one interval has passed — belongs in
 * `src/lib/knowledge`, not in a screen; see the module report.
 *
 * Either way this component computes no strength and no due date of its own.
 */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { rulesFor, scriptOf } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import AudioButton from "./AudioButton";
import SayAloud from "@learn/components/learn/SayAloud";
import Translit from "@learn/components/learn/Translit";
import { labelsFor } from "./labels";
import { wordDisplay } from "./marks";
import { meaningLabel } from "./MeaningSide";
import RunProgress from "./RunProgress";
import styles from "./lesson.module.css";
import type { FinishStage, LessonModeId, LessonStage, LessonWord } from "./types";

/** The correct answer plus at least two distractors. Below this, no choice. */
export const MIN_OPTIONS = 3;
/** And above four the row stops being readable on a phone. */
export const MAX_OPTIONS = 4;

export interface StageQuizProps {
  stage: LessonStage;
  /** "practice" or "test". Anything else is a caller bug and is treated as practice. */
  mode: LessonModeId;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  /** False when the learner's level has faded the marks. */
  showMarks: boolean;
  onFinish?: FinishStage;
  afterSlot?: ReactNode;
}

interface Question {
  word: LessonWord;
  options: LessonWord[];
}

/** A small stable hash, so option order is the same on the server and the client. */
function seedOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic order: sort by a hash of the option id mixed with the seed. */
function shuffle(words: LessonWord[], seed: number): LessonWord[] {
  return [...words].sort((a, b) => seedOf(`${seed}:${a.id}`) - seedOf(`${seed}:${b.id}`));
}

function buildQuestions(stage: LessonStage): Question[] {
  const words = stage.words;
  if (words.length < MIN_OPTIONS) return [];
  return words.map((word, position) => {
    const others = shuffle(
      words.filter((candidate) => candidate.id !== word.id),
      seedOf(`${stage.id}:${position}`),
    ).slice(0, MAX_OPTIONS - 1);
    return { word, options: shuffle([word, ...others], seedOf(`${word.id}:${stage.id}`)) };
  });
}

export default function StageQuiz({
  stage,
  mode,
  targetLanguage,
  uiLanguage,
  showMarks,
  onFinish,
  afterSlot,
}: StageQuizProps) {
  const target = rulesFor(targetLanguage);
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  const isTest = mode === "test";

  const questions = useMemo(() => buildQuestions(stage), [stage]);

  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Array<{ lemma: string; correct: boolean }>>([]);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, startSaving] = useTransition();

  /**
   * A correct answer in practice moves on by itself.
   *
   * There is nothing to read on a hit: the verdict says "right" and the
   * learner already knows, so a button to continue is a tap that buys
   * nothing. A MISS is the opposite — the screen reveals the answer and the
   * word's note, which is the one moment in the exercise that teaches — so it
   * waits to be dismissed and is never timed.
   *
   * The pause is long enough for a screen reader to finish announcing the
   * verdict (the paragraph is `role="status"`), which is why it is not
   * shorter. The effect is torn down on unmount and when the question
   * changes, so a fast learner who answers again is never advanced twice.
   *
   * IT SITS ABOVE THE EARLY RETURN BELOW, and that is not a stylistic
   * preference. It used to sit under it, together with a ref, so on a stage
   * with too few words for a quiz these two hooks were skipped and on every
   * other stage they ran — the same component calling a different number of
   * hooks depending on its data, which is the one thing React cannot take.
   * The ref went with it: it was written during render to keep the timer's
   * view of `answers` fresh, and it is not needed, because the effect that
   * starts the timer re-runs on the render that recorded the answer and can
   * simply close over it.
   */
  const hit = chosen !== null && chosen === questions[index]?.word.id;

  // On a phone the verdict and the "next" button of a MISS land under the
  // options, below the fold, and the screen looked stuck. Bring them into
  // view; `nearest` does nothing when they are already visible.
  const verdictRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chosen === null || hit) return;
    verdictRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [chosen, hit]);

  /**
   * KEYBOARD, for a learner on a computer: 1-4 pick that option (in the order
   * shown), and Enter or the right/left arrow moves on after a miss. Ignored
   * while typing in a field or with a modifier held, and once the stage is
   * done. `choose` and `advance` are function declarations further down, so
   * they are in scope here; the effect re-binds whenever the question changes.
   */
  useEffect(() => {
    if (done || questions.length === 0) return undefined;
    function onKey(event: KeyboardEvent): void {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (saving) return;
      const question = questions[index];
      if (!question) return;
      if (chosen === null) {
        const pick = Number.parseInt(event.key, 10);
        const option = Number.isInteger(pick) ? question.options[pick - 1] : undefined;
        if (option) {
          event.preventDefault();
          choose(option);
        }
        return;
      }
      if (!hit && (event.key === "Enter" || event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        // A focused "next" button already handles Enter itself.
        if (event.key === "Enter" && target?.tagName === "BUTTON") return;
        event.preventDefault();
        advance(answers);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, questions, index, chosen, hit, saving, answers]);

  useEffect(() => {
    if (!hit || isTest) return undefined;
    const timer = setTimeout(() => advance(answers), RIGHT_ANSWER_PAUSE_MS);
    return () => clearTimeout(timer);
    // `advance` is redeclared every render and closes over `index`, which is
    // listed; `answers` is listed too, so the timer always carries the answer
    // the learner just gave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hit, isTest, index, answers]);

  if (questions.length === 0) {
    return (
      <section dir={ui.dir} lang={ui.code}>
        <p className={learnStyles.warning}>{labels.tooFewForQuiz}</p>
        {afterSlot}
      </section>
    );
  }

  function save(all: Array<{ lemma: string; correct: boolean }>): void {
    setFailed(false);
    if (!onFinish) {
      setDone(true);
      return;
    }
    startSaving(async () => {
      try {
        const right = all.filter((entry) => entry.correct).map((entry) => entry.lemma);
        await onFinish({
          stageId: stage.id,
          mode: isTest ? "test" : "practice",
          // See the header: a right answer in practice is an exposure, a right
          // answer in the test is a recall.
          met: isTest ? [] : right,
          recalled: isTest ? right : [],
          missed: all.filter((entry) => !entry.correct).map((entry) => entry.lemma),
        });
        setDone(true);
      } catch {
        setFailed(true);
      }
    });
  }

  // Long enough for a screen reader to finish announcing the verdict.
  const RIGHT_ANSWER_PAUSE_MS = 900;

  function advance(all: Array<{ lemma: string; correct: boolean }>): void {
    setChosen(null);
    if (index + 1 >= questions.length) save(all);
    else setIndex(index + 1);
  }

  /**
   * A correct answer in practice moves on by itself.
   *
   * There is nothing to read on a hit: the verdict says "right" and the
   * learner already knows, so a button to continue is a tap that buys
   * nothing. A MISS is the opposite — the screen reveals the answer and the
   * word's note, which is the one moment in the exercise that teaches — so it
   * waits to be dismissed and is never timed.
   *
   * The pause is long enough for a screen reader to finish announcing the
   * verdict (the paragraph is `role="status"`), which is why it is not
   * shorter. The effect is torn down on unmount and when the question
   * changes, so a fast learner who answers again is never advanced twice.
   */
  function choose(option: LessonWord): void {
    if (chosen) return;
    const question = questions[index];
    const correct = option.id === question.word.id;
    const all = [...answers, { lemma: question.word.lemma, correct }];
    setAnswers(all);
    // The test withholds the verdict, so it moves on at once; practice stops on
    // the answer and waits for the learner to read it.
    if (isTest) advance(all);
    else setChosen(option.id);
  }

  if (done) {
    const right = answers.filter((entry) => entry.correct).length;
    return (
      <section dir={ui.dir} lang={ui.code} className={learnStyles.result}>
        <h2 className={learnStyles.sectionHead}>{labels.stageComplete}</h2>
        <p className={learnStyles.cardBody}>{labels.testSummary(right, answers.length)}</p>
        {afterSlot}
      </section>
    );
  }

  const question = questions[index];
  const prompt = isTest ? labels.whichMeaning : labels.whichWord;

  return (
    <section dir={ui.dir} lang={ui.code}>
      <RunProgress
        text={labels.progressOf(index + 1, questions.length)}
        at={index}
        total={questions.length}
      />

      <div className={styles.quizCard}>
        {/* THE QUESTION LEADS. The small grey line says what to do; the thing
            being asked about is the biggest element on the screen, and a
            picture beside it supports it rather than outranking it. */}
        <p className={styles.quizPrompt}>
          <SayAloud text={prompt} language={ui.code} />
        </p>

        {isTest ? (
          <>
            <p className={styles.quizAsk} dir={target.dir} lang={target.code}>
              {wordDisplay(question.word, target, showMarks)}
            </p>
            <Translit text={question.word.target} language={target.code} known={question.word.translit} block />
            <div className={styles.teachAudio}>
              <AudioButton
                word={question.word}
                targetLanguage={target.code}
                uiLanguage={ui.code}
              />
            </div>
          </>
        ) : (
          <QuizQuestionMeaning word={question.word} uiLanguage={ui.code} />
        )}

        <ul className={styles.quizOptions}>
          {question.options.map((option) => {
            const picked = chosen === option.id;
            const isAnswer = option.id === question.word.id;
            const state =
              chosen === null
                ? ""
                : isAnswer
                  ? styles.quizOptionRight
                  : picked
                    ? styles.quizOptionWrong
                    : "";
            return (
              <li key={option.id}>
                <button
                  className={`${styles.quizOption} ${state}`}
                  type="button"
                  onClick={() => choose(option)}
                  disabled={chosen !== null || saving}
                  dir={isTest ? ui.dir : target.dir}
                  lang={isTest ? ui.code : target.code}
                  aria-label={isTest ? meaningLabel(option, ui.code) : undefined}
                >
                  {isTest ? (
                    <QuizMeaning word={option} />
                  ) : (
                    <>
                      {wordDisplay(option, target, showMarks)}
                      <Translit text={option.target} language={target.code} known={option.translit} block />
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {chosen !== null && (
          <div ref={verdictRef}>
            <p className={styles.verdict} role="status">
              {chosen === question.word.id
                ? labels.right
                : `${labels.wrong} — ${labels.revealed(wordDisplay(question.word, target, true))}`}
            </p>
            {/* The note is shown on a miss, where it is most likely to be the
                thing the learner needed. */}
            {chosen !== question.word.id && question.word.note && (
              <p className={styles.wordNote}>{question.word.note}</p>
            )}
            {/* Only on a miss. A hit advances itself; see the effect above. */}
            {!hit && (
              <div className={styles.actions}>
                <button
                  className={learnStyles.buttonPrimary}
                  type="button"
                  onClick={() => advance(answers)}
                  disabled={saving}
                >
                  {index + 1 >= questions.length ? labels.finish : labels.next}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {failed && (
        <p className={learnStyles.warning} role="alert">
          {labels.saveFailed}
        </p>
      )}
    </section>
  );
}

/**
 * THE QUESTION in the practice mode: what the word means.
 *
 * The meaning is the question, so it is the headline — big, centred, in the
 * learner's own language — and the corpus illustration sits under it as
 * support. Where there is no gloss at all the picture IS the meaning, so it is
 * the big element and the honest "we have no translation for this word" line
 * is shown with it rather than suppressed.
 *
 * The picture's `alt` is the corpus's own description or nothing at all, and
 * it is tagged with the language it is actually written in: on this library
 * the descriptions are frequently English on a Hebrew book, and `lang` is what
 * decides which voice reads them out.
 */
function QuizQuestionMeaning({
  word,
  uiLanguage,
}: {
  word: LessonWord;
  uiLanguage: LanguageCode;
}) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  const picture = word.picture;
  const hasGloss = word.meaning !== undefined;

  return (
    <div className={styles.quizMeaning}>
      {hasGloss ? (
        <p className={styles.quizAsk} dir={ui.dir} lang={ui.code}>
          {word.meaning}
        </p>
      ) : (
        <p className={styles.wordNote} dir={ui.dir} lang={ui.code}>
          {labels.noMeaning}
        </p>
      )}
      {picture && (
        // eslint-disable-next-line @next/next/no-img-element -- see MeaningSide
        <img
          className={hasGloss ? styles.quizSupportPicture : styles.meaningPictureCard}
          src={picture.src}
          alt={picture.alt ?? ""}
          lang={picture.alt ? scriptOf(picture.alt) : undefined}
          loading="lazy"
          decoding="async"
        />
      )}
    </div>
  );
}

/**
 * One option's answer side in the test mode, where it can be a picture, a
 * gloss, or both. The image is decorative here on purpose: the button already
 * carries `meaningLabel` as its accessible name, so a described image would be
 * read out twice.
 */
function QuizMeaning({ word }: { word: LessonWord }) {
  return (
    <span className={styles.quizOptionBody}>
      {word.picture && (
        // eslint-disable-next-line @next/next/no-img-element -- see MeaningSide
        <img
          className={styles.quizOptionPicture}
          src={word.picture.src}
          alt=""
          loading="lazy"
          decoding="async"
        />
      )}
      {word.meaning && <span className={styles.quizOptionText}>{word.meaning}</span>}
    </span>
  );
}
