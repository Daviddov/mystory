/**
 * The card icons, drawn inline.
 *
 * No icon library and no font: five small line drawings in `currentColor`, so
 * they follow the card's text colour in light and dark alike and cost no
 * request. Every one is `aria-hidden` and `focusable="false"` — the card's
 * name is the label, and an icon that announces itself would just say the name
 * twice.
 *
 * Mirroring: none of them is directional, so nothing has to flip between a
 * right-to-left and a left-to-right interface.
 */
import type { ReactElement } from "react";
import type { GameId } from "./types";

const COMMON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  // Decorative: the card's name is the label, and `focusable="false"` keeps
  // the drawing out of the tab order in browsers that still put SVG in it.
  "aria-hidden": true,
  focusable: "false",
} as const;

/** A line of text with a gap in it. */
function ClozeIcon({ className }: { className?: string }): ReactElement {
  return (
    <svg {...COMMON} className={className}>
      <path d="M3 7h18" />
      <path d="M3 12h5" />
      <rect x="10" y="9.5" width="6" height="5" strokeDasharray="2 2" />
      <path d="M18 12h3" />
      <path d="M3 17h12" />
    </svg>
  );
}

/** Two picture frames, one behind the other. */
function PicturesIcon({ className }: { className?: string }): ReactElement {
  return (
    <svg {...COMMON} className={className}>
      <rect x="3" y="6" width="13" height="11" rx="2" />
      <path d="M6 14l3-3 3 3 2-2 2 2" />
      <circle cx="7" cy="9.5" r="1" />
      <path d="M19 8v11H8" />
    </svg>
  );
}

/** A stopwatch: the round's own clock, and nothing outside the round. */
function RaceIcon({ className }: { className?: string }): ReactElement {
  return (
    <svg {...COMMON} className={className}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 13V9" />
      <path d="M12 5V3" />
      <path d="M10 3h4" />
    </svg>
  );
}

/** A speaker with two waves. */
function ListenIcon({ className }: { className?: string }): ReactElement {
  return (
    <svg {...COMMON} className={className}>
      <path d="M5 10v4h3l4 3V7l-4 3H5z" />
      <path d="M16 9.5a4 4 0 010 5" />
      <path d="M18.5 7a7.5 7.5 0 010 10" />
    </svg>
  );
}

/** Two cards being paired. */
function WordsIcon({ className }: { className?: string }): ReactElement {
  return (
    <svg {...COMMON} className={className}>
      <rect x="3" y="6" width="8" height="12" rx="2" />
      <rect x="13" y="6" width="8" height="12" rx="2" />
      <path d="M11 12h2" />
    </svg>
  );
}

/** An ear and a picture frame: hear the word, pick the picture. */
function HearIcon({ className }: { className?: string }): ReactElement {
  return (
    <svg {...COMMON} className={className}>
      <path d="M4 10a5 5 0 0 1 10 0c0 3-3 3.5-3 6.5a2.5 2.5 0 0 1-4.5 1.2" />
      <path d="M6.5 10a2.5 2.5 0 0 1 5 0" />
      <rect x="14" y="11" width="8" height="8" rx="1.5" />
      <path d="M14 17l2.5-2.5 2 2 1.5-1.5 2 2" />
    </svg>
  );
}

const ICONS: Record<GameId, (props: { className?: string }) => ReactElement> = {
  hear: HearIcon,
  cloze: ClozeIcon,
  pictures: PicturesIcon,
  race: RaceIcon,
  listen: ListenIcon,
  words: WordsIcon,
};

export function GameIcon({ id, className }: { id: GameId; className?: string }): ReactElement {
  const Icon = ICONS[id];
  return <Icon className={className} />;
}
