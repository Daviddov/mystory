# Narrating the vocabulary

A learner can read a word, see what it means and see a picture of it. Until a
word can be *heard*, none of that teaches pronunciation, and for Arabic — a
language a Hebrew speaker meets through its sounds long before its script —
that is most of the point. This is how a word gets a voice.

## What already has one, and what does not

Hebrew mostly solved itself. `scripts/build-pronunciations.ts` mines the
`wordTimings` the corpus carries and finds a real human reading of 512 of the
561 Hebrew words the lessons teach, in the voice of the books themselves. That
is free, it is better than any synthesis, and nothing here replaces it.

Arabic and English have nothing of the kind: the corpus narrates its Hebrew
and only ~5% of its Arabic pages. So those words are generated, once, and
committed.

| language | lesson words | from the corpus | generated so far | still silent |
| --- | --- | --- | --- | --- |
| Hebrew | 561 | 512 | — | 49 |
| Arabic | 313 | 0 | 215 | 98 |
| English | 482 | 0 | — | 482 |

Arabic is 313 and not 314 because `كتب` is withheld — see the end of this file.
`npm run narration:plan -- ar` recomputes all of this from what is on disk, so
the table above is a snapshot and the command is the truth.

## The loop

```
npm run narration:plan  -- ar        # what is missing, as batches of 24
# generate each batch (below)
npm run narration:split -- ar        # cut the clips into one file per word
```

`plan` writes `data/narration/batches/ar-001.json …`, in **lesson order**, so
narrating the first batch narrates lesson 1 rather than a scattering. A run
that stops halfway leaves a product that is whole up to some lesson.

Each batch carries a `text` field: the words separated by full stops, vowelled
where we have the vowels. That string is what gets spoken.

### Generating a batch

In Google AI Studio's speech playground, with this style on the speaker:

> A patient teacher of spoken Palestinian Arabic reading a vocabulary list to a
> beginner. Urban Jerusalem/Ramallah accent: qaf pronounced as a glottal stop.
> Read each line as one isolated word, clearly and slowly, and leave a full
> second of silence between lines.

paste the batch's `text`, run it, and send the result to the receiver:

```
npm run narration:receive        # in a second terminal, before you start
```

```js
// in the generating page's console
const wav = document.querySelector('audio').src.split(',')[1];
await fetch('http://localhost:3100/', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ batch: 'ar-001', words: [/* the batch's words, in order */], wav }),
});
```

`scripts/narration/receive.mjs` is plain node — no Next, no build, no watcher.
It listens on 127.0.0.1 only, accepts one origin, takes WAV bytes under a size
cap and a batch id that cannot steer the path, writes two files, and holds no
state. Kill it when the run is over.

It replaced an API route on the dev server, which worked and asked for far too
much: a full `next dev`, plus a file watcher that reloaded every open page of
the app each time a clip landed — several hundred reloads across a run, which
made the app unusable while narrating. `src/app/api/dev/narration/route.ts` is
still there and still development-only; it can be deleted.

**Uploading straight to Supabase instead** was considered and is wrong for
these files twice over. They are public and unchanging — 5.7 MB for the entire
vocabulary — so `public/` is the right home, where the CDN serves them with no
signed URL and no function invocation per play; `/media/*` exists because
mystory's storage buckets are private, which is not a problem these files have.
And the credentials such an upload needs must never be in the page that holds
the bytes, which is the only place the bytes exist.

### Why a batch, and why it can refuse

Generating one clip per word would be ~850 trips through a browser. Generating
one clip per two dozen is 35. The batch is a convenience of the generator and
never reaches the learner: `narration:split` cuts it back into one file per
word.

That is safe for exactly one reason — the nth stretch of speech in the clip is
the nth word — **provided the counts match**. If ffmpeg finds nineteen
stretches where the batch has twenty-four, the mapping is unknowable, and
filing words under the wrong spelling is the worst failure this product has:
the learner hears one word and memorizes it as another. So a clip that does not
split into exactly as many segments as it has words is **refused**, loudly, and
nothing is written. Regenerate it, or lower `BATCH_SIZE`.

`npm run narration:split -- --self-test` proves the segmenter on ten tones with
known gaps. Run it on a new machine: ffmpeg's defaults travel with the build,
not with this repository. ffmpeg must be on PATH; it is not an npm dependency.

## Where it ends up

`public/audio/<language>/<batch>-<nn>.mp3`, one word each, mono, 64 kbps, plus
an entry in `src/lib/pronounce/data/<language>.json`:

```json
{ "قَالْ": { "path": "/audio/ar/ar-001-07.mp3" } }
```

No `start`/`end`, because the file *is* the word. The corpus dictionary answers
with a span of a longer recording instead, and `/api/say` and `AudioButton`
already treat a missing span as "play the whole clip", so neither of them
branches on where a word came from.

## The vowels

`data/narration/vowels.ar.json` holds a **pausal** vocalization for each word
the corpus left bare — the final consonant takes a sukun and no case ending,
which is how anyone says a word on its own, in any register. That matters twice
over: a synthesizer handed bare `كتب` may read *kutub* where the lesson means
*katab*, and `src/lib/translit` refuses an under-vowelled word outright.

Adding it took Arabic from 77 vocalized words to 313, and from 58 Hebrew-letter
transliterations to 313 — which is the reading aid the lesson shows under every
Arabic word, so most of that was invisible to the learner before.

It is a fill, never an override: a corpus spelling wins wherever the corpus has
one that `build-meanings` accepts. `build-meanings` checks every assigned form's
consonantal skeleton against the word and ignores any that changes a letter — a
vocalization that changes a letter is a different word.

One word, `كتب`, is deliberately left out: the corpus glosses it *ספרים*
(books) but files it under the verbs. Until that disagreement is settled it is
not vowelled, not narrated and not transliterated, because every reading of it
teaches something, and one of them is wrong.

## Two things that will bite you

**The free tier runs out.** AI Studio stops mid-run and asks you to link a paid
API key. Nine batches of 24 went through in one sitting before that happened.
Nothing is lost: `narration:plan` is re-runnable and skips what is already
recorded.

**The generator degrades after about four runs.** It stops putting the finished
clip in the page as one `data:` URL and starts streaming it, and the clip can
no longer be read out of the DOM. Reload the playground and set the style
again; it comes back. There is no need to regenerate anything already sent.

A dev server that was running during a narration run holds the dictionary it
read first, so new words answer "no recording yet" until something invalidates
it. `src/lib/pronounce` re-reads the file when its mtime changes, but only when
NODE_ENV is development; in a deployment the file cannot change underneath a
running server and the memo is absolute.

## What this does not cover

Word audio, and only word audio. **Pages** are still narrated in Hebrew alone,
so the reading view, the listening game and reading-while-listening have no
Arabic voice; that needs narration per page against the `ar-spoken` rewrite,
and it is the larger job. See `docs/ARABIC-SPOKEN.md`.
