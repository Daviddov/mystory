/**
 * THE READ PATH for promoted spoken Levantine. One function, called once, from
 * getBook().
 *
 * `data/spoken-overlay.json` holds the rewrites a person has reviewed and
 * `npm run spoken:promote -- --write` has promoted (see
 * src/lib/spoken/overlay.ts for why they land in this project and not in
 * mystory's corpus). This merges them into the page rows on their way out of
 * Supabase, into `extra_translations` under the `ar-spoken` key — the channel
 * map.ts already knows — so from `toPage()` onwards a promoted variety is
 * indistinguishable from one the corpus came with, and nothing downstream of
 * `Page.translations` learns that an overlay exists.
 *
 * WHY AT THE ROW, NOT THE BOOK. The overlay is keyed by the page's own
 * `page_index`, which is what the pipeline recorded. `toPages()` re-numbers
 * `Page.index` by position after sorting, so the two agree only before that
 * happens. Merging here also means map.ts keeps its single responsibility for
 * the two storage shapes and needs no change at all.
 *
 * THE CORPUS WINS. A page that already carries `ar-spoken` upstream keeps it;
 * the overlay only fills pages that have none. It exists because the corpus
 * has no Levantine at all, and the day it gains some, upstream is the better
 * source — one direction, decided here, rather than a precedence surprise.
 *
 * SERVER ONLY (Node), read through `artifactPath`, memoized — the pattern of
 * src/lib/stories/load.ts and the four modules it follows, for the same
 * reasons, down to the Turbopack `instanceof URL` trap that rules out
 * `new URL(...)`. It is NOT `import`ed as a JSON module: a JSON import is a
 * build-time snapshot, so a promote would not reach a deployed app until the
 * next build, and plain Node refuses one without an import attribute, which
 * would make this module untestable outside a bundler.
 *
 * ONE THING A READER OF next.config.ts SHOULD KNOW: `ARTIFACTS` there lists
 * every file resolved this way so that output tracing cannot drop it. This
 * file is not in that list — `next.config.ts` was owned by somebody else while
 * this was written. Nothing breaks today (there is no `output: "standalone"`,
 * and the `process.cwd()` fallback is the project root in dev and in a normal
 * build), but `"./data/spoken-overlay.json"` belongs in that array before
 * anyone turns standalone output on, or a build will serve books with no
 * spoken variety and no error.
 *
 * A promote is picked up when the process next starts — or on the dev server's
 * next reload. The index is built once and not watched: re-reading a file per
 * request to catch an offline script's output would be the wrong trade.
 */
import "server-only";
import { readFileSync } from "node:fs";

import { artifactPath } from "@learn/lib/artifact-path";
import { overlayIndex, parseOverlay, SPOKEN_OVERLAY_PATH, type SpokenOverlayEntry } from "@learn/lib/spoken/overlay";

import type { BookRow, PageRow } from "./map";

const SPOKEN_KEY = "ar-spoken";

/** slug -> page_index -> entry, or an empty map when there is nothing promoted yet. */
function read(): Map<string, Map<number, SpokenOverlayEntry>> {
  const path = artifactPath(import.meta.url, `../../../${SPOKEN_OVERLAY_PATH}`, `learn/${SPOKEN_OVERLAY_PATH}`);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    // Absent is a legitimate state: nothing has been promoted. Unlike the
    // vocab and story artifacts this one is not a precondition for the app
    // running, so a missing file reads as "no spoken variety anywhere" rather
    // than throwing on the first book a learner opens.
    return new Map<string, Map<number, SpokenOverlayEntry>>();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    console.warn(`spoken overlay ${path} is not JSON (${(cause as Error).message}) — serving no spoken variety`);
    return new Map<string, Map<number, SpokenOverlayEntry>>();
  }

  const bySlug = new Map<string, Map<number, SpokenOverlayEntry>>();
  for (const entry of overlayIndex(parseOverlay(parsed, (line) => console.warn(line))).values()) {
    const pages = bySlug.get(entry.bookSlug) ?? new Map<number, SpokenOverlayEntry>();
    pages.set(entry.pageIndex, entry);
    bySlug.set(entry.bookSlug, pages);
  }
  return bySlug;
}

let index: Map<string, Map<number, SpokenOverlayEntry>> | undefined;

function overlay(): Map<string, Map<number, SpokenOverlayEntry>> {
  index ??= read();
  return index;
}

/** How many promoted pages this process is serving. Diagnostics only. */
export function spokenOverlaySize(): number {
  let total = 0;
  for (const pages of overlay().values()) total += pages.size;
  return total;
}

/**
 * `extra_translations` with the promoted variety added, or the column
 * untouched when the page already has one.
 *
 * A non-object column (null, or the array form some corpus pages use, which
 * map.ts ignores) becomes a fresh object: nothing readable is being dropped.
 */
function withSpoken(column: unknown, entry: SpokenOverlayEntry): unknown {
  const held = column && typeof column === "object" && !Array.isArray(column) ? (column as Record<string, unknown>) : {};
  if (held[SPOKEN_KEY]) return column;
  return {
    ...held,
    [SPOKEN_KEY]: entry.translit === undefined ? { text: entry.text } : { text: entry.text, translit: entry.translit },
  };
}

/**
 * A book row with its promoted pages filled in. The argument is returned
 * unchanged — same object, no copy — when this book has nothing promoted,
 * which is every book until somebody promotes one.
 */
export function withSpokenOverlay(row: BookRow): BookRow {
  const pages = overlay().get(row.slug);
  if (!pages || !row.pages || row.pages.length === 0) return row;
  const next: PageRow[] = row.pages.map((page) => {
    const entry = pages.get(page.page_index);
    if (!entry) return page;
    const extra = withSpoken(page.extra_translations, entry);
    return extra === page.extra_translations ? page : { ...page, extra_translations: extra };
  });
  return { ...row, pages: next };
}
