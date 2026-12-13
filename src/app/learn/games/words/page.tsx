/**
 * /games/words — "מילה ומשמעות".
 *
 * The word-level matching board, written against the glossary API and gated on
 * it: `glossOf(word, from, to)` either exists or it does not, and until it
 * does this screen shows the reason rather than a board of guessed meanings.
 * Nothing here implements a glossary, imports `src/lib/gloss`'s internals, or
 * scrapes one out of the aligned pairs — that is another module's work.
 *
 * Note what this page is NOT waiting for: the picture games above it ship
 * without it, because an illustration is a better right-hand side for a
 * sentence than a word in the learner's first language.
 *
 * The words offered are the learner's own — the lemmas they already have a row
 * for — so a board is practice. A learner with too few of those (on day one,
 * none) gets the words of the lesson they are on, with the meanings that
 * lesson itself shows, and the frame says so: see ../starter.
 *
 * `?lesson=<slug>` NARROWS THAT TO ONE LESSON, and it is the whole of the way
 * in from /lesson. A lesson can now hand its own words to a game: the learner
 * finishes a mode, the lesson offers the board, and the board is made of the
 * words that lesson taught rather than of whatever was next in the schedule.
 * Both sides judge it with the same builder and the same floor
 * (`lessonWordBoard` in ../entry), so a lesson never offers a link to a board
 * that will not build. An unknown, stale or hand-typed slug, and a lesson
 * whose known words cannot fill a board, both fall through to the ordinary
 * round below — which then speaks for itself, including when it is waiting.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import GameFrame from "@learn/components/games/GameFrame";
import WordMatch from "@learn/components/games/WordMatch";
import { gameLabelsFor } from "@learn/components/games/labels";
import type { GameStatus } from "@learn/components/games/types";
import learn from "@learn/components/learn/learn.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import { lessonHref } from "@learn/components/lesson/routes";
import { rulesFor } from "@learn/lib/lang";
import { uiLanguage } from "@learn/lib/ui-language";
import { lessonWordSet } from "@/app/learn/lesson/words";
import { lessonWordBoard } from "../entry";
import { loadGamesLearner } from "../learner";
import { loadSection } from "../section";
import { saveWordRound } from "./actions";

/** A board that was actually built needs no further judgement. */
const LIVE: GameStatus = { live: true };

/**
 * The tab title follows the learner too: a Hebrew tab on an English screen
 * is the same small lie as a Hebrew card on one.
 */
export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: gameLabelsFor(ui).name.words };
}

export default async function WordsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  // A lesson's own round, when a lesson sent the learner here. No library read
  // and no second word query: the board needs lemmas and the glossary, both of
  // which are already in memory by the time this line runs.
  const asked = (await searchParams).lesson;
  const slug = typeof asked === "string" ? asked : undefined;
  const set = slug ? await lessonWordSet(slug, context.learner, context.states) : null;
  const lessonBoard = set
    ? lessonWordBoard(set.known, set.lesson.targetLanguage, set.lesson.uiLanguage)
    : undefined;

  if (set && lessonBoard) {
    const lessonLabels = labelsFor(context.ui);
    const ui = rulesFor(context.ui);
    return (
      <GameFrame id="words" status={LIVE} uiLanguage={context.ui}>
        <p className={learn.note} dir={ui.dir} lang={ui.code}>
          {lessonLabels.gameFromLesson(set.lesson.title)}{" "}
          <Link className={learn.link} href={lessonHref(set.lesson.slug)}>
            {lessonLabels.backToLesson}
          </Link>
        </p>
        {/* "Again" re-renders this server component, which rebuilds the same
            lesson's board from the same words — the round is the lesson's, so
            it does not rotate the way the schedule-driven one below does. */}
        <WordMatch
          pairs={lessonBoard.pairs}
          skipped={lessonBoard.skipped}
          uiLanguage={context.ui}
          onFinished={saveWordRound}
        />
      </GameFrame>
    );
  }

  const section = await loadSection(context.learner, context.states);

  // The board is built in loadSection, with the same words the card was
  // judged on. Building it here as well is how this page once rendered a
  // heading over nothing: the card asked "is there a glossary", the page
  // asked "are there pairs", and the two answered differently the moment the
  // glossary landed and the learner had no words yet.
  if (!section.statuses.words.live) {
    return <GameFrame id="words" status={section.statuses.words} uiLanguage={context.ui} />;
  }

  return (
    <GameFrame id="words" status={section.statuses.words} uiLanguage={context.ui}>
      <WordMatch
        pairs={section.wordPairs}
        skipped={section.wordsSkipped}
        uiLanguage={context.ui}
        onFinished={saveWordRound}
      />
    </GameFrame>
  );
}
