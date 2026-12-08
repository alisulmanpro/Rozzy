/**
 * Rule tagger: the on-phone stand-in for the server's ML tagger (D6: rules, no model on the phone).
 * It gives each word one of the same tags the server uses, so `assemble` is shared by both.
 * It is weaker than the ML model on purpose; offlineParser marks every result "check this" for that reason.
 */
import type { Tag } from './assemble';
import {
  CONJ_WORDS, CURRENCY, TOTAL_MARKS, UNIT_LEX, isDigits, isNumberToken,
} from './vocab';

const FILL_WORDS = new Set([
  'bhai', 'bhaiya', 'yaar', 'acha', 'achha', 'suno', 'veere', 'paaji', 'mainu', 'oye', 'sun', 'chahiye', 'chahida',
  'ae', 'dedo', 'deo', 'mujhe', 'mein', 'me', 'hai', 'hain', 'dijiye', 'karo', 'likho', 'add', 'bill', 'zara',
  'please', 'pa',
]);
const FILL_PAIRS = new Set(['likh do', 'de do', 'de deo', 'likh deo', 'pa deo', 'kar do', 'chahida ae']);
const PER_WORDS = new Set(['k', 'ke', 'ka', 'ki', 'di', 'da', 'de', 'hisab', 'hisaab', 'rate', 'se', 'naal', 'per']);

export type ProductLookup = (words: string[], start: number) => number;   // words matched at start (0 = none)

type Kind = 'prod' | 'num' | 'unit' | 'cur' | 'conj' | 'fill' | 'other';

export function tagTokens(tokens: string[], matchLen: ProductLookup): Tag[] {
  const n = tokens.length;
  const kind: Kind[] = new Array(n).fill('other');
  const tags: (Tag | null)[] = new Array(n).fill(null);

  // 1. fill phrases, then catalogue names (longest first)
  for (let i = 0; i < n; i++) {
    if (i + 1 < n && FILL_PAIRS.has(`${tokens[i]} ${tokens[i + 1]}`)) {
      kind[i] = kind[i + 1] = 'fill';
      i++;
    }
  }
  for (let i = 0; i < n; i++) {
    if (kind[i] !== 'other') continue;
    const len = matchLen(tokens, i);
    if (len > 0 && tokens.slice(i, i + len).every((_, k) => kind[i + k] === 'other')) {
      for (let k = 0; k < len; k++) {
        kind[i + k] = 'prod';
        tags[i + k] = k === 0 ? 'PROD_B' : 'PROD_I';
      }
      i += len - 1;
    }
  }
  // 2. the small closed word classes
  tokens.forEach((t, i) => {
    if (kind[i] !== 'other') return;
    if (CONJ_WORDS.has(t)) kind[i] = 'conj';
    else if (CURRENCY.has(t)) kind[i] = 'cur';
    else if (isNumberToken(t)) kind[i] = 'num';
    else if (t in UNIT_LEX) kind[i] = 'unit';
    else if (FILL_WORDS.has(t)) kind[i] = 'fill';
  });

  // 3. numbers: a run of number words is one number; a digit token always starts a new one
  const runs: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (kind[i] !== 'num') continue;
    let e = i + 1;
    while (e < n && kind[e] === 'num' && !isDigits(tokens[e]) && !isDigits(tokens[e - 1])) e++;
    runs.push([i, e]);
    i = e - 1;
  }
  for (const [s, e] of runs) {
    const next = e < n ? kind[e] : null;
    const prev = s > 0 ? kind[s - 1] : null;
    let role: Tag;
    if (next === 'unit') role = 'QTY';
    else if (next === 'cur' || prev === 'cur') role = 'PRICE';
    else if (next === 'other' && TOTAL_MARKS.has(tokens[e])) role = 'PRICE';
    else if (prev === 'prod') role = 'PRICE';
    else if (next === 'prod') role = 'QTY';
    else role = prev === 'unit' ? 'PRICE' : 'QTY';
    for (let k = s; k < e; k++) tags[k] = role;
  }

  // 4. units, currency, conjunctions and marks, left to right so each word sees the tag before it
  let last: Tag | null = null;
  for (let i = 0; i < n; i++) {
    const t = tokens[i];
    if (!tags[i]) {
      if (kind[i] === 'conj') tags[i] = 'CONJ';
      else if (kind[i] === 'cur') tags[i] = 'CUR';
      else if (kind[i] === 'fill') tags[i] = 'FILL';
      else if (kind[i] === 'unit') {
        if (t === 'g' && last !== 'QTY') tags[i] = 'FILL';                  // "g" = "ji" unless it follows a number
        else tags[i] = last === 'PRICE' || last === 'CUR' ? 'PER_UNIT' : 'UNIT';
      } else if (TOTAL_MARKS.has(t) && (last === 'PRICE' || last === 'CUR')) tags[i] = 'TOTAL_MARK';
      else if (PER_WORDS.has(t) && (last === 'PER_UNIT' || last === 'PER_MARK')) tags[i] = 'PER_MARK';
      else tags[i] = null;
    }
    last = tags[i];
  }

  // 5. words nobody knows are product names we have not heard of ("tarbooz"); the server's ML would guess
  const out: Tag[] = [];
  let inUnknown = false;
  tags.forEach((g) => {
    if (g) {
      out.push(g);
      inUnknown = false;
    } else {
      out.push(inUnknown ? 'PROD_I' : 'PROD_B');
      inUnknown = true;
    }
  });
  return out;
}
