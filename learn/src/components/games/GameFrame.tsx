/**
 * The frame every game screen shares: its name, its one line, and — when the
 * data it needs is not there — the reason, in place of the game.
 *
 * Having one frame is what keeps the list and the game itself from drifting
 * apart: both read the same `GameStatus`, so a card that says a game is
 * playable cannot open a screen that is not, and a game that is waiting says
 * the same sentence in both places.
 *
 * Every word of it is in the learner's own language (`uiLanguage`), the
 * waiting reason included: a reason a learner cannot read is the same as no
 * reason at all.
 *
 * Server component.
 */
import type { ReactNode } from "react";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import { gameLabelsFor } from "./labels";
import { GameIcon } from "./icons";
import type { GameId, GameStatus } from "./types";

export default function GameFrame({
  id,
  status,
  uiLanguage,
  children,
}: {
  id: GameId;
  status: GameStatus;
  uiLanguage: LanguageCode;
  children?: ReactNode;
}) {
  const labels = gameLabelsFor(uiLanguage);
  const ui = rulesFor(uiLanguage);

  return (
    <div dir={ui.dir} lang={ui.code}>
      <header className={learn.header}>
        <GameIcon id={id} className={styles.cardIcon} />
        <h1 className={learn.h1}>{labels.name[id]}</h1>
        <p className={learn.lede}>{labels.line[id]}</p>
      </header>

      {status.live ? (
        <>
          {status.note && <p className={learn.note}>{status.note}</p>}
          {children}
        </>
      ) : (
        <section className={learn.empty} aria-label={labels.waitingFrameLabel}>
          <p>{status.waiting.reason}</p>
          <p>{labels.waitingFrameNote}</p>
        </section>
      )}
    </div>
  );
}
