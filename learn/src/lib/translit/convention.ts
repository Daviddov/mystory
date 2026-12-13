/**
 * THE CONVENTION — Levantine Arabic written in Hebrew letters with nikud.
 *
 * Contract rule 4 (docs/ARABIC-SPOKEN.md): "Sounds Hebrew has no letter for
 * get a consistent convention, decided once and documented: ح, ع, ق, ط, ص, ض,
 * ظ, خ, غ, ث, ذ. Pick the convention before processing a single book, write it
 * down, and never vary it." This file IS that decision. It is one table, not a
 * scatter of conditionals, and it is the only place a letter may be mapped.
 * `CONVENTION_VERSION` below is bumped if a row ever changes, so a resumable
 * run can tell stale output from current output.
 *
 * ## The design principle — now without exceptions
 *
 * **One Hebrew letter per Levantine sound, and the Arabic spelling is not
 * recoverable from the Hebrew.** That second half is deliberate, not a
 * shortfall: rule 3 says the transliteration is for reading aloud and "does
 * not need to be reversible".
 *
 * The table used to carry one exception. ق was ק — the Hebrew cognate, the
 * established spelling (קוראן, עקבה) and what the contract's gold sample
 * shows — but ק reads [k] where urban Palestinian says [ʔ]. The project owner
 * decided for the pronunciation and against the script, overriding both that
 * reasoning and the gold sample, so **ق is א**: the same letter as hamza,
 * because in urban Levantine ق IS hamza's sound. That is the principle
 * working rather than a collision — two Arabic letters, one Levantine sound,
 * one Hebrew letter. What it costs is in item 5 and item 6 below, and item 6
 * is the one a reviewer should weigh.
 *
 * With that settled the table is uniform:
 *
 *   - **Sounds the dialect keeps apart stay apart.** خ/ح and غ/ع are live
 *     minimal pairs — خال "uncle" vs حال "state", غالي "expensive" vs عالي
 *     "high" — so ح→ח, خ→ח׳, ع→ע, غ→ע׳. That is also the established Hebrew
 *     spelling of Arabic names in Israel (ח׳אן יונס, ע׳ג׳ר): prefer an
 *     existing Hebrew convention over an invented one.
 *   - **Sounds the dialect has already merged are merged here.** ث and ذ have
 *     merged into ت and د (كتير, not كثير — the gold rewrite spells it that
 *     way), so ث→ת and ذ→ד. ظ has merged into ض in Palestinian Levantine
 *     (ظهر is [dˤahr]), so both are ד׳. ق has merged with hamza, so both are א.
 *   - **ك keeps כּ.** It merged with nothing: [ʔalb] "heart" and [kalb] "dog"
 *     are two words in the dialect and stay two words on the page.
 *
 * **ק is now unused, and nothing else wants it.** No other Arabic letter is
 * [q]; [k] is ك's כּ; and Hebrew's own ק/כּ contrast is not phonemic for a
 * modern reader, so there is no second job for it. A ק in this module's
 * output is a bug, and a test asserts the table never emits one.
 *
 * ## What the learner loses, stated plainly
 *
 *   1. **Emphasis.** ص→צ and ط→ט keep ص/س and ط/ت apart on the page, but
 *      modern Hebrew reads צ as [ts] and ט as plain [t]. So ص comes out
 *      [ts] (صار "it became" read as "tsaar") and ط as [t]. Hebrew has no
 *      emphatic consonants at all; this is unfixable with Hebrew letters and
 *      it is the largest single inaccuracy in the table. The distinction
 *      survives in writing, which is what lets a learner later map it onto the
 *      Arabic script.
 *   2. **Pharyngeals.** ח and ע are [ħ] and [ʕ] for Mizrahi and liturgical
 *      Hebrew speakers and [χ]/∅ for most Israeli speakers. The letters are
 *      right; whether the learner produces the sound depends on the learner.
 *   3. **The geresh letters (ג׳ ח׳ ע׳ ד׳) must be four learned symbols.** A
 *      Hebrew reader cannot sound them out cold. They are familiar from the
 *      news, they are the minimum possible extra burden (four), and the
 *      alternative — reusing ג, ח, ע, ד — costs real words.
 *   4. **ج→ג׳ reads [dʒ]**, while Palestinian/Lebanese ج is [ʒ] (ז׳ would be
 *      truer). ג׳ is the universal Hebrew spelling of Arabic ج (ג׳נין,
 *      ג׳מאל) and [dʒ] is understood across the whole Levant.
 *   5. **The Arabic spelling, entirely.** ث/ت, ذ/د, ض/ظ and now ق/hamza are
 *      indistinguishable in the Hebrew. The learner says the right thing and
 *      cannot reconstruct what they read it from. This is the chosen trade,
 *      and it is the cheap kind of loss: nothing is mispronounced by it.
 *   6. **A VOWELLESS ق has no good Hebrew shape.** This is the expensive kind
 *      of loss and the real price of ق→א. Hebrew does not write a sheva on
 *      an alef, so the forms below are shapes the orthography does not have,
 *      and a reader stops or guesses at them rather than being carried through:
 *        - word-initial: قْصِيرَة → אְצִירַה. A Hebrew reader either inserts a
 *          vowel ("etsira", wrong) or skips the alef ("tsira", which is close
 *          to what urban Levantine sounds like). With ק it was קְצִירַה and
 *          needed no decision at all.
 *        - in a cluster after another guttural: مِعْزَقْتُه → מִעְזַאְתֹה, two
 *          sheva'd gutturals (עְ then אְ) inside four letters.
 *        - geminated: حَقّ → חַאְא. [ħaʔʔ] comes out as something most readers
 *          will read as "ḥa".
 *        - beside a long-ā mater, where א is also the silent mater: بَاقْ →
 *          בַּאא, where nothing on the page says which alef is the consonant.
 *      A vowelled ق is fine — قَال → אַאל reads near enough to [ʔaːl], because
 *      a word-initial Hebrew alef is only a vowel carrier anyway. It is the
 *      vowelless one, which the gold sample itself is full of (قْصير, قْصيرة,
 *      مِعْزَقْتُه), that is hard to read.
 *
 *      How often: of the 16,311 corpus words this module can transliterate,
 *      1,683 (10.3%) contain ق and 322 (2.0%) come out with a sheva'd alef —
 *      206 of those from ق and 116 that already had one from a vowelless
 *      hamza (رُؤْيَة → רֻאְיַה), so the shape is not new, ق roughly triples
 *      it. None of the 322 is word-initial, but that is an artefact of the
 *      corpus being MSA: word-initial consonant clusters are a hallmark of
 *      Levantine, so the gold sample's own قْصير is exactly the case the MSA
 *      measurement cannot see.
 *
 * ## Dagesh and gemination
 *
 * Dagesh is spent on exactly two contrasts, both forced by Hebrew: בּ=[b] vs
 * ב=[v], and כּ=[k] vs כ=[χ]. Because the dagesh is already carrying that
 * load, it CANNOT also mark gemination (a doubled ب and a single ب would both
 * be בּ). So shadda doubles the letter instead — مُعَلِّم → מֻעַלְלֶם — which
 * has the side benefit that a Hebrew reader actually produces the geminate
 * instead of ignoring a dagesh ḥazaq the way they do in Hebrew.
 *
 * ## Mark order
 *
 * Output is NFC: base letter, then the vowel point, then dagesh, then geresh.
 * The gold sample is in exactly this order (כַּ = KAF, PATAH, DAGESH), which
 * is also Unicode canonical order, so a string from here compares equal to the
 * contract's own sample without normalizing first.
 */

// --------------------------------------------------------------------------
// Hebrew points. Named so the tables below read as decisions, not codepoints.
// --------------------------------------------------------------------------

export const NIKUD = {
  /** Vowelless, and the first half of a geminate. */
  sheva: "\u05B0",
  /** kasra, open or non-final syllable. */
  hiriq: "\u05B4",
  /** The Levantine reflex of the diphthong ay. */
  tsere: "\u05B5",
  /** kasra in a word-final closed syllable — see KASRA_FINAL_CLOSED below. */
  segol: "\u05B6",
  /** fatha. */
  patah: "\u05B7",
  /** The 3ms suffix -o, and the Levantine reflex of the diphthong aw. */
  holam: "\u05B9",
  /** damma. */
  qubuts: "\u05BB",
} as const;

export const DAGESH = "\u05BC";
/** HEBREW PUNCTUATION GERESH, not an ASCII apostrophe. */
export const GERESH = "\u05F3";

/** Mater lectionis letters, used for the long vowels and the final hāʾ. */
export const ALEF = "א";
export const HE = "ה";
export const VAV = "ו";
export const YOD = "י";
export const LAMED = "ל";
/** The tanwīn -an ends a word, so it takes the final form straight away. */
export const FINAL_NUN = "ן";

// --------------------------------------------------------------------------
// The consonant table — the single source of truth
// --------------------------------------------------------------------------

export interface ConsonantMapping {
  /** The Arabic letter, one codepoint. */
  readonly arabic: string;
  /** Its name, for error messages and for the review screen. */
  readonly name: string;
  /** The Hebrew BASE letter only. Points are added by the engine, in NFC order. */
  readonly hebrew: string;
  /** Word-final form of `hebrew`, where Hebrew has one. */
  readonly final?: string;
  /** Needs a dagesh to be read as a plosive rather than a fricative. */
  readonly dagesh?: true;
  /** Needs a geresh: Hebrew has no letter for this sound. */
  readonly geresh?: true;
  /** What a Levantine speaker says, in IPA. */
  readonly levantine: string;
  /** Why this row, and what it costs. Only where the choice was contested. */
  readonly note?: string;
}

/**
 * Every Arabic letter that can appear in a word, including the hamza seats and
 * the two mater letters that double as consonants. Order follows the Arabic
 * alphabet so this reads as a chart.
 */
export const CONSONANTS: readonly ConsonantMapping[] = [
  { arabic: "ء", name: "hamza", hebrew: ALEF, levantine: "ʔ" },
  {
    arabic: "آ",
    name: "alif madda",
    hebrew: ALEF,
    levantine: "ʔaː",
    note: "Carries its own long ā, so it emits אַא with no vowel of its own.",
  },
  { arabic: "أ", name: "alif + hamza above", hebrew: ALEF, levantine: "ʔ" },
  { arabic: "ؤ", name: "wāw + hamza", hebrew: ALEF, levantine: "ʔ" },
  {
    arabic: "إ",
    name: "alif + hamza below",
    hebrew: ALEF,
    levantine: "ʔi",
    note: "Inherently ʾi, so a missing kasra is supplied rather than refused.",
  },
  { arabic: "ئ", name: "yāʾ + hamza", hebrew: ALEF, levantine: "ʔ" },
  { arabic: "ا", name: "alif", hebrew: ALEF, levantine: "aː / ʔ" },
  { arabic: "ب", name: "bāʾ", hebrew: "ב", dagesh: true, levantine: "b", note: "Bare ב is [v]; the dagesh is not optional." },
  { arabic: "ة", name: "tāʾ marbūṭa", hebrew: HE, levantine: "a", note: "Silent in Levantine; the preceding fatha is the whole of it." },
  { arabic: "ت", name: "tāʾ", hebrew: "ת", levantine: "t" },
  {
    arabic: "ث",
    name: "thāʾ",
    hebrew: "ת",
    levantine: "t",
    note: "Merged with ت by the dialect itself (كتير). Not recoverable from the Hebrew — the cost we accept under rule 3.",
  },
  {
    arabic: "ج",
    name: "jīm",
    hebrew: "ג",
    geresh: true,
    levantine: "ʒ ~ dʒ",
    note: "ג alone is [g], which is simply a different word. ג׳ reads [dʒ] where Palestinian has [ʒ]; understood everywhere.",
  },
  { arabic: "ح", name: "ḥāʾ", hebrew: "ח", levantine: "ħ", note: "Established Hebrew spelling (אחמד, חמאס)." },
  {
    arabic: "خ",
    name: "khāʾ",
    hebrew: "ח",
    geresh: true,
    levantine: "χ",
    note: "ח׳, the Israeli press convention (ח׳אן יונס). Using plain ח would merge خال/حال.",
  },
  { arabic: "د", name: "dāl", hebrew: "ד", levantine: "d" },
  {
    arabic: "ذ",
    name: "dhāl",
    hebrew: "ד",
    levantine: "d",
    note: "Merged with د by the dialect (هادا). Not recoverable.",
  },
  { arabic: "ر", name: "rāʾ", hebrew: "ר", levantine: "r" },
  { arabic: "ز", name: "zāy", hebrew: "ז", levantine: "z" },
  { arabic: "س", name: "sīn", hebrew: "ס", levantine: "s" },
  {
    arabic: "ش",
    name: "shīn",
    hebrew: "ש",
    levantine: "ʃ",
    note: "No shin dot: ש is read [ʃ] by default and س is ס, so nothing is ambiguous. Follows the gold sample's minimal-marking habit (it writes no dagesh on ת either).",
  },
  {
    arabic: "ص",
    name: "ṣād",
    hebrew: "צ",
    final: "ץ",
    levantine: "sˤ",
    note: "Gold-pinned (قْصيرة → …צִירַה). Modern Hebrew reads צ as [ts], so the emphasis becomes an affricate. Kept because ס is already س.",
  },
  {
    arabic: "ض",
    name: "ḍād",
    hebrew: "ד",
    geresh: true,
    levantine: "dˤ",
    note: "ד׳. Plain ד is د, and ضرب/درب is a live pair, so the distinction is bought with a geresh.",
  },
  { arabic: "ط", name: "ṭāʾ", hebrew: "ט", levantine: "tˤ", note: "Gold-pinned (واطي → וַאטִי). Emphasis lost in sound, kept in spelling." },
  {
    arabic: "ظ",
    name: "ẓāʾ",
    hebrew: "ד",
    geresh: true,
    levantine: "dˤ",
    note: "Same ד׳ as ض: Palestinian Levantine has merged the two (ظهر = [dˤahr]). One Hebrew letter for one Levantine sound.",
  },
  { arabic: "ع", name: "ʿayn", hebrew: "ע", levantine: "ʕ", note: "Gold-pinned (مِعْزَقْتُه → מִעְזַאְתֹה)." },
  {
    arabic: "غ",
    name: "ghayn",
    hebrew: "ע",
    geresh: true,
    levantine: "ɣ",
    note: "ע׳, the established convention. ר would read closer ([ʁ]) but is already ر.",
  },
  { arabic: "ف", name: "fāʾ", hebrew: "פ", final: "ף", levantine: "f", note: "Bare פ is [f], which is exactly right — no dagesh." },
  {
    arabic: "ق",
    name: "qāf",
    hebrew: "א",
    levantine: "ʔ",
    note: "א, the same letter as hamza, because urban Palestinian ق IS [ʔ]. An owner's decision that overrides both the gold sample (which writes ק) and the Hebrew cognate; see the header, items 5 and 6, for what it costs a reader.",
  },
  { arabic: "ك", name: "kāf", hebrew: "כ", final: "ך", dagesh: true, levantine: "k", note: "Bare כ is [χ] and is خ's base letter; the dagesh carries the whole contrast." },
  { arabic: "ل", name: "lām", hebrew: LAMED, levantine: "l" },
  { arabic: "م", name: "mīm", hebrew: "מ", final: "ם", levantine: "m" },
  { arabic: "ن", name: "nūn", hebrew: "נ", final: FINAL_NUN, levantine: "n", note: "Gold-pinned in its final form (كان → כַּאן)." },
  { arabic: "ه", name: "hāʾ", hebrew: HE, levantine: "h" },
  { arabic: "و", name: "wāw", hebrew: VAV, levantine: "w / uː / oː", note: "Hebrew has no [w]; ו is the universal convention and reads [v]." },
  { arabic: "ى", name: "alif maqṣūra", hebrew: ALEF, levantine: "aː" },
  { arabic: "ي", name: "yāʾ", hebrew: YOD, levantine: "j / iː / eː" },
];

/** The table, indexed. Built from CONSONANTS so the two cannot drift. */
export const CONSONANT_BY_CHAR: ReadonlyMap<string, ConsonantMapping> = new Map(
  CONSONANTS.map((c) => [c.arabic, c]),
);

/** Base Hebrew letter -> its word-final form. Derived from the table. */
export const FINAL_FORMS: ReadonlyMap<string, string> = new Map(
  CONSONANTS.filter((c) => c.final && c.final !== c.hebrew).map((c) => [c.hebrew, c.final as string]),
);

// --------------------------------------------------------------------------
// Vowels
// --------------------------------------------------------------------------

/**
 * The harakāt, and the one context-sensitive vowel in the convention.
 *
 * KASRA_FINAL_CLOSED: kasra in a word-final closed syllable is [e] in
 * Levantine, not [i] — the 3fs perfect كَانِتْ is "kānet", عِنْدِك is "ʿindek".
 * The contract's gold sample writes exactly that (كانِت → כַּאנֶת, segol) while
 * writing hiriq for the kasra of مِعْزَقْتُه, whose closed syllable is not
 * word-final. So the rule is: kasra -> segol when the next letter is the last
 * letter of the word and is a vowelless consonant; hiriq everywhere else.
 *
 * This is the most contested row in the file. It is one allophone rule with
 * one gold data point behind it, it fires on a very common shape (every -et,
 * -ek, -en ending), and if it is wrong it is wrong on thousands of words. The
 * alternative — always hiriq — contradicts the gold sample and teaches
 * "kānit", which no one says. Taken, and flagged here so it is the first thing
 * a reviewer checks.
 */
export const VOWELS = {
  fatha: NIKUD.patah,
  kasra: NIKUD.hiriq,
  kasraFinalClosed: NIKUD.segol,
  damma: NIKUD.qubuts,
  sukun: NIKUD.sheva,
} as const;

/** Long vowels and diphthongs: what the mater letter after a harakah makes. */
export const LONG = {
  /** fatha + ا/ى/dagger alif */
  aa: { vowel: NIKUD.patah, mater: ALEF },
  /** kasra + ي */
  ii: { vowel: NIKUD.hiriq, mater: YOD },
  /** damma + و — Hebrew shuruk, which carries no vowel point of its own. */
  uu: { vowel: "", mater: VAV + DAGESH },
  /** fatha + ي: MSA /ay/, Levantine [eː]. Hebrew tsere male. */
  ee: { vowel: NIKUD.tsere, mater: YOD },
  /** fatha + و: MSA /aw/, Levantine [oː]. Hebrew holam male — the point sits
   *  on the vav, which is why the vowel field is empty here. */
  oo: { vowel: "", mater: VAV + NIKUD.holam },
} as const;

/**
 * The sun letters. The article's lām assimilates to these and is not
 * pronounced: الشمس is [iʃʃams], so the sun letter is written twice and the
 * lām is dropped. Everything else is a moon letter and keeps אַלְ.
 */
export const SUN_LETTERS = "تثدذرزسشصضطظلن";

// --------------------------------------------------------------------------
// The vowels this module will supply, and the ones it refuses to invent
// --------------------------------------------------------------------------

/**
 * Requirement 3 is that an unvowelled word is REFUSED, not guessed, because a
 * wrong vowel teaches a wrong word. These five are the only vowels the engine
 * ever adds, and every one of them is fixed by Arabic orthography or Levantine
 * phonology rather than inferred from context. Each firing is reported in
 * `assumed` on the result, so nothing is silent and a reviewer can filter.
 *
 * Anything not on this list and not written in the input makes the word
 * `needs-vowels`.
 */
export const ASSUMPTIONS = {
  "final-sukun": "A word-final consonant with no mark is vowelless. Levantine has no final short vowels, so this cannot be anything else.",
  "ta-marbuta": "ة is always preceded by fatha in Arabic orthography; a missing fatha before it is a typing omission, not an unknown vowel.",
  article: "The definite article ال is spelled without points almost everywhere (8,836 occurrences in this corpus carry no point on either letter). Its vocalization is fixed: אַלְ, or אַ plus a doubled sun letter.",
  "hamza-kasra": "إ is hamza + kasra by definition; the kasra need not be written.",
  "conjunction-u": "وْ at the head of a word, and و standing alone, are the conjunction [u] — Hebrew already spells that וּ (וּבְיוֹם), never וְ.",
} as const;

export type AssumptionId = keyof typeof ASSUMPTIONS;

/**
 * Bumped whenever a row above changes. Contract rule 6 wants the run to be
 * resumable and idempotent; a stored transliteration is only reusable if the
 * convention that produced it is the convention in force, so write this
 * alongside the output and regenerate when it moves.
 */
export const CONVENTION_VERSION = 2;

/**
 * 1 -> 2: ق moved from ק to א by an owner's decision, choosing the urban
 * Palestinian [ʔ] over the Hebrew cognate and over the contract's gold sample.
 * Every transliteration stored at version 1 that contains a ق must be
 * regenerated; a stored string carrying ק is from version 1.
 */
