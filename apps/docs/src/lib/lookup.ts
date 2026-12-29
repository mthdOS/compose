/**
 * An index to search items by word, built with the page. `words` is every word in alphabetical order, so the ones that
 * start with what someone typed sit side by side. `posts` has, for each word, the items that hold it, as pairs of an
 * item's number and how much the word says about it.
 */
export interface Index {
  words: string[];
  posts: number[][];
}

export interface Found {
  /** The numbers of the items that match, best first. */
  items: number[];
  /** The words searched for: the ones typed, with "close" in place of "clsoe" and without any that match nothing. */
  words: string[];
}

/** Splits text into words. Everything but a letter or a digit is a gap, so `arrow-left` is two. */
export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Builds the index. Each item is a list of phrases with a weight. A word counts for less in a longer phrase. */
export function build(items: [phrase: string, weight: number][][]): Index {
  const index = new Map<string, Map<number, number>>();
  for (const [item, phrases] of items.entries()) {
    for (const [phrase, weight] of phrases) {
      const words = wordsOf(phrase);
      const share = Math.round((weight * 10) / Math.sqrt(words.length));
      for (const word of words) {
        const posts = index.get(word) ?? new Map<number, number>();
        posts.set(item, Math.max(posts.get(item) ?? 0, share));
        index.set(word, posts);
      }
    }
  }
  const words = [...index.keys()].toSorted();
  return { words, posts: words.map((word) => [...index.get(word)!].flat()) };
}

/** The first place in the list at or after `word`. */
function placeOf(words: string[], word: string): number {
  let [low, high] = [0, words.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (words[middle]! < word) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** A short word has no room for a mistake: every other one is a letter away. */
const allowance = (word: string) => (word.length < 3 ? 0 : word.length < 8 ? 1 : 2);

/**
 * How many letters are missing, added, wrong or swapped with the next one between `typed` and `word`. From five letters,
 * someone may still be typing, so the rest of a longer word isn't a mistake.
 */
export function distance(typed: string, word: string): number {
  let before: number[] = [];
  let row = Array.from({ length: word.length + 1 }, (_, index) => index);
  for (let i = 1; i <= typed.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= word.length; j += 1) {
      const same = typed[i - 1] === word[j - 1];
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) {
        next[j] = Math.min(next[j]!, before[j - 2]! + 1);
      }
    }
    [before, row] = [row, next];
  }
  return typed.length < 5 ? row.at(-1)! : Math.min(...row.slice(typed.length - 1));
}

const pairsOf = (word: string) =>
  Array.from({ length: word.length - 1 }, (_, i) => word.slice(i, i + 2));
const pairs = new WeakMap<Index, Map<string, number[]>>();

/** For each two letters, the words that have them side by side. Made at the first mistake, which most searches never have. */
function pairsIn(index: Index): Map<string, number[]> {
  const known = pairs.get(index);
  if (known) return known;
  const made = new Map<string, number[]>();
  for (const [place, word] of index.words.entries()) {
    for (const pair of new Set(pairsOf(word))) {
      const places = made.get(pair);
      if (places) places.push(place);
      else made.set(pair, [place]);
    }
  }
  pairs.set(index, made);
  return made;
}

/**
 * The places of the words that may be within `mistakes` of one that matches nothing. A mistake breaks up to three pairs of
 * letters, so they are the words that share the rest. A short word may have no pair left, so then it can be any word.
 */
function candidates(index: Index, typed: string, mistakes: number): Iterable<number> {
  const typedPairs = new Set(pairsOf(typed));
  const enough = typedPairs.size - mistakes * 3;
  if (enough < 1) return index.words.keys();
  const known = pairsIn(index);
  const shared = new Map<number, number>();
  for (const pair of typedPairs) {
    for (const place of known.get(pair) ?? []) shared.set(place, (shared.get(place) ?? 0) + 1);
  }
  return [...shared].filter(([, count]) => count >= enough).map(([place]) => place);
}

/** The places of the words closest to one that matches nothing. */
function closest(index: Index, typed: string): number[] {
  let nearest = allowance(typed);
  if (nearest === 0) return [];
  let found: number[] = [];
  for (const place of candidates(index, typed, nearest)) {
    const away = distance(typed, index.words[place]!);
    if (away > nearest) continue;
    if (away < nearest) found = [];
    nearest = away;
    found.push(place);
  }
  return found;
}

/** Finds the items that hold every word typed, whole or as the start of a longer one, and puts the best first. */
export function search(index: Index, query: string): Found {
  const totals: Map<number, number>[] = [];
  const words: string[] = [];
  for (const typed of wordsOf(query)) {
    const scores = new Map<number, number>();
    const add = (place: number, factor: number) => {
      const posts = index.posts[place]!;
      for (let i = 0; i < posts.length; i += 2) {
        const score = posts[i + 1]! * factor;
        if (score > (scores.get(posts[i]!) ?? 0)) scores.set(posts[i]!, score);
      }
    };
    for (let at = placeOf(index.words, typed); index.words[at]?.startsWith(typed); at += 1) {
      const word = index.words[at]!;
      add(at, word === typed ? 4 : 1 + typed.length / word.length);
    }
    let read = typed;
    if (scores.size === 0) {
      let most = 0;
      for (const place of closest(index, typed)) {
        add(place, 1);
        // The word that says the most about an item is the likeliest to be the one meant.
        const weight = Math.max(...index.posts[place]!.filter((_, i) => i % 2));
        if (weight > most) [most, read] = [weight, index.words[place]!];
      }
    }
    // A word like nothing here is left out, so the others still find something.
    if (scores.size === 0) continue;
    totals.push(scores);
    words.push(read);
  }
  const [first = new Map<number, number>(), ...rest] = totals;
  const items = [...first]
    .filter(([item]) => rest.every((scores) => scores.has(item)))
    .map(([item, score]) => ({
      item,
      score: rest.reduce((sum, scores) => sum + scores.get(item)!, score),
    }))
    .toSorted((a, b) => b.score - a.score || a.item - b.item)
    .map(({ item }) => item);
  return { items, words };
}
