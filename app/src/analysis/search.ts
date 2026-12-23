/**
 * Forgiving search for exercise lists: case, umlauts and punctuation are ignored, words may come in any order,
 * word beginnings count, small typos are allowed and gym abbreviations are expanded.
 * Results are ranked: exact word < word beginning < contained < typo.
 */
import settings from '../appsettings.json';

/**
 * Gym abbreviations from appsettings.json, section "abbreviations" ("KH": ["Kurzhantel"]); extended there without code changes.
 * Keys and words are normalized like the search, so case and umlauts do not matter.
 */
export function readAbbreviations(raw: Record<string, string | string[]>): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw)) {
    const words = (Array.isArray(value) ? value : [value]).flatMap((v) => normalize(String(v)).split(' ')).filter(Boolean);
    const k = normalize(key).replace(/ /g, '');
    if (k && words.length) result[k] = [...(result[k] ?? []), ...words];
  }
  return result;
}
const ABBREVIATIONS = readAbbreviations(settings.abbreviations);

const EXACT = 0;
const PREFIX = 1;
const CONTAINS = 2;
const TYPO = 3;

/** Lower case, umlauts spelled out, everything that is not a letter or digit becomes a space. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Edit distance where swapping two neighbouring letters counts as one typo (optimal string alignment). */
export function typoDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Typos allowed for a typed word: none below 4 letters, 1 from 4, 2 from 8. */
const allowedTypos = (word: string) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/** Best score of one typed word against the words of a text, or null if it does not match. */
function wordScore(query: string, words: string[], joined: string): number | null {
  if (words.includes(query)) return EXACT;
  if (words.some((w) => w.startsWith(query))) return PREFIX;
  if (joined.includes(query)) return CONTAINS;   // also inside compound words: "hantel" in "kurzhantel"
  const typos = allowedTypos(query);
  if (!typos) return null;
  for (const w of words) {
    // whole word, or the beginning of a longer word ("kniebuege" for "kniebeuge", "bankdruck" for "bankdruecken")
    if (typoDistance(query, w) <= typos) return TYPO;
    for (const length of [query.length - 1, query.length, query.length + 1]) {
      if (length > 0 && length < w.length && typoDistance(query, w.slice(0, length)) <= typos) return TYPO;
    }
  }
  return null;
}

/**
 * Score of a text for a search (lower is better), or null if not every typed word is found.
 * An empty search matches everything with score 0.
 */
export function searchScore(search: string, ...texts: string[]): number | null {
  const queries = normalize(search).split(' ').filter(Boolean);
  if (!queries.length) return 0;
  const normalized = texts.map(normalize).join(' ');
  // abbreviations in the names count written out too: "Rudern KH" is found with "kurzhantel"
  const words = normalized.split(' ').filter(Boolean).flatMap((w) => [w, ...(ABBREVIATIONS[w] ?? [])]);
  const joined = words.join('');
  let total = 0;
  for (const query of queries) {
    const options = [query, ...(ABBREVIATIONS[query] ?? [])];
    const scores = options.map((q) => wordScore(q, words, joined)).filter((s): s is number => s !== null);
    if (!scores.length) return null;
    total += Math.min(...scores);
  }
  return total;
}

/** Items matching the search, best first; ties keep their original order. */
export function searchItems<T>(items: T[], search: string, texts: (item: T) => string[]): T[] {
  if (!normalize(search)) return items;
  return items
    .map((item, index) => ({ item, index, score: searchScore(search, ...texts(item)) }))
    .filter((r): r is { item: T; index: number; score: number } => r.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((r) => r.item);
}
