/**
 * Shell for every /games screen.
 *
 * `lang` and `dir` are NOT set here: they belong on <html>, which the root
 * layout owns and sets from the learner's own `uiLanguage`. A nested wrapper
 * that repeats them leaves the document lying about itself to screen readers
 * and to the browser's own bidi handling. Text in a language other than the
 * interface carries its own `dir` on the element that holds it, from
 * src/lib/lang — which is also why no stylesheet in this module names a
 * direction.
 *
 * The page frame is reused from the learn module's stylesheet rather than
 * restyled; `.games` adds only the custom properties the game-specific classes
 * need. The skip link and the navigation are in the learner's own language.
 */
import type { ReactNode } from "react";
import learn from "@learn/components/learn/learn.module.css";
import styles from "@learn/components/games/games.module.css";
import { gameLabelsFor } from "@learn/components/games/labels";
import SiteNav from "@learn/components/nav/SiteNav";
import { uiLanguage } from "@learn/lib/ui-language";

export async function generateMetadata() {
  return { title: gameLabelsFor(await uiLanguage()).sectionTitle };
}

export default async function GamesLayout({ children }: { children: ReactNode }) {
  const ui = await uiLanguage();
  const labels = gameLabelsFor(ui);

  return (
    <div className={`${learn.page} ${styles.games}`}>
      <a className={learn.skipLink} href="#games-main">
        {labels.skipToContent}
      </a>
      <SiteNav uiLanguage={ui} />
      <main id="games-main">{children}</main>
    </div>
  );
}
