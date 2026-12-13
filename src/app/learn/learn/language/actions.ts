"use server";

/**
 * Saving the two language choices.
 *
 * It creates the learner if there is not one yet, which is what makes this the
 * FIRST screen rather than a settings page: a visitor with no cookie can choose
 * a language and start learning without taking a 40-item placement test first.
 * Placement is about which BOOKS are readable; it has nothing to say about
 * which language the learner wants, and making it the gate meant nobody could
 * reach a lesson without it.
 *
 * `helpLanguage` is DERIVED and not asked. It is a different field with a
 * different job — which parallel text to show beside a story, as a key into
 * `Page.translations` — and it cannot be `"he"`, because the corpus is Hebrew
 * books with translations hanging off them. So: the language being learned
 * when that is one of the two it can express, and otherwise the interface
 * language. A learner reading Hebrew books with Arabic help and a learner
 * learning Arabic want the same parallel text, which is why this is derivable
 * at all.
 */
import { cookies } from "next/headers";
import { LEARNER_COOKIE, currentLearnerId, getCurrentLearner, newLearnerId, upsertLearner } from "@learn/lib/data";
import { isLanguageCode } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { hasLessons } from "@learn/lib/lessons";
import type { BookLanguage, Learner } from "@learn/lib/types";
import { LESSON_ROOT } from "@learn/components/lesson/routes";

export interface LanguageChoice {
  uiLanguage: LanguageCode;
  learning: LanguageCode;
}

/**
 * `BookLanguage` and `LanguageCode` are the same three values declared twice —
 * `src/lib/types.ts` says so and says why (the registry holds RegExps, which
 * must not cross the server boundary). This is the one function that has to
 * cross between them, so the narrowing happens here and nowhere else.
 */
function asBookLanguage(code: LanguageCode): BookLanguage {
  return code;
}

function helpLanguageFor(choice: LanguageChoice): Learner["helpLanguage"] {
  if (choice.learning === "ar" || choice.learning === "en") return choice.learning;
  if (choice.uiLanguage === "ar" || choice.uiLanguage === "en") return choice.uiLanguage;
  // Both sides are Hebrew, which the chooser cannot produce; "en" is the
  // widest parallel channel in the corpus (223 books) and nothing reads it
  // until the learner opens a book.
  return "en";
}

export async function saveLanguages(choice: LanguageChoice): Promise<string> {
  if (!isLanguageCode(choice.uiLanguage) || !isLanguageCode(choice.learning)) {
    throw new Error("[language] both languages must be codes src/lib/lang knows.");
  }
  if (choice.uiLanguage === choice.learning) {
    throw new Error("[language] the interface language and the language being learned must differ.");
  }
  // The chooser only offers pairings with content; a request for one without it
  // is a caller bug and must not be written, because it would leave the learner
  // on a lesson list that is honestly but permanently empty.
  if (!hasLessons(choice.learning, choice.uiLanguage)) {
    throw new Error(
      `[language] nothing to teach for ${choice.learning} with ${choice.uiLanguage} help.`,
    );
  }

  const existing = await getCurrentLearner();
  const id = existing?.id ?? (await currentLearnerId()) ?? newLearnerId();

  const learner: Learner = {
    id,
    // Kept from the learner where they have one: the chooser is about
    // languages and must not reset a level placement worked out.
    nikudLevel: existing?.nikudLevel ?? "full",
    uiLanguage: asBookLanguage(choice.uiLanguage),
    learning: asBookLanguage(choice.learning),
    helpLanguage: helpLanguageFor(choice),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };

  await upsertLearner(learner);

  const jar = await cookies();
  jar.set(LEARNER_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  // Straight to the lessons: the point of choosing a language is to learn
  // words in it, and the shelf needs placement before it can say anything.
  //
  // Returned, not redirected. `redirect()` works by throwing, and the caller
  // is a client component that awaits this inside a try/catch — so the
  // redirect was caught as a failure and the learner was told "we could not
  // save" after a save that had already succeeded, cookie and all. Handing
  // the path back lets the client navigate normally and keeps the catch for
  // real errors, which is what it is for.
  return LESSON_ROOT;
}
