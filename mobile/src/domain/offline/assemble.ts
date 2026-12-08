/** Port of split_items / split_names / assemble / add_calculations from nlu/src/rozzy_nlu/vocab.py. */
import type { ParsedItem, Unit } from '../nlu';
import { FACTOR, FAMILY, MIN_CONFIDENCE, UNIT_LEX, parseNumber } from './vocab';

export type Tag =
  | 'QTY' | 'UNIT' | 'PROD_B' | 'PROD_I' | 'PRICE' | 'CUR' | 'CONJ' | 'PER_UNIT' | 'PER_MARK' | 'TOTAL_MARK' | 'FILL' | 'O';

const isProd = (t: Tag) => t === 'PROD_B' || t === 'PROD_I';

export function splitItems(seg: number[], tags: Tag[]): number[][] {
  const groups: number[][] = [];
  let cur: number[] = [];
  let prev: Tag | null = null;
  const has = { prod: false, qty: false, price: false };
  const startNew = () => {
    groups.push(cur);
    cur = [];
    has.prod = has.qty = has.price = false;
  };
  for (const i of seg) {
    const g = tags[i];
    if (g === 'PROD_B' && has.prod) startNew();
    else if (g === 'PROD_I' && has.prod && !(prev && isProd(prev))) startNew();
    else if (g === 'QTY' && prev !== 'QTY' && (has.qty || (has.prod && has.price))) startNew();
    else if (g === 'PRICE' && prev !== 'PRICE' && has.price) startNew();
    cur.push(i);
    if (isProd(g)) has.prod = true;
    else if (g === 'QTY') has.qty = true;
    else if (g === 'PRICE') has.price = true;
    prev = g;
  }
  groups.push(cur);
  return groups.filter((g) => g.length > 0);
}

/** ["ata","chawal","cheeni"] -> pieces when every piece is a known spelling; null for one known name. */
export function splitNames(words: string[], known: ReadonlySet<string>): string[][] | null {
  if (known.has(words.join(' '))) return null;
  const n = words.length;
  const best: (string[][] | null)[] = new Array(n + 1).fill(null);
  best[0] = [];
  for (let end = 1; end <= n; end++) {
    for (let start = 0; start < end; start++) {
      const prevBest = best[start];
      if (prevBest && known.has(words.slice(start, end).join(' '))) {
        const cand = [...prevBest, words.slice(start, end)];
        const b = best[end];
        if (!b || cand.length < b.length) best[end] = cand;
      }
    }
  }
  const r = best[n];
  return r && r.length > 1 ? r : null;
}

function groupsOf(tokens: string[], tags: Tag[], known: ReadonlySet<string>): number[][] {
  const segments: number[][] = [];
  let cur: number[] = [];
  tags.forEach((g, i) => {
    if (g === 'CONJ') {
      segments.push(cur);
      cur = [];
    } else cur.push(i);
  });
  segments.push(cur);
  const out: number[][] = [];
  for (const seg of segments) {
    for (const grp of splitItems(seg, tags)) {
      const prod = grp.filter((i) => isProd(tags[i]));
      const pieces = prod.length > 1 && known.size ? splitNames(prod.map((i) => tokens[i]), known) : null;
      if (!pieces) {
        out.push(grp);
        continue;
      }
      const first = prod[0];
      const last = prod[prod.length - 1];
      let k = 0;
      pieces.forEach((piece, n) => {
        const idx = prod.slice(k, k + piece.length);
        k += piece.length;
        const before = n === 0 ? grp.filter((i) => i < first) : [];
        const after = n === pieces.length - 1 ? grp.filter((i) => i > last) : [];
        out.push([...before, ...idx, ...after]);
      });
    }
  }
  return out;
}

export type ProductFn = (surface: string) => [string, number];
export type CatalogueInfo = { spokenUnit: Record<string, Unit>; liquids: ReadonlySet<string> };

export function assemble(
  tokens: string[], tags: Tag[], productFn: ProductFn, spokenUnit: Record<string, Unit>,
  known: ReadonlySet<string> = new Set(),
): ParsedItem[] {
  const items: ParsedItem[] = [];
  for (const grp of groupsOf(tokens, tags, known)) {
    const pick = (tag: Tag) => grp.filter((i) => tags[i] === tag).map((i) => tokens[i]);
    const prod = grp.filter((i) => isProd(tags[i])).map((i) => tokens[i]);
    if (!prod.length) continue;
    let review = false;
    const [product, conf] = productFn(prod.join(' '));
    if (product === 'unknown' || conf < MIN_CONFIDENCE) review = true;
    const qty = pick('QTY').length ? parseNumber(pick('QTY')) : null;
    const price = pick('PRICE').length ? parseNumber(pick('PRICE')) : null;
    if ((pick('QTY').length && qty === null) || (pick('PRICE').length && price === null)) review = true;
    let unit: Unit | null = null;
    if (pick('UNIT').length) {
      unit = UNIT_LEX[pick('UNIT')[0]] ?? null;
      review = review || unit === null;
    } else if (qty !== null) {
      unit = spokenUnit[product] ?? null;
      review = review || unit === null;
    }
    let priceType: ParsedItem['price_type'] = null;
    let pricePer: Unit | null = null;
    if (price !== null) {
      // D1: "ki/ka/ke" is a total only when no quantity was said; with a quantity it is the rate.
      priceType = pick('TOTAL_MARK').length && qty === null ? 'total' : 'per_unit';
      if (priceType === 'per_unit') {
        if (pick('PER_UNIT').length) {
          pricePer = UNIT_LEX[pick('PER_UNIT')[0]] ?? null;
          review = review || pricePer === null;
        } else if (unit !== null) pricePer = unit;
      }
    }
    items.push({
      product, surface: prod.join(' '), qty, unit, price, price_type: priceType, price_per: pricePer,
      qty_base: null, unit_price: null, line_total: null,
      confidence: Math.round(conf * 1000) / 1000, needs_review: review,
    });
  }
  return items;
}

const money = (x: number) => Math.round(x * 100 + 1e-7) / 100;
const baseUnitOf = (family: string, product: string, liquids: ReadonlySet<string>) =>
  family === 'bulk' ? (liquids.has(product) ? 'L' : 'kg') : family === 'count' ? 'piece' : 'packet';

/** Billing maths is plain code, never a guess. */
export function addCalculations(item: ParsedItem, liquids: ReadonlySet<string>): ParsedItem {
  const { qty: q, unit: u, price: p, price_type: pt, price_per: pp } = item;
  item.qty_base = null;
  item.unit_price = null;
  item.line_total = null;
  if (q !== null && u && u in FACTOR) {
    item.qty_base = { value: Math.round(q * FACTOR[u] * 1e6) / 1e6, unit: baseUnitOf(FAMILY[u], item.product, liquids) };
  }
  if (p === null) return item;
  if (pt === 'per_unit' && pp && pp in FACTOR) {
    const up = p / FACTOR[pp];
    const fam = FAMILY[pp];
    item.unit_price = { value: money(up), per: baseUnitOf(fam, item.product, liquids) };
    if (item.qty_base) {
      if (u && FAMILY[u] === fam) item.line_total = money(up * item.qty_base.value);
      else item.needs_review = true;
    }
  } else if (pt === 'total') {
    item.line_total = money(p);
    if (item.qty_base && item.qty_base.value) {
      item.unit_price = { value: money(p / item.qty_base.value), per: item.qty_base.unit };
    }
  }
  return item;
}
