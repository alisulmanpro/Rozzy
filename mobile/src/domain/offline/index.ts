/** Task 14: sentence -> items without a server. Pure TypeScript, so it also runs in Jest and in a worker. */
import type { ParseResponse, ParsedItem, Unit } from '../nlu';
import { CATALOGUE } from '../catalogue/catalogue.generated';
import { addCalculations, assemble, type ProductFn } from './assemble';
import { tagTokens } from './tagger';
import { PUNJABI_WORDS, tokenize } from './vocab';

/** spelling -> product ids that use it */
const SPELLINGS = new Map<string, string[]>();
for (const p of CATALOGUE) {
  for (const sp of [...p.spellings, ...(p.paSpellings ?? [])]) {
    const key = sp.toLowerCase();
    const ids = SPELLINGS.get(key) ?? [];
    if (!ids.includes(p.id)) ids.push(p.id);
    SPELLINGS.set(key, ids);
  }
}
export const KNOWN_SPELLINGS: ReadonlySet<string> = new Set(SPELLINGS.keys());
const MAX_WORDS = Math.max(...[...SPELLINGS.keys()].map((s) => s.split(' ').length));
const SPOKEN_UNIT: Record<string, Unit> = {};
const LIQUIDS = new Set<string>();
for (const p of CATALOGUE) {
  if (p.spokenUnit) SPOKEN_UNIT[p.id] = p.spokenUnit as Unit;
  if (p.category === 'liquid' || p.category === 'bottle') LIQUIDS.add(p.id);
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** surface -> [product, confidence]. Exact catalogue spelling = 1; one letter off = 0.8 (asks); else unknown. */
export const productFn: ProductFn = (surface) => {
  const ids = SPELLINGS.get(surface);
  if (ids) return ids.length === 1 ? [ids[0], 1] : [ids[0], 0.5];
  if (surface.length >= 5) {
    for (const [sp, spIds] of SPELLINGS) {
      if (editDistanceAtMostOne(surface, sp)) return [spIds[0], 0.8];
    }
  }
  return ['unknown', 0];
};

const matchLen = (tokens: string[], i: number): number => {
  for (let len = Math.min(MAX_WORDS, tokens.length - i); len >= 1; len--) {
    if (SPELLINGS.has(tokens.slice(i, i + len).join(' '))) return len;
  }
  return 0;
};

export function parseOffline(text: string): ParseResponse {
  const tokens = tokenize(text);
  const tags = tagTokens(tokens, matchLen);
  const items: ParsedItem[] = assemble(tokens, tags, productFn, SPOKEN_UNIT, KNOWN_SPELLINGS)
    // a word we do not know, with no number next to it, is noise ("bohat"), not a product
    .filter((it) => it.product !== 'unknown' || it.qty !== null || it.price !== null)
    .map((it) => addCalculations(it, LIQUIDS));
  const punjabi = tokens.filter((t) => PUNJABI_WORDS.has(t)).length;
  return {
    text,
    language_guess: punjabi >= 2 ? 'Roman_Punjabi' : 'Roman_Urdu',
    language_confidence: 0.5,
    items,
    // The phone parser is a rule guess: the shopkeeper always confirms (docs/OFFLINE.md).
    needs_review: true,
    source: 'offline',
  };
}

export { tagTokens, assemble, addCalculations, matchLen as matchLenForTest };
