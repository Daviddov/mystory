/**
 * Cuts one generated clip into one audio file per word, and records where
 * each word now lives.
 *
 * `npm run narration:split -- ar-001`      one batch
 * `npm run narration:split -- ar`          every batch of a language
 *
 * THE SAFETY PROPERTY, and the reason this is a script and not a hand job:
 * a clip is a list of words read in a known order, so the nth stretch of
 * speech is the nth word — PROVIDED the number of stretches equals the number
 * of words. If it does not, the mapping is unknowable and every word after the
 * discrepancy would be filed under the wrong spelling, which is the worst
 * failure this product can have: a learner hears one word and memorizes it as
 * another. So a clip that does not split into exactly as many segments as it
 * has words is REFUSED, loudly, and nothing is written. Regenerate it, or
 * shrink the batch.
 *
 * Silence is found by ffmpeg rather than by a threshold of my own: the clip is
 * synthetic, the gaps are deliberate, and `silencedetect` is the tool that
 * already knows how to ignore a breath.
 *
 * OUTPUT. `public/audio/<language>/<batch>-<nn>.mp3`, one word each, mono and
 * small, plus an entry in `src/lib/pronounce/data/<language>.json` keyed by the
 * word exactly as the lesson holds it. No `start`/`end`: the file IS the word,
 * which is the shape `/api/say` and `AudioButton` already handle.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Below this, for at least GAP seconds, counts as a gap between words. */
const NOISE_DB = -40;
const GAP_SECONDS = 0.28;
/** Kept either side of a word so no consonant is clipped. */
const PAD_SECONDS = 0.08;
/** Speech shorter than this is a click or a breath, not a word. */
const MIN_WORD_SECONDS = 0.12;

const ROOT = process.cwd();
const INCOMING = path.join(ROOT, "data", "narration", "incoming");
const DICT_DIR = path.join(ROOT, "src", "lib", "pronounce", "data");

interface Batch {
  batch: string;
  words: string[];
}

interface Segment {
  start: number;
  end: number;
}

function duration(file: string): number {
  const probe = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  );
  if (probe.status !== 0) return Number.NaN;
  return Number.parseFloat((probe.stdout ?? "").trim());
}

/** The stretches of sound, from the stretches of silence ffmpeg reports. */
function speechSegments(file: string): Segment[] {
  // silencedetect reports on STDERR, with the rest of ffmpeg's log, so the
  // pipe that matters is stderr and not stdout -- which carries nothing here.
  const run = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", file, "-af",
     `silencedetect=noise=${NOISE_DB}dB:d=${GAP_SECONDS}`, "-f", "null", "-"],
    { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  );
  const log = run.stderr ?? "";
  if (run.status !== 0) throw new Error(`ffmpeg failed on ${file}:\n${log.slice(-800)}`);

  const silences: Segment[] = [];
  let open: number | undefined;
  for (const line of log.split("\n")) {
    const start = /silence_start:\s*(-?[\d.]+)/.exec(line);
    if (start) open = Math.max(0, Number.parseFloat(start[1]));
    const end = /silence_end:\s*([\d.]+)/.exec(line);
    if (end && open !== undefined) {
      silences.push({ start: open, end: Number.parseFloat(end[1]) });
      open = undefined;
    }
  }
  const total = duration(file);
  if (open !== undefined) silences.push({ start: open, end: total });

  const speech: Segment[] = [];
  let cursor = 0;
  for (const silence of silences) {
    if (silence.start - cursor >= MIN_WORD_SECONDS) {
      speech.push({ start: cursor, end: silence.start });
    }
    cursor = silence.end;
  }
  if (total - cursor >= MIN_WORD_SECONDS) speech.push({ start: cursor, end: total });
  return speech;
}

function split(batchId: string): boolean {
  const wav = path.join(INCOMING, `${batchId}.wav`);
  const manifest = path.join(INCOMING, `${batchId}.json`);
  if (!existsSync(wav) || !existsSync(manifest)) {
    console.error(`${batchId}: no clip received yet`);
    return false;
  }

  const { words } = JSON.parse(readFileSync(manifest, "utf8")) as Batch;
  const language = batchId.slice(0, 2);
  const segments = speechSegments(wav);

  if (segments.length !== words.length) {
    console.error(
      `${batchId}: REFUSED — ${segments.length} stretches of speech for ${words.length} words.`,
    );
    console.error(
      `  The nth stretch can only be the nth word when the counts match, so nothing was written.`,
    );
    console.error(`  Regenerate this clip, or plan it with a smaller BATCH_SIZE.`);
    return false;
  }

  const outDir = path.join(ROOT, "..", "public", "learn", "audio", language);
  mkdirSync(outDir, { recursive: true });

  const dictFile = path.join(DICT_DIR, `${language}.json`);
  const dictionary: Record<string, { path: string }> = existsSync(dictFile)
    ? JSON.parse(readFileSync(dictFile, "utf8"))
    : {};

  const total = duration(wav);
  segments.forEach((segment, index) => {
    const name = `${batchId}-${String(index + 1).padStart(2, "0")}.mp3`;
    const from = Math.max(0, segment.start - PAD_SECONDS);
    const to = Math.min(total, segment.end + PAD_SECONDS);
    const file = path.join(outDir, name);
    // -ss and -to AFTER -i, deliberately. As INPUT options they are applied to
    // a timeline ffmpeg has already reset by seeking, and on this build that
    // silently wrote empty files for every segment past ~19 seconds -- twelve
    // words of this batch, each a valid-looking 237-byte mp3. Output seeking
    // decodes from the start of the clip, which costs nothing on a file this
    // short and is exact.
    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      "-i", wav, "-ss", from.toFixed(3), "-to", to.toFixed(3),
      "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k",
      file,
    ]);

    // Then read back what was written. The failure above produced files that
    // existed, were named correctly and were listed in the dictionary; only
    // their contents were missing. Nothing downstream would have noticed, and
    // the learner would have met a silent play button on two thirds of the
    // lesson. A step that writes audio checks that it wrote audio.
    const got = duration(file);
    const want = to - from;
    if (!Number.isFinite(got) || Math.abs(got - want) > 0.15) {
      throw new Error(
        `${batchId}: ${name} should be ${want.toFixed(2)}s but is ${
          Number.isFinite(got) ? `${got.toFixed(2)}s` : "unreadable"
        } — ffmpeg did not cut what it was asked to.`,
      );
    }

    dictionary[words[index]] = { path: `/audio/${language}/${name}` };
  });

  mkdirSync(DICT_DIR, { recursive: true });
  writeFileSync(dictFile, `${JSON.stringify(dictionary, null, 0)}\n`, "utf8");
  console.log(`${batchId}: ${segments.length} words -> public/learn/audio/${language}/`);
  return true;
}

/**
 * ffmpeg is not a dependency npm can install, so say so plainly rather than
 * failing later with a spawn error nobody can read.
 */
function requireFfmpeg(): void {
  for (const tool of ["ffmpeg", "ffprobe"]) {
    const probe = spawnSync(tool, ["-version"], { encoding: "utf8" });
    if (probe.error) {
      console.error(`${tool} is not on PATH. Install ffmpeg (it ships both) and run this again.`);
      process.exit(1);
    }
  }
}

/**
 * Proves the segmenter on a clip whose answer is known, because every promise
 * this script makes rests on ffmpeg's silence detection behaving the same way
 * here as it did where it was written — and ffmpeg's build, version and
 * defaults travel with the machine, not with the repository. Ten tones with a
 * second between them must come back as ten.
 */
function selfTest(): void {
  requireFfmpeg();
  const dir = mkdtempSync(path.join(tmpdir(), "narration-"));
  const parts: string[] = [];
  for (let i = 1; i <= 10; i += 1) {
    const tone = path.join(dir, `t${i}.wav`);
    const gap = path.join(dir, `g${i}.wav`);
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
      "-i", `sine=frequency=${300 + i * 40}:duration=0.45:sample_rate=24000`, "-ac", "1", tone]);
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
      "-i", "anullsrc=r=24000:cl=mono:d=1.0", "-ac", "1", gap]);
    parts.push(tone, gap);
  }
  const list = path.join(dir, "list.txt");
  writeFileSync(list, parts.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
  const clip = path.join(dir, "clip.wav");
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat",
    "-safe", "0", "-i", list, "-c", "copy", clip]);

  const found = speechSegments(clip).length;
  if (found !== 10) {
    console.error(`self-test FAILED: 10 tones, ${found} segments found.`);
    console.error("  This ffmpeg does not segment the way the splitter assumes.");
    console.error(`  Adjust NOISE_DB (${NOISE_DB}) or GAP_SECONDS (${GAP_SECONDS}) and re-run.`);
    process.exit(1);
  }
  console.log("self-test passed: 10 tones -> 10 segments");
}

const argument = process.argv[2];
if (argument === "--self-test") {
  selfTest();
  process.exit(0);
}

if (!argument) {
  console.error("usage: narration:split -- <batch id, e.g. ar-001, a language, or --self-test>");
  process.exit(1);
}

requireFfmpeg();

const ids = /^(he|ar|en)$/.test(argument)
  ? readdirSync(INCOMING)
      .filter((f) => f.startsWith(`${argument}-`) && f.endsWith(".wav"))
      .map((f) => f.replace(/\.wav$/, ""))
      .sort()
  : [argument];

if (ids.length === 0) {
  console.error(`no clips received for ${argument}`);
  process.exit(1);
}

const failed = ids.filter((id) => !split(id));
if (failed.length > 0) {
  console.error(`\n${failed.length} of ${ids.length} batches refused: ${failed.join(", ")}`);
  process.exit(1);
}
