/**
 * THE RECOGNITION CHECK, as data: the questions one stage of the alphabet asks,
 * built from that stage's own letters and from nothing else.
 *
 * It is here, in the data module, rather than inside the component, for the
 * same reason `src/components/games/cloze.ts` and `src/components/nav/section.ts`
 * are their own files: a question generator that lives in a React component can
 * only be checked by rendering it, and the thing worth checking is that no
 * question is ambiguous.
 *
 * ## The two questions, and why only two
 *
 *   which-letter  one letter, in ONE OF ITS FOUR POSITIONS, and the Hebrew
 *                 letters of this stage to choose from. This is the skill the
 *                 whole route exists for: seeing ـبـ in the middle of a word
 *                 and knowing it is the ב of the transliteration a learner has
 *                 been reading since lesson 1.
 *
 *   which-dots    a dot pattern in words, and the letters of ONE SHAPE FAMILY
 *                 to choose from. The answer cannot be reasoned out from the
 *                 skeleton, because inside a family the skeleton is identical;
 *                 only the dots answer it, which is the point.
 *
 * ## Nothing is invented and nothing is ambiguous
 *
 * Every option is a letter of this stage (or, for a dot question, of this
 * family), exactly as `StageQuiz` draws its distractors from the stage's own
 * siblings and for the same stated reason: a choice between a letter of this
 * family and three letters from elsewhere is answered by elimination and
 * teaches nothing.
 *
 * TWO LETTERS CAN SHARE A HEBREW ANSWER, and that is a fact rather than a
 * collision: the convention merges ث into ת, ذ into ד and ظ into ض's ד׳, so
 * "ת" is the right answer for both ت and ث. The options of a which-letter
 * question are therefore the stage's DISTINCT Hebrew letters, and an answer is
 * judged by the Hebrew it names, never by which letter happened to produce it.
 * Without that, stage 1 would have offered ת twice and marked one of them
 * wrong.
 *
 * A DOT QUESTION MAY HAVE ONLY TWO OPTIONS, where the family has two members.
 * `StageQuiz` requires three and refuses to run below it; here the floor is
 * two, because the families of two — د ذ, ر ز, ص ض, ط ظ, ف ق — are two-way
 * choices by nature, and the only way to reach three options would be to add a
 * letter from another family, which is the padding that component refuses on
 * exactly these grounds.
 *
 * ## Deterministic, like the quiz
 *
 * Option order is a hash of the option's id, never `Math.random()`: the route
 * renders on the server and hydrates on the client, and a random order would
 * reorder the buttons under the learner's finger between the two. The hash is
 * FNV-1a, the same function `StageQuiz` uses, written out here because that
 * component keeps it private and the brief does not permit editing it to
 * export one. Same algorithm, same guarantee, one file apart.
 */
import { lettersOf, letterFor } from "./index";
import { POSITIONS, type PositionId } from "./forms";
import { FAMILY_BY_ID } from "./stages";
import type { AlphabetLetter, AlphabetStage, DotPattern } from "./types";

export type CheckQuestionKind = "which-letter" | "which-dots";

/** One button. `label` is its accessible name where `text` is a bare glyph. */
export interface CheckOption {
  id: string;
  /** What the button shows: a Hebrew letter, or an Arabic letter. */
  text: string;
  /** Spoken instead of `text` where `text` is a glyph: the letter's name. */
  label?: string;
  correct: boolean;
}

export interface CheckQuestion {
  /** Stable, and the seed of the option order. */
  id: string;
  kind: CheckQuestionKind;
  /** The letter the question is about. */
  letter: AlphabetLetter;
  /**
   * What to show large, for a which-letter question: the letter in one
   * position, joiners included. Empty for a which-dots question, which asks
   * about a pattern and shows nothing.
   */
  prompt: string;
  /** Which position `prompt` is in. Only on a which-letter question. */
  position?: PositionId;
  /** The pattern being asked for. Only on a which-dots question. */
  dots?: DotPattern;
  options: readonly CheckOption[];
  /** The id of the option that is right. Always one of `options`. */
  answerId: string;
}

/** The most options a row of buttons stays readable with on a phone. */
export const MAX_CHECK_OPTIONS = 4;
/** A which-letter question below this cannot offer a choice at all. */
export const MIN_LETTER_OPTIONS = 3;

/** FNV-1a. See the header: the same hash `StageQuiz` orders its options by. */
function seedOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic order: by a hash of each item's key mixed with a seed. */
function shuffle<T>(items: readonly T[], seed: string, keyOf: (item: T) => string): T[] {
  return [...items].sort((a, b) => seedOf(`${seed}:${keyOf(a)}`) - seedOf(`${seed}:${keyOf(b)}`));
}

/**
 * Which position to show a letter in, by its place in the stage, so a check
 * asks about all four rather than always about the isolated form.
 *
 * A letter that does not join to the left HAS no initial or medial shape, so
 * those two positions fall back to the two shapes it does have. Asking a
 * learner to recognise د "in the middle of a word" and showing them ـد would
 * be teaching the fallback as a fact.
 */
export function positionFor(letter: AlphabetLetter, index: number): PositionId {
  const wanted = POSITIONS[index % POSITIONS.length];
  if (letter.joinsLeft) return wanted;
  if (wanted === "initial") return "isolated";
  if (wanted === "medial") return "final";
  return wanted;
}

function hebrewOptionId(hebrew: string): string {
  return `heb:${hebrew}`;
}

function letterOptionId(arabic: string): string {
  return `ltr:${arabic}`;
}

/**
 * "Which letter is this?" — the letter in one position, and the stage's
 * distinct Hebrew letters to choose from.
 *
 * Returns undefined when it cannot be asked honestly: the letter has no
 * convention row (so there is no right answer to offer) or the stage has fewer
 * than `MIN_LETTER_OPTIONS` distinct Hebrew answers in it (so there is no
 * choice). Padding from another stage would make the question answerable by
 * elimination.
 */
function whichLetter(
  letter: AlphabetLetter,
  stageLetters: readonly AlphabetLetter[],
  index: number,
): CheckQuestion | undefined {
  const answer = letter.hebrew;
  if (answer === null) return undefined;

  const distinct = new Map<string, string>();
  for (const candidate of stageLetters) {
    if (candidate.hebrew === null) continue;
    if (!distinct.has(candidate.hebrew)) distinct.set(candidate.hebrew, candidate.hebrew);
  }
  if (distinct.size < MIN_LETTER_OPTIONS) return undefined;

  const id = `which-letter:${letter.arabic}`;
  const others = shuffle(
    [...distinct.keys()].filter((hebrew) => hebrew !== answer),
    id,
    (hebrew) => hebrew,
  ).slice(0, MAX_CHECK_OPTIONS - 1);

  const options = shuffle([answer, ...others], `${id}:order`, (hebrew) => hebrew).map(
    (hebrew): CheckOption => ({
      id: hebrewOptionId(hebrew),
      text: hebrew,
      correct: hebrew === answer,
    }),
  );

  const position = positionFor(letter, index);
  return {
    id,
    kind: "which-letter",
    letter,
    prompt: letter.forms[position],
    position,
    options,
    answerId: hebrewOptionId(answer),
  };
}

/**
 * "Which of these has two dots above?" — one shape family, and its own members
 * to choose from.
 *
 * The letter asked about is the family member with the MOST dots, which is the
 * one whose pattern is most distinctive and therefore the one worth pinning;
 * ties go to the earlier letter in the alphabet, so the choice is fixed rather
 * than incidental. Undefined for a family of one, which has nothing to tell
 * apart, and undefined if two members of a family ever share a dot pattern —
 * that would be an ambiguous question, and the generator drops it rather than
 * asking it.
 */
function whichDots(family: readonly AlphabetLetter[]): CheckQuestion | undefined {
  if (family.length < 2) return undefined;

  const patterns = new Set(family.map((letter) => `${letter.dots.count}:${letter.dots.position}`));
  if (patterns.size !== family.length) return undefined;

  const target = [...family].sort(
    (a, b) => b.dots.count - a.dots.count || a.order - b.order,
  )[0];

  const id = `which-dots:${target.arabic}`;
  const options = shuffle(family, id, (letter) => letter.arabic).map(
    (letter): CheckOption => ({
      id: letterOptionId(letter.arabic),
      text: letter.forms.isolated,
      label: letter.name ?? undefined,
      correct: letter.arabic === target.arabic,
    }),
  );

  return {
    id,
    kind: "which-dots",
    letter: target,
    prompt: "",
    dots: target.dots,
    options,
    answerId: letterOptionId(target.arabic),
  };
}

/**
 * The whole check for one stage: one dot question per shape family that has
 * more than one member, then one which-letter question per letter.
 *
 * The dot questions come first because they are about the shapes just shown
 * side by side, and the letter questions are the harder ones: they ask for the
 * Hebrew sound, in a position the letter was not necessarily shown in.
 */
export function checkFor(stage: AlphabetStage): CheckQuestion[] {
  const stageLetters = lettersOf(stage.letters);
  const questions: CheckQuestion[] = [];

  for (const familyId of stage.families) {
    const family = FAMILY_BY_ID.get(familyId);
    if (!family) continue;
    const letters = family.letters
      .map((arabic) => letterFor(arabic))
      .filter((letter): letter is AlphabetLetter => letter !== undefined);
    const question = whichDots(letters);
    if (question) questions.push(question);
  }

  stageLetters.forEach((letter, index) => {
    const question = whichLetter(letter, stageLetters, index);
    if (question) questions.push(question);
  });

  return questions;
}
