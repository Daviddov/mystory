// One-off: delete the draft books in a list (locally and on Supabase, with their media) and add
// them to the import exclusion lists so a catalogue re-import does not bring them back.
//   npx tsx --env-file=.env.supabase scripts/_delete-drafts.ts <slugs.json> <reason> [--apply]
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "../src/lib/config";
import { LocalMediaStore } from "../src/lib/media/local";
import { createSupabaseMediaStore } from "../src/lib/media/supabase";
import { LocalRepository } from "../src/lib/repo/local";
import { getSupabaseAdmin } from "../src/lib/repo/supabase";

const [listFile, reason] = process.argv.slice(2);
const apply = process.argv.includes("--apply");
const today = new Date().toLocaleDateString("sv-SE");

(async () => {
  const slugs: string[] = JSON.parse(fs.readFileSync(listFile, "utf8"));
  const local = new LocalRepository(dataDir());
  const localMedia = new LocalMediaStore(dataDir());
  const db = getSupabaseAdmin();
  const remoteMedia = await createSupabaseMediaStore();
  const swFile = path.join(__dirname, "storyweaver-excluded.json");
  const otherFile = path.join(__dirname, "import-excluded.json");
  const sw = JSON.parse(fs.readFileSync(swFile, "utf8"));
  const other = JSON.parse(fs.readFileSync(otherFile, "utf8"));
  const counts = { local: 0, remote: 0, remoteMissing: 0 };

  for (const slug of slugs) {
    const book = await local.getBookBySlug(slug);
    if (!book) { console.log("no local book", slug); continue; }
    if (book.status !== "draft") { console.log("SKIP not a draft", slug, book.status); continue; }
    const { data: row, error } = await db.from("books").select("id,status").eq("id", book.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (row && row.status === "published") { console.log("SKIP published on Supabase", book.id); continue; }
    console.log(apply ? "delete" : "would delete", book.id, row ? `(supabase: ${row.status})` : "(not on supabase)");
    if (!apply) continue;

    if (row) {
      const { error: delError } = await db.from("books").delete().eq("id", book.id);
      if (delError) throw new Error(delError.message);
      await remoteMedia.deletePrefix(`books/${book.id}`);
      counts.remote++;
    } else counts.remoteMissing++;
    await local.deleteBook(book.id);
    await localMedia.deletePrefix(`books/${book.id}`);
    counts.local++;

    const entry = { title: book.title, reason, removed: today };
    const sw_ = /^storyweaver-(\d+)/.exec(book.id);
    if (sw_) sw[`storyweaver-${sw_[1]}`] = entry;
    else if (book.origin === "import") other[book.id] = entry;
  }
  if (apply) {
    fs.writeFileSync(swFile, JSON.stringify(sw, null, 2) + "\n");
    fs.writeFileSync(otherFile, JSON.stringify(other, null, 2) + "\n");
  }
  console.log(counts);
})().catch((err) => { console.error(err); process.exit(1); });
