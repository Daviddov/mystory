// One-off: narrate one language version of a LIVE Supabase book from one whole-book WAV (made in AI Studio
// with .claude/skills/ai-picture-book/scripts/aistudio-book-driver.js). Cuts it into pages at the pauses,
// converts each page to mp3, estimates the word timings and stores both on the page's version.
// Hebrew pages and audio are untouched.
//   npx tsx --env-file=.env.supabase scripts/_push-language-audio.ts <book id> <language> <book.wav> [--dry]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { splitWords } from "../src/lib/hebrew";
import { createSupabaseMediaStore } from "../src/lib/media/supabase";
import { bookMediaPath } from "../src/lib/media/url";
import { detectSpeech, estimateWordTimings } from "../src/lib/reader/estimate-timings";
import { createSupabaseRepository } from "../src/lib/repo/supabase";
import { pageVersion, withPageVersion, type BookLanguage, type PageTranslation } from "../src/lib/types";

const RATE = 16000;
const [id, language, wav, dry] = process.argv.slice(2) as [string, BookLanguage, string, string | undefined];

const ffmpeg = (args: string[]): Buffer => execFileSync("ffmpeg", ["-v", "error", ...args], { maxBuffer: 1 << 30 });
const floats = (raw: Buffer): Float32Array => new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));

(async () => {
  const repo = await createSupabaseRepository();
  const book = await repo.getBookById(id);
  if (!book) throw new Error("no book " + id);
  const texts = book.pages.map((page) => pageVersion(book, page, language)?.text ?? "");
  const counts = texts.map((t) => splitWords(t).length);
  if (counts.some((c) => c === 0)) throw new Error("a page has no " + language + " text; push the text first");

  const all = floats(ffmpeg(["-i", wav, "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"]));
  const duration = all.length / RATE;
  const timings = estimateWordTimings(texts.join("\n"), detectSpeech(all, RATE), duration);
  if (timings.length !== counts.reduce((a, b) => a + b, 0)) throw new Error("word count mismatch between text and timings");
  const cuts = [0];
  let at = 0;
  for (let i = 1; i < texts.length; i++) {
    at += counts[i - 1];
    const gap = timings[at].start - timings[at - 1].end;
    cuts.push((timings[at - 1].end + timings[at].start) / 2);
    console.log(`page ${i + 1}: pause before ${gap.toFixed(2)}s${gap < 0.15 ? "  <-- no clear pause, check the cut" : ""}`);
  }
  cuts.push(duration);

  const media = dry ? undefined : await createSupabaseMediaStore();
  const pages = [];
  for (const [i, page] of book.pages.entries()) {
    const cut = ["-i", wav, "-ss", cuts[i].toFixed(3), "-to", cuts[i + 1].toFixed(3), "-ac", "1"];
    const mp3 = ffmpeg([...cut, "-codec:a", "libmp3lame", "-b:a", "96k", "-f", "mp3", "-"]);
    const samples = floats(ffmpeg([...cut, "-f", "f32le", "-ar", String(RATE), "-"]));
    const wordTimings = estimateWordTimings(texts[i], detectSpeech(samples, RATE), samples.length / RATE);
    const n = String(i + 1).padStart(2, "0");
    const audioPath = bookMediaPath(book.id, `narration-${language}-${n}-${createHash("sha256").update(mp3).digest("hex").slice(0, 10)}.mp3`);
    console.log(`page ${n}: ${(samples.length / RATE).toFixed(1)}s -> ${audioPath}`);
    if (media) await media.put(audioPath, new Uint8Array(mp3), "audio/mpeg");
    const next: PageTranslation = { text: texts[i], audio: audioPath, wordTimings, audioSource: "recorded" };
    pages.push(withPageVersion(book, page, language, next));
  }
  if (dry) return console.log("dry run: nothing stored");
  await repo.replacePages(book.id, pages);
  const after = await repo.getBookById(book.id);
  console.log(`${language} audio on ${after?.pages.filter((p) => pageVersion(after, p, language)?.audio).length} pages; Hebrew audio kept on ${after?.pages.filter((p) => p.audio).length}`);
})();
