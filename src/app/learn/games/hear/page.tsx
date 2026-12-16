/**
 * /learn/games/hear — "שמעו ובחרו ציור": hear a lesson word, tap its picture.
 * The one game that needs no reading at all. Built from the lesson words that
 * have pictures (../hear), so it does not wait on the library.
 */
import { redirect } from "next/navigation";
import GameFrame from "@learn/components/games/GameFrame";
import HearPick from "@learn/components/games/HearPick";
import { gameLabelsFor } from "@learn/components/games/labels";
import { isLanguageCode } from "@learn/lib/lang";
import { uiLanguage } from "@learn/lib/ui-language";
import { DEFAULT_TARGET_LANGUAGE } from "@/app/learn/lesson/content";
import { hearStatus } from "../hear-status";
import { loadHearRound } from "../hear";
import { loadGamesLearner } from "../learner";

export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: gameLabelsFor(ui).name.hear };
}

export default async function HearPage() {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  const items = await loadHearRound(context.learner, context.states);
  const target = isLanguageCode(context.learner.learning) ? context.learner.learning : DEFAULT_TARGET_LANGUAGE;

  return (
    <GameFrame id="hear" status={hearStatus(items.length, context.ui)} uiLanguage={context.ui}>
      <HearPick items={items} targetLanguage={target} uiLanguage={context.ui} />
    </GameFrame>
  );
}
