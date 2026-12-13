/**
 * Where a prebuilt JSON artifact actually sits on disk, as a plain string.
 *
 * WHY THIS IS NOT ONE LINE. The obvious spelling —
 * `readFileSync(new URL("./data/x.json", import.meta.url))` — throws under
 * Turbopack with a message that reads like nonsense:
 *
 *   The "path" argument must be of type string or an instance of URL.
 *   Received an instance of URL
 *
 * Node checks `instanceof URL`, and the bundler's `URL` comes from a different
 * realm, so a genuine URL fails the check. `fileURLToPath` rejects it for the
 * same reason. The fix is to let no object cross that boundary: `.href` is a
 * plain string, and a string has no realm.
 *
 * The cwd fallback is there because `import.meta.url` can point into build
 * output where the artifact was never copied. `process.cwd()` is the project
 * root in dev and the app root in a standalone build, which is also what
 * `outputFileTracingIncludes` in next.config.ts resolves against.
 *
 * Server only — every caller already is.
 */
import "server-only";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @param moduleUrl the calling module's `import.meta.url`
 * @param relative  the artifact, relative to that module, e.g. "./data/x.json"
 * @param fromRoot  the same artifact, relative to the project root
 */
export function artifactPath(moduleUrl: string, relative: string, fromRoot: string): string {
  // .href, never the URL object: see the note above.
  try {
    const beside = fileURLToPath(new URL(relative, moduleUrl).href);
    if (existsSync(beside)) return beside;
  } catch {
    // A bundler may rewrite import.meta.url to something that is not a file
    // URL at all. That is not an error here; it just means use the root.
  }
  // `turbopackIgnore` because `fromRoot` is not statically analysable, and
  // `next build` warns that this one call "causes tracing of the whole
  // project" — every source file and the whole public folder shipped as part
  // of the server bundle. The artifacts this function resolves are named
  // explicitly in `outputFileTracingIncludes` (see next.config.ts), so opting
  // out here loses nothing and keeps the output the size it should be.
  return join(/* turbopackIgnore: true */ process.cwd(), fromRoot);
}
