/**
 * The curated seed lists, one module per language, gathered here.
 *
 * Pure: no corpus, no `node:fs`. The build script reads these and the corpus;
 * nothing at request time needs them, because the result is in ../data.
 */
import type { LanguageCode } from "@learn/lib/lang";

import { AR_SEEDS } from "./ar";
import { EN_SEEDS } from "./en";
import { HE_SEEDS } from "./he";
import type { SeedSet } from "./set";

export type { SeedSet } from "./set";

export const SEEDS: Readonly<Record<LanguageCode, SeedSet>> = {
  he: HE_SEEDS,
  ar: AR_SEEDS,
  en: EN_SEEDS,
};

export function seedsFor(language: LanguageCode): SeedSet {
  return SEEDS[language];
}
