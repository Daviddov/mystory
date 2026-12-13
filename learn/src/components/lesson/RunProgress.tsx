/**
 * Where the learner is inside a stage: "3/6" and a bar that fills.
 *
 * The text stays (it is the `role="status"` a screen reader announces); the bar
 * is decoration that says the same thing at a glance, so it is aria-hidden.
 * It replaces a lone grey "1/6" that was easy to miss above a large card.
 */
import styles from "./lesson.module.css";

export default function RunProgress({ text, at, total }: { text: string; at: number; total: number }) {
  const share = total > 0 ? Math.min(1, Math.max(0, at / total)) : 0;
  return (
    <div className={styles.run}>
      <div className={styles.runBar} aria-hidden="true">
        <span className={styles.runFill} style={{ inlineSize: `${share * 100}%` }} />
      </div>
      <p className={styles.runText} role="status">
        {text}
      </p>
    </div>
  );
}
