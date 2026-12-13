/**
 * The learn-to-read section (formerly the separate mystory-learn app).
 *
 * It sits inside mystory's root layout, so it gets the site header (with the
 * library / learn-to-read switch), the footer, the fonts and the day/bedtime
 * theme from there. What stays its own: the interface language. A learner may
 * read the section in Hebrew, English or Arabic, chosen on its language screen,
 * so `lang` and `dir` are set on this wrapper from that choice
 * (`rulesFor(uiLanguage).dir`).
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import { uiLanguage } from "@learn/lib/ui-language";
import "./learn.css";

export const metadata: Metadata = {
  title: { default: "לומדים לקרוא", template: "%s | לומדים לקרוא" },
  description: "שיעורים, משחקים וקריאה מדורגת, לפי המילים שאתם כבר מכירים.",
  // Per-learner screens: nothing here for search engines.
  robots: { index: false, follow: false },
};

export default async function LearnLayout({ children }: { children: ReactNode }) {
  const ui = rulesFor(await uiLanguage());
  return (
    <div className="learn-root flex flex-1 flex-col" lang={ui.code} dir={ui.dir}>
      {children}
    </div>
  );
}
