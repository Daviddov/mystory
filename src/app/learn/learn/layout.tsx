/**
 * Shell for every /learn screen: the page wrapper, the skip link, the shared
 * navigation and the one <main>.
 *
 * NO `dir` AND NO `lang` HERE ANY MORE. This wrapper used to carry
 * `dir="rtl" lang="he"`, written when there was no root layout to own them.
 * There is one now, and it sets both from the learner's own `uiLanguage`, so
 * repeating them here did nothing but override the learner's choice: an English
 * interface was rendered inside a right-to-left Hebrew subtree, on the very
 * screens (the chooser, the shelf) where a learner who cannot read Hebrew
 * starts. The attributes are gone; the language of this subtree is the
 * document's.
 *
 * The skip link and the navigation are the two strings rendered before any
 * screen has loaded a learner, so they ask `uiLanguage()` for the language
 * rather than guessing one.
 */
import type { ReactNode } from "react";
import { labelsFor } from "@learn/components/lesson/labels";
import SiteNav from "@learn/components/nav/SiteNav";
import { uiLanguage } from "@learn/lib/ui-language";
import styles from "@learn/components/learn/learn.module.css";

export async function generateMetadata() {
  return { title: labelsFor(await uiLanguage()).lessons };
}

export default async function LearnLayout({ children }: { children: ReactNode }) {
  const ui = await uiLanguage();
  const labels = labelsFor(ui);

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#learn-main">
        {labels.skipToContent}
      </a>
      <SiteNav uiLanguage={ui} />
      <main id="learn-main">{children}</main>
    </div>
  );
}
