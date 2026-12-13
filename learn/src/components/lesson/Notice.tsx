/**
 * The honest empty states, in the learner's language.
 *
 * Every one of these is a screen that cannot show what it was asked for, and
 * each says which of the reasons it is: there is no content module wired in,
 * this lesson does not exist, or this stage has no words. They are separate
 * messages on purpose — "nothing here" would send whoever reads it next looking
 * in the wrong place.
 */
import Link from "next/link";
import { rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "./labels";
import { LESSON_ROOT } from "./routes";

export interface NoticeProps {
  uiLanguage: LanguageCode;
  kind: "no-source" | "missing";
  /** Shown instead of the link back to /lesson when given. */
  backHref?: string;
}

export default function Notice({ uiLanguage, kind, backHref }: NoticeProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);
  return (
    <section className={learnStyles.empty} dir={ui.dir} lang={ui.code}>
      <h1 className={learnStyles.h1}>{labels.lessons}</h1>
      <p>{kind === "no-source" ? labels.noLessons : labels.notFound}</p>
      <p>
        <Link className={learnStyles.link} href={backHref ?? LESSON_ROOT}>
          {backHref ? labels.backToLesson : labels.lessons}
        </Link>
      </p>
    </section>
  );
}
