/**
 * The list of games: one card each, with a name, a line and an icon.
 *
 * A card is either a link or it is not. Where the data a game needs is not
 * there, the card says which data in one sentence and has no action at all —
 * no greyed-out button, no "coming soon" that opens an empty screen. That is
 * the whole reason `GameStatus` carries its reason as text.
 *
 * Server component: no state, no effects.
 */
import Link from "next/link";
import type { LanguageCode } from "@learn/lib/lang";
import learn from "@learn/components/learn/learn.module.css";
import styles from "./games.module.css";
import { gameLabelsFor } from "./labels";
import { GameIcon } from "./icons";
import type { GameEntry } from "./types";

export default function GameList({
  entries,
  uiLanguage,
}: {
  entries: readonly GameEntry[];
  uiLanguage: LanguageCode;
}) {
  const labels = gameLabelsFor(uiLanguage);
  const live = entries.filter((entry) => entry.status.live);
  const waiting = entries.filter((entry) => !entry.status.live);

  return (
    <>
      <ul className={learn.grid}>
        {live.map((entry) => (
          <GameCard key={entry.id} entry={entry} uiLanguage={uiLanguage} />
        ))}
      </ul>

      {waiting.length > 0 && (
        <section className={learn.section} aria-labelledby="games-waiting">
          <h2 className={learn.sectionHead} id="games-waiting">
            {labels.waitingHead}
            <span className={learn.sectionCount}>({waiting.length})</span>
          </h2>
          <p className={learn.sectionLede}>{labels.waitingLede}</p>
          <ul className={learn.grid}>
            {waiting.map((entry) => (
              <GameCard key={entry.id} entry={entry} uiLanguage={uiLanguage} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function GameCard({ entry, uiLanguage }: { entry: GameEntry; uiLanguage: LanguageCode }) {
  const labels = gameLabelsFor(uiLanguage);
  const live = entry.status.live;

  return (
    <li className={live ? learn.card : `${learn.card} ${styles.cardWaiting}`}>
      <GameIcon id={entry.id} className={styles.cardIcon} />
      <h3 className={learn.cardTitle}>{entry.name}</h3>
      <p className={learn.cardBody}>{entry.line}</p>

      {entry.status.live && entry.status.note && (
        <p className={learn.note}>{entry.status.note}</p>
      )}

      {live ? (
        <div className={learn.cardActions}>
          <Link className={learn.buttonPrimary} href={entry.href}>
            {labels.play}
            <span className={learn.srOnly}>{labels.playOn(entry.name)}</span>
          </Link>
        </div>
      ) : (
        <p className={styles.waitingReason}>{entry.status.waiting.reason}</p>
      )}
    </li>
  );
}
