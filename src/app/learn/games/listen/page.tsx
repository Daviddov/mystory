/**
 * /games/listen — "שמעו ובחרו תרגום".
 *
 * THE PROMPT IS THE LANGUAGE BEING LEARNED and the options are the language
 * the learner reads the app in — not `helpLanguage`, which is the
 * parallel-text key and was standing in for both. See ../material.
 *
 * It needs two things from the corpus:
 *
 *  - the sentence pairs: the same page in both languages. `src/lib/data/map.ts`
 *    now selects mystory's `pages.translation` / `pages.extra_translations`, so
 *    `Page.translations` is filled wherever the corpus has it;
 *  - narration, which exists on a small minority of pages.
 *
 * The screen therefore usually shows the honest reason instead of the game.
 * When pairs arrive without audio the round still runs — read the sentence,
 * choose the translation — and each item says the narration has not been
 * recorded, which is why `narrated` is counted and shown rather than assumed.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import { redirect } from "next/navigation";
import GameFrame from "@learn/components/games/GameFrame";
import ListenGame from "@learn/components/games/ListenGame";
import { gameLabelsFor } from "@learn/components/games/labels";
import learn from "@learn/components/learn/learn.module.css";
import { uiLanguage } from "@learn/lib/ui-language";
import { loadGamesLearner } from "../learner";
import { loadSection } from "../section";

/**
 * The tab title follows the learner too: a Hebrew tab on an English screen
 * is the same small lie as a Hebrew card on one.
 */
export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: gameLabelsFor(ui).name.listen };
}

export default async function ListenPage() {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  const section = await loadSection(context.learner, context.states);
  const labels = gameLabelsFor(context.ui);
  const silent = section.listenItems.length - section.narrated;

  return (
    <GameFrame id="listen" status={section.statuses.listen} uiLanguage={context.ui}>
      {silent > 0 && (
        <p className={learn.warning}>
          {section.narrated === 0
            ? labels.listenNoneRecorded
            : labels.listenSomeSilent(silent)}
        </p>
      )}
      <ListenGame items={section.listenItems} uiLanguage={context.ui} />
    </GameFrame>
  );
}
