/**
 * Copies every media file from Supabase Storage (buckets book-images,
 * book-audio, book-files) into the R2 bucket, under the same media path.
 * Run once when moving media to R2 (2026-12-14); safe to run again: a file
 * already in R2 with the same size is skipped, so an interrupted copy resumes.
 * Nothing is deleted from Supabase unless --delete-from-supabase is given:
 * then, instead of copying, every Supabase file whose R2 copy exists with the
 * same size is removed from Supabase Storage (to free the Supabase quota).
 * A file without an identical R2 copy is kept and listed.
 *
 *   npx tsx --env-file=.env.supabase scripts/migrate-media-to-r2.ts [--dry-run]
 *   npx tsx --env-file=.env.supabase scripts/migrate-media-to-r2.ts --delete-from-supabase [--dry-run]
 *
 * Needs the Supabase variables and the four R2_* variables in .env.supabase.
 */
import { supabaseConfig } from "../src/lib/config";
import { R2MediaStore, r2Config } from "../src/lib/media/r2";
import { AUDIO_BUCKET, FILE_BUCKET, IMAGE_BUCKET } from "../src/lib/media/supabase";
import { contentTypeForPath } from "../src/lib/media/url";
import { getSupabaseAdmin } from "../src/lib/repo/supabase";

const BUCKETS = [IMAGE_BUCKET, AUDIO_BUCKET, FILE_BUCKET];
const CONCURRENCY = 6;
const dryRun = process.argv.includes("--dry-run");
const deleteFromSupabase = process.argv.includes("--delete-from-supabase");

interface Entry {
  bucket: string;
  path: string;
  size: number;
}

async function main() {
  const r2 = r2Config();
  if (!r2) throw new Error("Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.");
  if (!supabaseConfig()) throw new Error("Supabase is not configured.");
  const db = getSupabaseAdmin();
  const target = new R2MediaStore(r2);

  async function listFolder(bucket: string, folder: string): Promise<Entry[]> {
    const found: Entry[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.storage
        .from(bucket)
        .list(folder, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`list ${bucket}/${folder}: ${error.message}`);
      for (const item of data) {
        const path = folder ? `${folder}/${item.name}` : item.name;
        if (item.id === null) found.push(...(await listFolder(bucket, path)));
        else found.push({ bucket, path, size: Number((item.metadata as { size?: number } | null)?.size ?? 0) });
      }
      if (data.length < 1000) break;
    }
    return found;
  }

  const entries: Entry[] = [];
  for (const bucket of BUCKETS) {
    const list = await listFolder(bucket, "");
    console.log(`${bucket}: ${list.length} files, ${(list.reduce((sum, e) => sum + e.size, 0) / 1e6).toFixed(0)} MB`);
    entries.push(...list);
  }

  if (deleteFromSupabase) {
    const verified: Entry[] = [];
    const kept: string[] = [];
    const queue = [...entries];
    await Promise.all(
      Array.from({ length: 16 }, async () => {
        for (let entry = queue.shift(); entry; entry = queue.shift()) {
          let size = await target.size(entry.path).catch(() => null);
          // R2 sends no Content-Length on HEAD for some types (svg): measure the body instead.
          if (size === 0 && entry.size > 0) size = (await target.get(entry.path).catch(() => null))?.size ?? null;
          if (size !== null && size === entry.size) verified.push(entry);
          else kept.push(`${entry.bucket}/${entry.path} (Supabase ${entry.size} B, R2 ${size ?? "missing"})`);
        }
      }),
    );
    console.log(`${verified.length} files have an identical copy in R2; ${kept.length} do not and are kept.`);
    for (const line of kept.slice(0, 20)) console.log("  kept " + line);
    if (dryRun) return;
    let removed = 0;
    for (const bucket of BUCKETS) {
      const paths = verified.filter((e) => e.bucket === bucket).map((e) => e.path);
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) throw new Error(`remove from ${bucket}: ${error.message}`);
        removed += Math.min(100, paths.length - i);
      }
      console.log(`  ${bucket}: removed ${paths.length}`);
    }
    console.log(`Removed ${removed} files from Supabase Storage.`);
    return;
  }

  // What R2 already holds, by top folder, so a second run skips copied files.
  const existing = new Map<string, number>();
  for (const top of new Set(entries.map((e) => e.path.split("/")[0]))) {
    for (const key of await target.list(top).catch(() => [] as string[])) existing.set(key, -1);
  }
  const todo = entries.filter((e) => !existing.has(e.path));
  console.log(`${entries.length} files in Supabase, ${existing.size} already in R2, ${todo.length} to copy.`);
  if (dryRun) return;

  let done = 0;
  let bytes = 0;
  const failed: string[] = [];
  async function copy(entry: Entry) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const { data, error } = await db.storage.from(entry.bucket).download(entry.path);
        if (error) throw new Error(error.message);
        const body = new Uint8Array(await data.arrayBuffer());
        await target.put(entry.path, body, data.type || contentTypeForPath(entry.path));
        bytes += body.byteLength;
        return;
      } catch (error) {
        if (attempt === 3) {
          failed.push(`${entry.bucket}/${entry.path}: ${(error as Error).message}`);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  }
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        await copy(entry);
        done++;
        if (done % 200 === 0 || done === todo.length) {
          console.log(`  ${done}/${todo.length} (${(bytes / 1e6).toFixed(0)} MB)`);
        }
      }
    }),
  );
  console.log(`Copied ${todo.length - failed.length} files, ${(bytes / 1e6).toFixed(0)} MB.`);
  if (failed.length) {
    console.log(`${failed.length} failed (run again to retry):`);
    for (const line of failed.slice(0, 20)) console.log("  " + line);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
