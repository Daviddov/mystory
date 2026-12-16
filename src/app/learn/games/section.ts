/**
 * One load for the whole games section, and the honest status of every card.
 *
 * Every screen here — the list and the five games — goes through this, so a
 * card's state and the game behind it can never disagree: the list says a game
 * is playable because the items for it were actually built, not because a flag
 * somewhere says the feature is on.
 *
 * The item builders are pure and cost nothing next to the queries behind
 * `loadMaterial`, so building all of them once is cheaper than a second trip
 * to the database per screen.
 *
 * EVERY REASON IS IN THE LEARNER'S OWN LANGUAGE. The reasons used to be Hebrew
 * string literals in this file, which meant an English- or Arabic-reading
 * learner was told in Hebrew why a game was empty — a sentence they cannot
 * read is the same as no sentence. They come from
 * `src/components/games/labels.ts` now, and they name the missing DATA, in the
 * language the learner chose, including WHICH language the material is missing
 * in: that is the whole point of the language fix and it has to be legible.
 */
import "server-only";
import type { Learner, WordState } from "@learn/lib/types";
import { buildClozeItems } from "@learn/components/games/cloze";
import { gameLabelsFor } from "@learn/components/games/labels";
import { buildListenItems, narratedCount } from "@learn/components/games/listen";
import { buildPictureRounds, buildPicturePickItems } from "@learn/components/games/pictures";
import type { PictureRound } from "@learn/components/games/pictures";
import { MATCH_PAIRS, RACE_MAX_ITEMS } from "@learn/components/games/types";
import type { MatchPair } from "@learn/components/games/types";
import { buildMatchPairs } from "@learn/components/games/words";
import { due } from "@learn/lib/knowledge";
import type {
  ClozeItem,
  GameId,
  GameStatus,
  ListenItem,
  PicturePickItem,
} from "@learn/components/games/types";
import { loadMaterial, MIN_PICTURE_BOOKS, type GameMaterial } from "./material";
import { glossary as glossaryOf, hasGlossary } from "./gloss";
import { starterCloze, starterLessons } from "./starter";

/**
 * Fewer pairs than this is not a matching game, it is a reveal. Two pairs
 * can only be matched one way once the first is placed.
 */
export const MIN_MATCH_PAIRS = 3;

export type SectionGameId = Exclude<GameId, "hear">;

export interface Section {
  material: GameMaterial;
  clozeItems: ClozeItem[];
  pictureRounds: PictureRound[];
  raceItems: PicturePickItem[];
  listenItems: ListenItem[];
  /** Of `listenItems`, how many can actually be heard. */
  narrated: number;
  glossary: boolean;
  /**
   * The word board itself, built here rather than in the page.
   *
   * Every other card is judged on the items it could actually build;
   * this one used to be judged on whether a glossary module exists. The
   * two came apart the moment the glossary was wired: the card said
   * "play", the page found the learner had no words yet, and rendered a
   * heading over an empty screen with no explanation — worse than the
   * honest "waiting" card it replaced.
   */
  wordPairs: MatchPair[];
  /** Words that had no meaning clearing the floor, for the board's own note. */
  wordsSkipped: number;
  /** How many words the learner has at all, so a card can tell the two cases apart. */
  learnerWordCount: number;
  /**
   * Set when the cloze round comes from a lesson's stories rather than from
   * books the learner has read (none yet): the lesson's title, for the note.
   */
  clozeLesson?: string;
  /** Set when the word board was filled from lessons' words: their titles. */
  wordsLessons?: string[];
  /** Every game but the hearing one, which is built apart (./hear). */
  statuses: Record<SectionGameId, GameStatus>;
}

export async function loadSection(
  learner: Learner,
  states: readonly WordState[],
): Promise<Section> {
  const material = await loadMaterial(learner, states);

  let clozeItems = buildClozeItems(material.clozeSentences);
  const pictureRounds = buildPictureRounds(material.picturePages);
  const raceItems = buildPicturePickItems(material.picturePages, { maxItems: RACE_MAX_ITEMS });
  const listenItems = buildListenItems(material.listenSources);
  const glossary = hasGlossary();

  // The learner's own lemmas, due ones first: the board is review in another
  // shape, never an introduction to vocabulary nobody taught them.
  const glossOf = glossary ? glossaryOf() : undefined;
  const ordered = [...due([...states], new Date()), ...states].map((state) => state.lemma);
  const candidates = [...new Set(ordered)].slice(0, MATCH_PAIRS * 4);
  let board = glossOf
    ? buildMatchPairs(candidates, material.learning, material.help, glossOf)
    : { pairs: [], skipped: 0 };

  // A LEARNER WHO HAS ONLY JUST STARTED has read no book and learned too few
  // words for either game. Both then draw on the lesson they are on — its
  // stories for the cloze, its words for the board — and say so (./starter).
  // Never when the library failed: that card says something else and true.
  let clozeLesson: string | undefined;
  let wordsLessons: string[] | undefined;
  const needCloze = clozeItems.length === 0 && !material.libraryError;
  const needWords = glossOf !== undefined && board.pairs.length < MIN_MATCH_PAIRS;
  if (needCloze || needWords) {
    const lessons = await starterLessons(learner, states);
    if (needCloze) {
      const starter = starterCloze(lessons, material.learning, states);
      const items = starter ? buildClozeItems(starter.sentences) : [];
      if (starter && items.length > 0) {
        clozeItems = items;
        clozeLesson = starter.lesson.title;
      }
    }
    if (needWords && glossOf && lessons.length > 0) {
      // The learner's own words first, so whatever they know is on the board,
      // then the lesson's words, then the next lessons' — a first lesson can
      // be five pronouns, of which only three have a meaning firm enough.
      const filled = buildMatchPairs(
        [...new Set([...candidates, ...lessons.flatMap((lesson) => lesson.words)])],
        material.learning,
        material.help,
        glossOf,
      );
      if (filled.pairs.length >= MIN_MATCH_PAIRS) {
        board = filled;
        const used = new Set(filled.pairs.map((pair) => pair.word));
        const titles = lessons
          .filter((lesson) => lesson.words.some((word) => used.has(word)))
          .map((lesson) => lesson.title);
        if (titles.length > 0) wordsLessons = titles;
      }
    }
  }

  const section: Omit<Section, "statuses"> = {
    material,
    clozeItems,
    pictureRounds,
    raceItems,
    listenItems,
    narrated: narratedCount(listenItems),
    glossary,
    wordPairs: board.pairs,
    wordsSkipped: board.skipped,
    learnerWordCount: states.length,
    ...(clozeLesson ? { clozeLesson } : {}),
    ...(wordsLessons ? { wordsLessons } : {}),
  };

  return { ...section, statuses: statusesFor(section) };
}

function waiting(reason: string): GameStatus {
  return { live: false, waiting: { reason } };
}

const LIVE: GameStatus = { live: true };

function liveWith(note: string | undefined): GameStatus {
  return note ? { live: true, note } : LIVE;
}

/**
 * What each card says today. Every "waiting" reason names the missing DATA,
 * not a feature flag, because that is what the learner (and whoever reads this
 * next) can act on — and it names it in the language being learned where that
 * is the thing that is missing.
 */
export function statusesFor(section: Omit<Section, "statuses">): Record<SectionGameId, GameStatus> {
  const { material } = section;
  const labels = gameLabelsFor(material.help);
  const learningName = labels.language[material.learning];
  const helpName = labels.language[material.help];

  // The library itself could not be read. Nothing below can be said honestly,
  // so every card says the same true thing.
  if (material.libraryError) {
    const stuck = waiting(labels.waiting.library);
    return { pictures: stuck, cloze: stuck, race: stuck, listen: stuck, words: stuck };
  }

  const pictures =
    section.pictureRounds.length > 0
      ? LIVE
      : material.picturePages.length === 0
        ? material.picturePagesWithoutAlt > 0
          ? waiting(labels.waiting.picturesNoDescribed(material.picturePagesWithoutAlt))
          : waiting(labels.waiting.picturesNoPages(learningName))
        : material.pictureBooks < MIN_PICTURE_BOOKS
          ? waiting(labels.waiting.picturesFewBooks(material.pictureBooks, MIN_PICTURE_BOOKS))
          : waiting(labels.waiting.picturesNoRound);

  const cloze =
    section.clozeItems.length > 0
      ? liveWith(section.clozeLesson && labels.clozeFromLesson(section.clozeLesson))
      : material.booksRead === 0
        ? waiting(labels.waiting.clozeNoBooksRead)
        : material.readBooksWithLearningText === 0
          ? waiting(labels.waiting.clozeNoText(learningName))
          : waiting(labels.waiting.clozeNoSentence);

  const listen =
    section.listenItems.length > 0
      ? LIVE
      : material.listenSources.length === 0
        ? waiting(labels.waiting.listenNoPairs(learningName, helpName))
        : waiting(labels.waiting.listenNoRound);

  const race = section.raceItems.length > 0 ? LIVE : pictures;

  // Three different facts, three different sentences. "There is no
  // glossary", "you have not learned any words yet" and "the words you know
  // have no meaning we trust" are not the same thing to a learner, and only
  // the second is something they can fix in the next five minutes.
  const words = !section.glossary
    ? waiting(labels.waiting.wordsNoGlossary)
    : section.wordPairs.length >= MIN_MATCH_PAIRS
      ? liveWith(section.wordsLessons && labels.wordsFromLessons(section.wordsLessons))
      : section.learnerWordCount === 0
        ? waiting(labels.waiting.wordsNoLearnerWords)
        : waiting(labels.waiting.wordsNoMeanings(section.learnerWordCount));

  return { pictures, cloze, race, listen, words };
}
