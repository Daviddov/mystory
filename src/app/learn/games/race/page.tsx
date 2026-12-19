/**
 * /games/race — "שלושים שניות".
 *
 * The same picture items as /games/pictures, one direction only (sentence ->
 * picture) and against a clock. The clock belongs to the round: it starts on a
 * press, it ends with the round, and nothing survives it. No streak, no points
 * balance, no league, no daily goal — see the product decisions in
 * docs/ARCHITECTURE.md.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import { redirect } from "next/navigation";
import GameFrame from "@learn/components/games/GameFrame";
import PictureRace from "@learn/components/games/PictureRace";
import { gameLabelsFor } from "@learn/components/games/labels";
import { sentenceTranslits } from "@learn/lib/translit/sentence";
import { uiLanguage } from "@learn/lib/ui-language";
import { loadGamesLearner } from "../learner";
import { loadSection } from "../section";

/**
 * The tab title follows the learner too: a Hebrew tab on an English screen
 * is the same small lie as a Hebrew card on one.
 */
export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: gameLabelsFor(ui).name.race };
}

export default async function RacePage() {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  const section = await loadSection(context.learner, context.states);

  const translits = sentenceTranslits(
    section.raceItems.map((item) => item.text),
    section.material.learning,
  );

  return (
    <GameFrame id="race" status={section.statuses.race} uiLanguage={context.ui}>
      <PictureRace items={section.raceItems} translits={translits} uiLanguage={context.ui} />
    </GameFrame>
  );
}
