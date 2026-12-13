/**
 * Shell for the reading view: the same page wrapper, skip link and navigation
 * as /learn and /lesson. The reader used to render bare, with no way back to
 * the lessons or the shelf except the browser's back button.
 */
import type { ReactNode } from "react";
import { labelsFor } from "@learn/components/lesson/labels";
import SiteNav from "@learn/components/nav/SiteNav";
import { uiLanguage } from "@learn/lib/ui-language";
import styles from "@learn/components/learn/learn.module.css";

export default async function ReadLayout({ children }: { children: ReactNode }) {
  const ui = await uiLanguage();
  const labels = labelsFor(ui);

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#read-main">
        {labels.skipToContent}
      </a>
      <SiteNav uiLanguage={ui} />
      <main id="read-main">{children}</main>
    </div>
  );
}
