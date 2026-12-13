/**
 * Every URL this route builds, in one place, so a rename is one edit rather
 * than a grep. Pure strings, no imports — the same arrangement as
 * `src/components/lesson/routes.ts`.
 *
 * `/learn/learn/alphabet/<stage>` — the six stages are path segments and not
 * component state, so each one is a page a learner can land on, bookmark and
 * come back to, exactly as a lesson's stages are.
 */
export const ALPHABET_ROOT = "/learn/learn/alphabet";

export function alphabetStageHref(stageId: string): string {
  return `${ALPHABET_ROOT}/${encodeURIComponent(stageId)}`;
}
