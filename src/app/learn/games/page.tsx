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
import Link from "next/link";
import { NO_READING_GAMES } from "@learn/components/games/types";
import { readingLabelsFor } from "@learn/lib/reading-mode";
import { readsYet } from "@learn/lib/reading-mode.server";
import { hearStatus } from "./hear-status";
import { loadHearRound } from "./hear";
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

  const [section, hearItems, reads] = await Promise.all([
    loadSection(context.learner, context.states),
    loadHearRound(context.learner, context.states),
    readsYet(),
  ]);
  const ui = context.ui;
  const labels = gameLabelsFor(ui);
  const rules = rulesFor(ui);
  const reading = readingLabelsFor(ui);
  const all = gameEntries({ ...section.statuses, hear: hearStatus(hearItems.length, ui) }, ui);
  // A learner who cannot read yet sees only the games made of pictures and sound.
  const entries = reads ? all : all.filter((entry) => NO_READING_GAMES.includes(entry.id));
  const live = entries.filter((entry) => entry.status.live).length;

  return (
    <div dir={rules.dir} lang={rules.code}>
      <header className={learn.header}>
        <h1 className={learn.h1}>{labels.sectionTitle}</h1>
        <p className={learn.lede}>{live > 0 ? labels.sectionLede : labels.sectionLedeNone}</p>
        <p className={learn.note}>{labels.sectionNote}</p>
        {!reads && (
          <p className={learn.note}>
            {reading.gamesFiltered}{" "}
            <Link className={learn.link} href="/learn/learn/language">
              {reading.change}
            </Link>
          </p>
        )}
      </header>

      <GameList entries={entries} uiLanguage={ui} />
    </div>
  );
}
