/**
 * /games/pictures — "ציור או משפט", the matching game, both directions.
 *
 * The flagship of the section, because it is the only game here that needs
 * nothing the corpus does not already have: a picture sits on nearly every
 * page, and it carries the meaning of the sentence with no detour through the
 * learner's first language — no glossary, no narration, no translation.
 *
 * The fairness rules live in the builder, not here: every wrong picture comes
 * from a different other book, an item that cannot find three other books is
 * dropped rather than filled from the same story, and every picture on offer
 * carries the corpus's own description — a page nobody described is not one of
 * four things to choose between. The sentence is in the language being
 * learned.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import { redirect } from "next/navigation";
import GameFrame from "@learn/components/games/GameFrame";
import PictureMatch from "@learn/components/games/PictureMatch";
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
  return { title: gameLabelsFor(ui).name.pictures };
}

export default async function PicturesPage() {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  const section = await loadSection(context.learner, context.states);

  const translits = sentenceTranslits(
    section.pictureRounds.flatMap((round) =>
      round.kind === "picture" ? [round.item.text] : round.item.choices.map((choice) => choice.text),
    ),
    section.material.learning,
  );

  return (
    <GameFrame id="pictures" status={section.statuses.pictures} uiLanguage={context.ui}>
      <PictureMatch rounds={section.pictureRounds} translits={translits} uiLanguage={context.ui} />
    </GameFrame>
  );
}
