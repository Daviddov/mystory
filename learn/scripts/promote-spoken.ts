/**
 * Promotes the reviewed spoken-Levantine rows out of the draft and into the
 * place the app reads them from. The last step of the pipeline, and the only
 * one that publishes anything.
 *
 *   npm run spoken:promote              # DRY RUN: says what it would do
 *   npm run spoken:promote -- --status  # where the review stands
 *   npm run spoken:promote -- --write   # actually promote
 *
 * WHERE IT WRITES, AND WHY NOT THE CORPUS
 * ---------------------------------------
 * Into `data/spoken-overlay.json`, in THIS project, which
 * `src/lib/data/spoken-overlay.ts` merges into each page row on the way out of
 * Supabase so that `src/lib/data/map.ts` keys it as
 * `Page.translations["ar-spoken"]` exactly as it keys a corpus-borne variety.
 *
 * The other candidate was `../mystory/data/books/<slug>/book.json`,
 * `pages[].extra_translations`, which is what this pipeline's own comments
 * assume — corpus.ts says "the promote step writes back into the same place",
 * and draft.ts says "promotion into `pages[].extraTranslations`". Both are
 * wrong, and for two independent reasons:
 *
 *  1. NOT OURS. That corpus belongs to mystory and is read-only to this
 *     project (docs/ARCHITECTURE.md; corpus.ts's own header says "nothing in
 *     this project ever writes under it"). Writing a generated variety into
 *     another project's source data was explicitly not authorised for this
 *     step, and nothing here does it.
 *  2. IT WOULD NOT REACH A LEARNER ANYWAY — the concrete reason, and it holds
 *     even with permission. The app does not read those files. `getBook()`
 *     selects `pages(...extra_translations)` from Supabase; the book.json
 *     tree is mystory's *import* source. Text promoted into it would sit
 *     there until somebody re-imported the corpus into that database, which
 *     is not a step anyone has scheduled. The overlay publishes the next time
 *     the server starts; the corpus route publishes never.
 *
 * I looked for a reason the overlay could not work and did not find one. The
 * one real cost is that a reviewed page now exists in two places (the overlay
 * and, eventually, upstream), so `src/lib/data/spoken-overlay.ts` settles the
 * precedence in one line and in one direction: an `ar-spoken` the corpus ever
 * grows wins, and the overlay only fills pages that have none.
 *
 * WHAT IT REFUSES
 * ---------------
 *  - A row with no tick. Contract rule 5, and the whole point of the draft.
 *  - A row whose `sourceHash` no longer matches the MSA on disk. The reviewer
 *    ticked a rewrite beside a particular فصحى sentence; if that sentence has
 *    changed, the tick does not describe what is there now, so the approval is
 *    revoked rather than carried forward. Refused, never promoted, and
 *    reported by slug and page so the row can be regenerated and re-read.
 *  - A row that no longer passes `validatePage`. Review is editing, and an
 *    edit arrives unchecked; the gate that let the row in runs again.
 *  - The whole file, if any row came from the stub provider.
 *
 * WHAT IT WILL NOT DO
 * -------------------
 * It never writes `data/spoken-draft.json`. Not a field, not a flag, not
 * `reviewed`, not even `translit` — which it computes and deliberately does
 * not store back. A script that can mark its own input reviewed is a pipeline
 * with no human check in it, and `reviewed` is the only one this one has.
 *
 * It never removes an overlay entry either. A promoted page whose source has
 * since changed is reported as orphaned; un-publishing text a reviewer
 * approved is their call, not a script's.
 *
 * IDEMPOTENCE. A second run re-derives the same entry from the same row, sees
 * it byte for byte in the overlay, and promotes nothing — and when there is
 * nothing to promote the file is not rewritten at all, so not even
 * `updatedAt` moves.
 *
 * Imports reach into the modules directly rather than through `@learn/lib/spoken`:
 * the barrel also exports the provider, which opens an API client this script
 * has no use for (and Node's strip-only TypeScript cannot parse it).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { corpusDir, readBooks } from "@learn/lib/spoken/corpus";
import { loadDraft } from "@learn/lib/spoken/draft";
import {
  emptyOverlay,
  mergeOverlay,
  overlayIndex,
  parseOverlay,
  SPOKEN_OVERLAY_PATH,
  type SpokenOverlayFile,
} from "@learn/lib/spoken/overlay";
import { planPromotion, type PromoteDecision, type PromotePlan } from "@learn/lib/spoken/promote";
import { sourceFingerprint } from "@learn/lib/spoken/prompt";
import { pageKey } from "@learn/lib/spoken/types";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const DEFAULT_DRAFT = join(ROOT, "data", "spoken-draft.json");
const DEFAULT_OVERLAY = join(ROOT, ...SPOKEN_OVERLAY_PATH.split("/"));

/** How many rows of a list to print before summarizing the rest. */
const LIST_LIMIT = 12;

interface Options {
  draft: string;
  overlay: string;
  write: boolean;
  status: boolean;
  all: boolean;
}

function parseArguments(argv: readonly string[]): Options {
  const options: Options = {
    draft: DEFAULT_DRAFT,
    overlay: DEFAULT_OVERLAY,
    write: false,
    status: false,
    all: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    switch (argument) {
      case "--write":
        options.write = true;
        break;
      case "--status":
        options.status = true;
        break;
      case "--all":
        options.all = true;
        break;
      case "--draft":
      case "--overlay": {
        const value = argv[index + 1];
        if (!value || value.startsWith("--")) {
          console.error(`${argument} needs a path`);
          process.exit(2);
        }
        if (argument === "--draft") options.draft = resolve(value);
        else options.overlay = resolve(value);
        index += 1;
        break;
      }
      case "--help":
      case "-h":
        console.log(
          [
            "promote reviewed spoken-Levantine rows into data/spoken-overlay.json",
            "",
            "  --status           counts only: reviewed, unreviewed, stale, already promoted",
            "  --write            actually promote (default is a dry run)",
            "  --all              list every row instead of the first few",
            "  --draft <file>     read another draft (for a trial run outside the repo)",
            "  --overlay <file>   write another overlay (same)",
            "",
            "This script never writes the draft and never sets `reviewed`.",
          ].join("\n"),
        );
        process.exit(0);
        break;
      default:
        console.error(`unknown argument: ${argument}`);
        process.exit(2);
    }
  }
  return options;
}

function show(path: string): string {
  const inside = relative(ROOT, path);
  return inside.startsWith("..") ? path : inside;
}

function loadOverlay(file: string): SpokenOverlayFile {
  if (!existsSync(file)) return emptyOverlay();
  try {
    return parseOverlay(JSON.parse(readFileSync(file, "utf8")) as unknown, (line) => console.warn(line));
  } catch (cause) {
    // Not recoverable the way a missing resume state is: an unreadable overlay
    // may be holding published text, and starting from empty here would quietly
    // unpublish every page in it.
    console.error(`overlay ${show(file)} is unreadable (${(cause as Error).message}) — refusing to overwrite it`);
    process.exit(1);
  }
}

/** Temp file then rename, like draft.ts: an interrupt cannot truncate published text. */
function saveOverlay(file: string, overlay: SpokenOverlayFile): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(overlay, null, 2)}\n`, "utf8");
  renameSync(temporary, file);
}

function listDecisions(decisions: readonly PromoteDecision[], all: boolean, line: (d: PromoteDecision) => string): void {
  const shown = all ? decisions : decisions.slice(0, LIST_LIMIT);
  for (const decision of shown) console.log(line(decision));
  if (shown.length < decisions.length) {
    console.log(`  … and ${decisions.length - shown.length} more (--all to list them)`);
  }
}

function transliterationRate(plan: PromotePlan): { with_: number; without: number; total: number } {
  const candidates = [...plan.promote, ...plan.unchanged];
  const with_ = candidates.filter((decision) => decision.entry?.translit !== undefined).length;
  return { with_, without: candidates.length - with_, total: candidates.length };
}

function percent(part: number, whole: number): string {
  return whole === 0 ? "n/a" : `${((part / whole) * 100).toFixed(1)}%`;
}

function main(): void {
  const options = parseArguments(process.argv.slice(2));

  if (!existsSync(options.draft)) {
    console.error(`no draft at ${show(options.draft)} — run \`npm run spoken:merge\` first`);
    process.exit(1);
  }
  const draft = loadDraft(options.draft, (line) => console.warn(line));

  // types.ts: "A promote step must refuse the whole file on that alone."
  if (draft.containsStub) {
    console.error(
      `${show(options.draft)} contains stub-provider rows: the file is a dry run, not text. ` +
        "Nothing is promotable until it is regenerated with a real provider.",
    );
    process.exit(1);
  }

  const slugs = [...new Set(draft.rows.map((row) => row.bookSlug))].sort();
  const corpus = corpusDir(ROOT);
  const { books, missing } = readBooks(corpus, slugs);
  const onDisk = new Map<string, string>();
  for (const book of books) {
    for (const page of book.pages) onDisk.set(pageKey(book.slug, page.index), sourceFingerprint(page.ar));
  }

  const overlayFile = loadOverlay(options.overlay);
  const existing = overlayIndex(overlayFile);
  const now = new Date().toISOString();

  const plan = planPromotion({
    rows: draft.rows,
    sourceHashOf: (slug, index) => onDisk.get(pageKey(slug, index)),
    existing,
    now,
  });

  const reviewed = draft.rows.filter((row) => row.reviewed).length;
  const header = options.status ? "status" : options.write ? "WRITE" : "DRY RUN (nothing is written; add --write)";
  console.log(`spoken promote — ${header}\n`);
  console.log(`draft    ${show(options.draft)} — ${draft.rows.length} rows, ${slugs.length} books`);
  console.log(`corpus   ${show(corpus)} — ${books.length}/${slugs.length} of the draft's books found`);
  if (missing.length > 0) console.log(`         missing: ${missing.join(", ")}`);
  console.log(`overlay  ${show(options.overlay)} — ${overlayFile.entries.length} entries already promoted\n`);

  if (options.status) {
    const staleEntries = plan.orphaned.length;
    console.log(`reviewed              ${String(reviewed).padStart(5)}`);
    console.log(`  ready to promote    ${String(plan.promote.length).padStart(5)}`);
    console.log(`  already promoted    ${String(plan.unchanged.length).padStart(5)}`);
    console.log(`  stale, refused      ${String(plan.staleReviewed.length).padStart(5)}`);
    console.log(`  refused by the gate ${String(plan.refused.length).padStart(5)}`);
    console.log(`unreviewed            ${String(plan.unreviewed.length).padStart(5)}`);
    console.log(`stale, any row        ${String(plan.stale.length).padStart(5)}`);
    console.log(`\noverlay entries       ${String(overlayFile.entries.length).padStart(5)}`);
    console.log(`  now orphaned        ${String(staleEntries).padStart(5)}`);
    const rate = transliterationRate(plan);
    console.log(
      `\ntransliteration       ${String(rate.with_).padStart(5)} of ${rate.total} reviewed-and-fresh rows convert whole (${percent(rate.with_, rate.total)})`,
    );
    console.log(
      `\n${plan.promote.length === 0 ? "Nothing is waiting to be promoted." : `${plan.promote.length} row(s) are waiting: run \`npm run spoken:promote\` to see them.`}`,
    );
    return;
  }

  if (plan.promote.length === 0) {
    console.log("nothing to promote.\n");
  } else {
    console.log(`${options.write ? "promoting" : "would promote"} ${plan.promote.length} of ${draft.rows.length} rows:\n`);
    listDecisions(plan.promote, options.all, (decision) => {
      const entry = decision.entry;
      const lines = [`  ${decision.key}${decision.replaces === true ? "  (replaces a promoted entry)" : ""}`];
      lines.push(`    spoken    ${entry?.text ?? ""}`);
      if (entry?.translit !== undefined) lines.push(`    translit  ${entry.translit}`);
      else lines.push(`    translit  ABSENT — needs vowels: ${(decision.needsVowels ?? []).join("; ")}`);
      for (const warning of decision.warnings) lines.push(`    warning   ${warning}`);
      return lines.join("\n");
    });
    console.log("");
  }

  const rate = transliterationRate(plan);
  console.log(
    `transliteration   ${rate.with_}/${rate.total} promotable rows convert whole (${percent(rate.with_, rate.total)}); ` +
      `${rate.without} would be stored with no transliteration rather than a guessed one`,
  );

  console.log("\nnot promoted:");
  console.log(`  unreviewed          ${String(plan.unreviewed.length).padStart(4)}  no tick yet — contract rule 5`);
  console.log(`  already promoted    ${String(plan.unchanged.length).padStart(4)}  identical entry already in the overlay`);
  console.log(`  stale, reviewed     ${String(plan.staleReviewed.length).padStart(4)}  the MSA changed under the review`);
  console.log(`  stale, unreviewed   ${String(plan.stale.length - plan.staleReviewed.length).padStart(4)}  regenerate before reviewing`);
  console.log(`  refused by the gate ${String(plan.refused.length).padStart(4)}  validatePage says no`);

  if (plan.staleReviewed.length > 0) {
    console.log("\nSTALE REVIEWS — ticked, but the MSA on disk has changed. Not promoted:");
    listDecisions(plan.staleReviewed, options.all, (d) => `  ${d.key}: ${d.reason ?? ""}`);
  }
  if (plan.refused.length > 0) {
    console.log("\nREFUSED:");
    listDecisions(plan.refused, options.all, (d) => `  ${d.key}: ${d.reason ?? ""}`);
  }
  if (plan.orphaned.length > 0) {
    console.log("\nALREADY-PROMOTED ENTRIES WHOSE SOURCE MOVED (left in place — un-publishing is yours to decide):");
    for (const entry of plan.orphaned.slice(0, LIST_LIMIT)) console.log(`  ${entry.key}: ${entry.reason}`);
    if (plan.orphaned.length > LIST_LIMIT) console.log(`  … and ${plan.orphaned.length - LIST_LIMIT} more`);
  }

  if (!options.write) {
    console.log(`\nDRY RUN: ${show(options.overlay)} is unchanged. Re-run with --write to promote.`);
  } else if (plan.promote.length === 0) {
    console.log(`\n${show(options.overlay)} left exactly as it was — not even updatedAt moved.`);
  } else {
    const entries = plan.promote.flatMap((decision) => (decision.entry ? [decision.entry] : []));
    const next = mergeOverlay(overlayFile, entries, now);
    saveOverlay(options.overlay, next);
    console.log(
      `\nwrote ${entries.length} entr${entries.length === 1 ? "y" : "ies"} -> ${show(options.overlay)} ` +
        `(${next.entries.length} promoted in all). The app serves them from the next server start — ` +
        "src/lib/data/spoken-overlay.ts reads this file once per process.",
    );
  }

  console.log(
    `\n${show(options.draft)} was not modified: \`reviewed\` is a person's to set, and this script only reads it.`,
  );
}

main();
