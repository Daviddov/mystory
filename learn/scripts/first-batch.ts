/**
 * The books the spoken rewrite runs on by default.
 *
 * THIS FILE IS THE BATCH. The pipeline takes a book list and handles the whole
 * corpus; it just starts here. Adding the next batch is editing this list —
 * `rewrite-spoken.ts` needs no change, and nothing anywhere hard-codes 20.
 *
 * How these 20 were chosen (from the data, not by taste): of the 186 Arabic
 * books with at least four pages, these are the ones whose text is built most
 * completely out of the corpus's 1,000 commonest words, shortest first. They
 * are the books a beginner reaches first, so they are the ones worth
 * rewriting first.
 *
 * On this checkout they are 228 pages and about 1,950 Arabic running words,
 * against 2,372 pages and 53,200 words for the full corpus. `--estimate`
 * prints both.
 */

/** Book slugs, i.e. the directory names under mystory/data/books. */
export const FIRST_BATCH: readonly string[] = [
  "asp-0143-my-red-ball",
  "storyweaver-256654-ma-hatha",
  "is-there-anyone-like-me",
  "storyweaver-10516-ana-lasto-khaifah",
  "storyweaver-204086-ayna-lulu",
  "storyweaver-335162-ureedu-aan",
  "storyweaver-229642-jesmi",
  "storyweaver-10485-astatee-an-atasalaq",
  "storyweaver-224956-yawm-la-yunsaa",
  "storyweaver-329528-attawela",
  "storyweaver-252670-ma-allathy-tukhatit-lah-ameena",
  "storyweaver-226594-asdiqaie",
  "storyweaver-229893-saeed-wa-hazeen",
  "letsread-a-little-monkey-and-a-fish",
  "storyweaver-225909-ana-oheb-almusa-ada",
  "storyweaver-248117-too-big-too-small",
  "storyweaver-629660-young-or-old",
  "storyweaver-224955-simi-walaswat",
  "storyweaver-694603-madha-hadatha-li-mawzi-al-qirdi-assagheer",
  "storyweaver-253724-my-best-friend",
];

/**
 * The gold sample from docs/ARABIC-SPOKEN.md. Not part of the batch — it is
 * the book the contract's worked example is taken from, kept here so
 * `--books gold` can dry-run exactly the three pages the pipeline is judged on.
 */
export const GOLD_SAMPLE_BOOK = "asp-0001-a-very-tall-man";
