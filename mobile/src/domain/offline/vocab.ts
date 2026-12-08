/**
 * Task 14: the rule part of the NLU, ported from nlu/src/rozzy_nlu/vocab.py.
 * Same word lists, same maths. tests/offlineParser.test.ts and nlu/tests/test_offline_fixtures.py
 * run the same cases (nlu/tests/fixtures/offline_cases.json) so the two cannot drift apart silently.
 */
import type { Unit } from '../nlu';

export const SMALL: Record<string, number> = {
  aik: 1, ek: 1, ik: 1, do: 2, teen: 3, tin: 3, tinn: 3, char: 4, chaar: 4, panch: 5, paanch: 5, panj: 5,
  chhe: 6, chheh: 6, chay: 6, saat: 7, satt: 7, aath: 8, atth: 8, nau: 9, das: 10,
};
export const TENS: Record<string, number> = {
  bees: 20, vee: 20, veeh: 20, tees: 30, tih: 30, tee: 30, chalees: 40, chaali: 40, chalis: 40,
  pachas: 50, pachaas: 50, panjah: 50, saath: 60, sattar: 70, assi: 80, nabbay: 90, nabbe: 90, navve: 90,
};
export const FRAC: Record<string, number> = {
  aadha: 0.5, adha: 0.5, paun: 0.75, paune: 0.75, sawa: 1.25, dedh: 1.5, dhai: 2.5, dhaai: 2.5,
};

const DIGITS = /^\d+(\.\d+)?$/;
export const isDigits = (t: string) => DIGITS.test(t);
export const isNumberWord = (t: string) => t in SMALL || t in TENS || t in FRAC || t === 'sau' || t === 'hazaar';
export const isNumberToken = (t: string) => isDigits(t) || isNumberWord(t);

const clean = (v: number) => (Number.isInteger(v) ? v : Math.round(v * 1e6) / 1e6);

/** ['do','sau','pachas'] -> 250 ; ['dedh'] -> 1.5 ; ['2.5'] -> 2.5 ; an unknown word -> null */
export function parseNumber(tokens: string[]): number | null {
  const toks = tokens.map((t) => t.toLowerCase());
  if (toks.length === 1 && isDigits(toks[0])) return clean(parseFloat(toks[0]));
  let total = 0;
  let cur = 0;
  let seen = false;
  for (const t of toks) {
    if (t in SMALL || t in TENS || t in FRAC) {
      cur += SMALL[t] ?? TENS[t] ?? FRAC[t];
      seen = true;
    } else if (t === 'sau') {
      cur = (cur || 1) * 100;
      seen = true;
    } else if (t === 'hazaar') {
      total += (cur || 1) * 1000;
      cur = 0;
      seen = true;
    } else return null;
  }
  return seen ? clean(total + cur) : null;
}

export const UNIT_LEX: Record<string, Unit> = {
  kilo: 'kg', kg: 'kg', kilogram: 'kg', gram: 'g', gm: 'g', g: 'g', litre: 'L', liter: 'L', ltr: 'L',
  dozen: 'dozen', darjan: 'dozen', dargen: 'dozen', darzan: 'dozen', piece: 'piece', pcs: 'piece', adad: 'piece',
  packet: 'packet', pack: 'packet', pkt: 'packet', pao: 'pao', chhatank: 'chhatank', chhattank: 'chhatank',
  seer: 'seer', ser: 'seer', mann: 'mann', man: 'mann', ton: 'ton',
};
export const FACTOR: Record<string, number> = {
  kg: 1, g: 0.001, pao: 0.25, chhatank: 0.0625, seer: 1, mann: 40, ton: 1000, L: 1, dozen: 12, piece: 1, packet: 1,
};
export const FAMILY: Record<string, 'bulk' | 'count' | 'packet'> = {
  kg: 'bulk', g: 'bulk', pao: 'bulk', chhatank: 'bulk', seer: 'bulk', mann: 'bulk', ton: 'bulk', L: 'bulk',
  dozen: 'count', piece: 'count', packet: 'packet',
};

export const CURRENCY = new Set(['rupee', 'rupe', 'rupay', 'rs', 'rupaye', 'rupey', 'rupai']);
export const CONJ_WORDS = new Set(['aur', 'or', 'aor', 'te', 'ate', 'ta', ',', '،']);
export const TOTAL_MARKS = new Set(['ki', 'ka', 'ke', 'di', 'da', 'de']);
export const PUNJABI_WORDS = new Set([
  'te', 'ate', 'di', 'da', 'naal', 'ik', 'panj', 'panjah', 'veere', 'paaji', 'vee', 'veeh', 'tih', 'atth', 'satt',
  'deo', 'chahida', 'navve', 'chaali',
]);

/** Below this a product guess is flagged "ask the shopkeeper" (same number as nlu/vocab.py). */
export const MIN_CONFIDENCE = 0.9;

export function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/([,،])/g, ' $1 ').split(/\s+/).filter(Boolean);
}
