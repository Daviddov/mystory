/**
 * /games/cloze — "השלימו את המשפט".
 *
 * The one game the corpus supports with text alone, and the best of them
 * pedagogically: retrieval practice inside a sentence the learner has already
 * read, which is the same exercise /learn/review runs and the one the evidence
 * behind this product supports.
 *
 * The items are built on the server — sentence, blank, four answers, their
 * order — so the client component decides nothing about what is correct. The
 * sentence is in the language the learner is LEARNING: see ../material.
 *
 * A learner who has read no book yet gets sentences from the stories of the
 * lesson they are on instead, and the frame says so: see ../starter.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import { redirect } from "next/navigation";
import ClozeGame from "@learn/components/games/ClozeGame";
import GameFrame from "@learn/components/games/GameFrame";
import { gameLabelsFor } from "@learn/components/games/labels";
import { uiLanguage } from "@learn/lib/ui-language";
import { loadGamesLearner } from "../learner";
import { loadSection } from "../section";
import { saveClozeRound } from "./actions";

/**
 * The tab title follows the learner too: a Hebrew tab on an English screen
 * is the same small lie as a Hebrew card on one.
 */
export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: gameLabelsFor(ui).name.cloze };
}

export default async function ClozePage() {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  const section = await loadSection(context.learner, context.states);

  return (
    <GameFrame id="cloze" status={section.statuses.cloze} uiLanguage={context.ui}>
      <ClozeGame items={section.clozeItems} uiLanguage={context.ui} onFinished={saveClozeRound} />
    </GameFrame>
  );
}
