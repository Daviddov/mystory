/**
 * /games — the list of games.
 *
 * A list of cards, each with a name, one line and an icon, opening into the
 * game. The one thing the list does that a static menu would not: every card's
 * state is computed from the material that was actually loadable for THIS
 * learner, in the language THIS learner is learning, so a card is a link only
 * when the round behind it could be built. Nothing is advertised that would
 * open empty.
 *
 * The games that cannot run say which data they are waiting for, in a sentence
 * a parent can read, in the language the learner chose. That is the whole of
 * the "coming soon" story here.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic` (see
 * architecture rule 5 and ./material for the cost bound).
 */
import { redirect } from "next/navigation";
import GameList from "@learn/components/games/GameList";
import { gameEntries } from "@learn/components/games/catalog";
import { gameLabelsFor } from "@learn/components/games/labels";
import { rulesFor } from "@learn/lib/lang";
import learn from "@learn/components/learn/learn.module.css";
import { uiLanguage } from "@learn/lib/ui-language";
import { loadGamesLearner } from "./learner";
import { loadSection } from "./section";

/**
 * The tab title follows the learner too: a Hebrew tab on an English screen
 * is the same small lie as a Hebrew card on one.
 */
export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: gameLabelsFor(ui).sectionTitle };
}

export default async function GamesPage() {
  const context = await loadGamesLearner();
  if (!context) return redirect("/learn/learn/language");

  const section = await loadSection(context.learner, context.states);
  const ui = context.ui;
  const labels = gameLabelsFor(ui);
  const rules = rulesFor(ui);
  const entries = gameEntries(section.statuses, ui);
  const live = entries.filter((entry) => entry.status.live).length;

  return (
    <div dir={rules.dir} lang={rules.code}>
      <header className={learn.header}>
        <h1 className={learn.h1}>{labels.sectionTitle}</h1>
        <p className={learn.lede}>{live > 0 ? labels.sectionLede : labels.sectionLedeNone}</p>
        <p className={learn.note}>{labels.sectionNote}</p>
      </header>

      <GameList entries={entries} uiLanguage={ui} />
    </div>
  );
}
