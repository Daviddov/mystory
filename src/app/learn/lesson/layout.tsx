/**
 * Shell for every /lesson screen.
 *
 * It carries the page wrapper from the learn stylesheet — which is where the
 * colour variables, the focus ring and the dark colour scheme are defined —
 * plus the skip link, the shared navigation and the one <main>.
 *
 * NO `dir` AND NO `lang` HERE. They belong on <html>, which the root layout
 * owns and now sets from the learner's own `uiLanguage`. A lesson's language is
 * not a property of the route either: the same shell teaches Hebrew to an
 * Arabic reader and Arabic to a Hebrew reader, so each screen sets `dir`/`lang`
 * on its own blocks from `rulesFor(...)`, with the chrome following
 * `Lesson.uiLanguage` and the words following `Lesson.targetLanguage`.
 *
 * The skip link and the navigation render before any lesson is loaded, so they
 * take their language from `uiLanguage()` — the learner's own choice, with
 * `DEFAULT_UI_LANGUAGE` only as the fallback when there is no learner yet.
 */
import type { ReactNode } from "react";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "@learn/components/lesson/labels";
import SiteNav from "@learn/components/nav/SiteNav";
import { uiLanguage } from "@learn/lib/ui-language";

export async function generateMetadata() {
  return { title: labelsFor(await uiLanguage()).lessons };
}

export default async function LessonLayout({ children }: { children: ReactNode }) {
  const ui = await uiLanguage();
  const labels = labelsFor(ui);

  return (
    <div className={learnStyles.page}>
      <a className={learnStyles.skipLink} href="#lesson-main">
        {labels.skipToContent}
      </a>
      <SiteNav uiLanguage={ui} />
      <main id="lesson-main">{children}</main>
    </div>
  );
}
