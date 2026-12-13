/**
 * HAND-WRITTEN seed lists for English.
 *
 * A person wrote every word below. There is no part-of-speech tagger and no
 * semantic lexicon in this project, so there is no way to derive "these are
 * the parts of the body" from frequency, spread and word length. Rather than
 * dress a guess up as an algorithm, the membership is curated and the corpus
 * is given the two jobs it can actually do:
 *
 *   1. ADMISSION. A seed that does not occur in the corpus at all is dropped
 *      and named in the build log. The learner is never taught a word that
 *      cannot appear in a book they could then read.
 *   2. ORDER. Within a group the words are sorted by corpus frequency, so the
 *      first stage of "Animals" is the animals these books are actually
 *      about, not the ones that came to mind first.
 *
 * Lists are written long and loose on purpose. Over-including costs a line in
 * the drop log; under-including costs a word the learner never meets.
 *
 * Marks are not written here: the corpus is keyed with nikud/tashk\u012bl
 * stripped (see src/lib/lang), so these are bare consonantal spellings and the
 * builder compares them as such.
 */
import type { SeedSet } from "./set";

export const EN_SEEDS: SeedSet = {
  nativeNames: {
    "pronouns": "People and pointing",
    "core-verbs": "Everyday verbs",
    "question-words": "Asking",
    "social": "Hello and thank you",
    "family": "Family",
    "food": "Food and drink",
    "body": "The body",
    "home": "Home",
    "place": "Where things are",
    "describe": "Describing",
    "animals": "Animals",
    "colours": "Colours",
    "numbers": "Numbers",
    "time": "Time",
    "nature": "Outdoors",
    "feelings": "Feelings",
    "clothes": "Clothes",
    "objects": "Things",
    "core": "Common words",
  },
  words: {
    // 23 seeds
    "pronouns": [
      "i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them", "my",
      "your", "his", "its", "our", "their", "this", "these", "those"
    ],
    // 121 seeds
    "core-verbs": [
      "want", "wants", "know", "knows", "like", "likes", "love", "loves", "see", "sees",
      "saw", "hear", "heard", "go", "goes", "went", "come", "comes", "came", "eat", "eats",
      "ate", "drink", "drinks", "drank", "do", "does", "did", "give", "gives", "gave", "take",
      "takes", "took", "say", "says", "said", "ask", "asks", "asked", "answer", "answered",
      "read", "reads", "write", "writes", "wrote", "sleep", "sleeps", "slept", "sit", "sits",
      "sat", "stand", "stands", "stood", "run", "runs", "ran", "fall", "falls", "fell", "open",
      "opens", "close", "closes", "look", "looks", "looked", "find", "finds", "found", "help",
      "helps", "helped", "play", "plays", "played", "laugh", "laughs", "cry", "cries", "think",
      "thinks", "thought", "feel", "feels", "felt", "live", "lives", "lived", "work", "works",
      "worked", "learn", "learns", "carry", "carries", "put", "puts", "is", "are", "was",
      "were", "be", "have", "has", "had", "there", "need", "needs", "get", "gets",
      "got", "make", "makes", "made", "walk", "walked"
    ],
    // 9 seeds
    "question-words": [
      "what", "who", "where", "why", "how", "when", "which", "whose", "whom"
    ],
    // 12 seeds
    "social": [
      "hello", "hi", "thank", "thanks", "please", "sorry", "yes", "bye", "goodbye", "welcome",
      "oh", "hey"
    ],
    // 38 seeds
    "family": [
      "mother", "father", "mum", "mom", "mama", "dad", "daddy", "mummy", "grandmother",
      "grandfather", "grandma", "grandpa", "granny", "brother", "sister", "son", "daughter",
      "boy", "girl", "boys", "girls", "child", "children", "baby", "babies", "family", "uncle",
      "aunt", "cousin", "man", "woman", "men", "women", "friend", "friends", "wife", "husband",
      "parents"
    ],
    // 46 seeds
    "food": [
      "food", "bread", "water", "milk", "egg", "eggs", "apple", "apples", "banana", "bananas",
      "cake", "honey", "cheese", "rice", "vegetables", "fruit", "fruits", "tomato", "sugar",
      "salt", "meat", "fish", "soup", "chocolate", "tea", "coffee", "butter", "breakfast",
      "lunch", "dinner", "lemon", "grapes", "mango", "carrot", "carrots", "potato", "potatoes",
      "maize", "porridge", "beans", "nuts", "yam", "onion", "flour", "oil", "sweets"
    ],
    // 36 seeds
    "body": [
      "body", "head", "hand", "hands", "leg", "legs", "foot", "feet", "eye", "eyes", "ear",
      "ears", "nose", "mouth", "tooth", "teeth", "hair", "heart", "stomach", "tummy", "back",
      "neck", "shoulder", "shoulders", "finger", "fingers", "face", "tongue", "tail", "wing",
      "wings", "knee", "knees", "skin", "blood", "bone"
    ],
    // 35 seeds
    "home": [
      "house", "home", "room", "door", "window", "bed", "table", "chair", "cupboard", "garden",
      "yard", "kitchen", "bathroom", "roof", "floor", "wall", "stairs", "lamp", "pillow",
      "blanket", "pot", "cup", "plate", "spoon", "fork", "knife", "towel", "soap", "mirror",
      "bucket", "tap", "ladder", "fence", "gate", "rooms"
    ],
    // 27 seeds
    "place": [
      "on", "under", "over", "above", "beside", "next", "inside", "outside", "before", "after",
      "between", "around", "front", "behind", "here", "there", "far", "near", "up", "down",
      "left", "right", "in", "out", "place", "way", "side"
    ],
    // 50 seeds
    "describe": [
      "big", "small", "little", "good", "bad", "new", "old", "long", "short", "tall", "high",
      "low", "hot", "cold", "beautiful", "pretty", "fast", "slow", "strong", "weak", "full",
      "empty", "heavy", "light", "soft", "hard", "clean", "dirty", "sweet", "quiet", "loud",
      "round", "deep", "wide", "narrow", "wet", "dry", "sharp", "different", "real",
      "funny", "terrible", "wonderful", "strange", "tired", "fat", "thin", "bright", "dark"
    ],
    // 58 seeds
    "animals": [
      "dog", "dogs", "cat", "cats", "cow", "cows", "horse", "bird", "birds", "fish", "lion",
      "elephant", "monkey", "monkeys", "bear", "rabbit", "goat", "goats", "sheep", "hen",
      "chicken", "chickens", "mouse", "snake", "frog", "butterfly", "bee", "ant", "ants",
      "donkey", "camel", "fox", "wolf", "tortoise", "turtle", "spider", "crocodile", "cock",
      "duck", "dove", "crow", "pig", "bat", "shark", "whale", "dolphin", "tiger", "zebra",
      "giraffe", "hippo", "rhino", "parrot", "eagle", "owl", "squirrel", "animal", "animals",
      "puppy"
    ],
    // 17 seeds
    "colours": [
      "red", "blue", "green", "yellow", "black", "white", "orange", "purple", "brown", "grey",
      "gray", "pink", "colour", "color", "colours", "colors", "colourful"
    ],
    // 18 seeds
    "numbers": [
      "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "hundred",
      "thousand", "first", "second", "third", "last", "half", "pair"
    ],
    // 30 seeds
    "time": [
      "day", "days", "night", "nights", "morning", "evening", "afternoon", "noon", "week",
      "month", "year", "hour", "minute", "moment", "today", "tomorrow", "yesterday", "now",
      "always", "summer", "winter", "spring", "autumn", "late", "early", "time", "once", "twice", "sometimes"
    ],
    // 47 seeds
    "nature": [
      "sun", "moon", "star", "stars", "tree", "trees", "flower", "flowers", "stone", "stones",
      "sand", "rain", "wind", "fire", "earth", "ground", "leaf", "leaves", "cloud", "clouds",
      "snow", "grass", "sky", "sea", "mountain", "mountains", "river", "forest", "field",
      "lake", "desert", "hill", "wave", "waves", "air", "light", "dark", "shadow", "root",
      "branch", "seed", "nest", "mud", "puddle", "drop", "rainbow", "thunder"
    ],
    // 19 seeds
    "feelings": [
      "happy", "sad", "angry", "afraid", "scared", "frightened", "tired", "hungry", "thirsty",
      "lonely", "worried", "surprised", "proud", "excited", "fear", "anger", "joy", "shy",
      "sadness"
    ],
    // 19 seeds
    "clothes": [
      "clothes", "shirt", "trousers", "pants", "shoe", "shoes", "hat", "cap", "coat", "dress",
      "skirt", "socks", "belt", "scarf", "button", "pocket", "umbrella", "jumper", "sandals"
    ],
    // 38 seeds
    "objects": [
      "ball", "book", "books", "doll", "pencil", "pen", "bag", "bicycle", "bike", "car", "bus",
      "train", "plane", "boat", "key", "clock", "phone", "money", "gift", "present", "picture",
      "basket", "box", "rope", "sack", "stick", "paper", "drawing", "toy", "toys", "drum",
      "guitar", "balloon", "candle", "cart", "flag", "knife", "scissors"
    ],
  },
  /**
   * Not names — those do not survive the book-spread guard in this corpus —
   * but artifacts. src/lib/lang's English word pattern admits only the ASCII
   * apostrophe, and these books are typeset with U+2019, so every contraction
   * splits in two and the halves rank high: don(34), ll(28), re(17), ve(13).
   * They are listed here rather than in ../function-words because they are not
   * words at all. See the report that shipped with this folder.
   */
  exclude: [
      "don", "doesn", "didn", "isn", "aren", "wasn", "weren", "won", "couldn", "shouldn",
      "wouldn", "haven", "hasn", "hadn", "ain", "ll", "re", "ve", "t", "s", "m", "d", "o",
      // Place and character names, and noises.
      "reb", "chelm", "anansi", "wangari", "boom", "oy", "hmm"
  ],
};

/**
 * NOTE. English barely inflects, so there is no normalizer and `lemma` is
 * always the surface form; plurals and third-person forms are listed as
 * separate seeds where the books use them. The corpus here is the English
 * original of the 158 translated books (`pages.originalText`), which is a
 * third the size of the Hebrew corpus and is African Storybook and Let's Read
 * material, so it skews towards village, farm and market vocabulary.
 */
