"use client";

/**
 * THE ONE NAVIGATION, shown on every screen a learner can land on.
 *
 * WHY IT EXISTS. There was no shared navigation at all, and no link to /games
 * anywhere outside the games folder: the only way into the games was to type
 * the URL, which is why the owner had to ask how to get there. A learner who
 * finished a stage could reach the lessons and the shelf and nothing else.
 *
 * WHAT IT CARRIES, and nothing more: the lessons, the games, the shelf, and the
 * language chooser — which doubles as the settings screen, because there is no
 * other one. Four destinations, named in the learner's own language by
 * `./labels`, with the one the learner is inside marked `aria-current="page"`
 * so it is announced and not only coloured.
 *
 * PLAIN BY DESIGN. A real `<nav>` with a real list of real links. No framework,
 * no state, no effects: the only reason it is a client component at all is
 * `usePathname`, which is what lets ONE bar in the layout know which of the
 * four the learner is in. It renders on the server like everything else, the
 * links work with JavaScript off, every target is at least 2.75rem, and it
 * keeps the focus ring the page already defines.
 *
 * Everything in the stylesheet is a logical property, so the bar mirrors itself
 * for an English interface without a single `rtl` or `ltr` written anywhere —
 * the direction comes from the document, which the root layout sets from
 * `rulesFor(uiLanguage).dir`.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { LESSON_ROOT } from "@learn/components/lesson/routes";
import { navLabelsFor } from "./labels";
import { sectionFor, type NavSection } from "./section";
import styles from "./nav.module.css";

export interface SiteNavProps {
  /** The language the learner reads the app in. Decides the four words. */
  uiLanguage: LanguageCode;
}

export default function SiteNav({ uiLanguage }: SiteNavProps) {
  const labels = navLabelsFor(uiLanguage);
  const ui = rulesFor(uiLanguage);
  const current = sectionFor(usePathname() ?? "");

  const items: Array<{ id: NavSection; href: string; text: string }> = [
    { id: "lessons", href: LESSON_ROOT, text: labels.lessons },
    { id: "games", href: "/learn/games", text: labels.games },
    { id: "shelf", href: "/learn/learn", text: labels.shelf },
    { id: "settings", href: "/learn/learn/language", text: labels.settings },
  ];

  return (
    <nav className={styles.bar} aria-label={labels.label} dir={ui.dir} lang={ui.code}>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id}>
            <Link
              className={item.id === current ? styles.itemCurrent : styles.item}
              href={item.href}
              aria-current={item.id === current ? "page" : undefined}
            >
              {item.text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
