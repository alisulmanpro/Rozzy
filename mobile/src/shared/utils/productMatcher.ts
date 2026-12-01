import type { LinePricing } from '@/domain/billing';
import { MoneyError, rupeesToPaisa } from '@/domain/money';
import { areSameFamily, parseQuantityMilli } from '@/domain/quantity';
import { areUnitsCompatible, reconcileNluUnit } from '@/shared/utils/units';
import type { ProductRecord } from '@/core/database/repositories/productRepository';
import type { ProductUnit } from '@/shared/data/products';
import type { ParsedItem } from '@/types';

export type MatchStatus =
  | 'exact'
  | 'ambiguous'
  | 'not_found'
  | 'incompatible_unit'
  | 'invalid_price';

export interface ProductMatchResult {
  status: MatchStatus;
  product: ProductRecord | null;
  /** Milli-units in the spoken unit's family (see domain/quantity.ts). 0 unless status is 'exact'. */
  quantityMilli: number;
  /** The unit the shopkeeper said the quantity in (the product's unit when none was said). */
  unit: ProductUnit | null;
  /** The spoken price when there was one, else the catalogue price. Null unless status is 'exact'. */
  pricing: LinePricing | null;
  priceSource: 'spoken' | 'catalogue' | null;
  candidateProducts: ProductRecord[];
  clarificationMessage?: string;
  reason?: string;
}

const EMPTY_MATCH = {
  quantityMilli: 0,
  unit: null,
  pricing: null,
  priceSource: null,
} as const;

/**
 * Normalizes a text string for comparison: lowercase, trim, remove common punctuation,
 * normalize spaces.
 */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks if a candidate name or alias matches a query string.
 */
function isNameOrAliasMatch(product: ProductRecord, query: string): boolean {
  const normQuery = normalizeName(query);
  if (!normQuery) return false;

  const normProdName = normalizeName(product.name);
  if (normProdName === normQuery) return true;

  for (const alias of product.aliases) {
    if (normalizeName(alias) === normQuery) return true;
  }

  return false;
}

/**
 * Matches a parsed NLU item against the active catalogue of products.
 *
 * Rules:
 * 1. If NLU item flagged needs_review or product is 'unknown', never match silently.
 * 2. Look for exact name or alias matches.
 * 3. If multiple distinct products match, report ambiguous.
 * 4. Check unit compatibility via unit reconciliation. If unit is incompatible, report incompatible_unit.
 * 5. Keep the quantity in the unit that was SAID (2 piece stays 2 piece, 500 g stays 500 g).
 *    No conversion to the catalogue unit, so nothing is rounded.
 * 6. Use the SPOKEN price when there is one ("100 rupay kilo k hisab se", or a total).
 *    The catalogue price is used only when no price was said.
 */
export function matchParsedItemToProduct(
  parsedItem: ParsedItem,
  catalogue: ProductRecord[],
): ProductMatchResult {
  const queryProduct = parsedItem.product;

  // Rule 1: Unknown or review-flagged product
  if (!queryProduct || queryProduct.toLowerCase() === 'unknown') {
    return {
      status: 'not_found',
      product: null,
      ...EMPTY_MATCH,
      candidateProducts: [],
      clarificationMessage: 'Yeh cheez catalogue mein nahi mili. Baraye meherbani cheez ka naam dobara batayein.',
      reason: 'Product name is unknown or unparsed.',
    };
  }

  const normQuery = normalizeName(queryProduct);

  // Exact matches on name or alias
  const exactMatches = catalogue.filter((p) => p.isActive && isNameOrAliasMatch(p, normQuery));

  let matchedCandidates = exactMatches;

  // If no exact match, look for sub-phrase or word overlap matches cautiously
  if (matchedCandidates.length === 0) {
    matchedCandidates = catalogue.filter((p) => {
      if (!p.isActive) return false;
      const pName = normalizeName(p.name);
      // match if product name contains query or query contains product name as complete word
      const nameWords = pName.split(' ');
      const queryWords = normQuery.split(' ');
      return (
        nameWords.includes(normQuery) ||
        queryWords.includes(pName) ||
        p.aliases.some((a) => {
          const aWords = normalizeName(a).split(' ');
          return aWords.includes(normQuery) || queryWords.includes(normalizeName(a));
        })
      );
    });
  }

  // 0 candidates -> not found
  if (matchedCandidates.length === 0) {
    return {
      status: 'not_found',
      product: null,
      ...EMPTY_MATCH,
      candidateProducts: [],
      clarificationMessage: `"${queryProduct}" catalogue mein nahi mila. Baraye meherbani cheez dobara batayein.`,
      reason: `No matching active product found for "${queryProduct}".`,
    };
  }

  // >1 candidates -> ambiguous, ask shopkeeper
  if (matchedCandidates.length > 1) {
    const candidateNames = matchedCandidates.map((c) => c.name).join(' ya ');
    return {
      status: 'ambiguous',
      product: null,
      ...EMPTY_MATCH,
      candidateProducts: matchedCandidates,
      clarificationMessage: `Aap ka matlab ${candidateNames} mein se kya hai?`,
      reason: `Multiple products matched "${queryProduct}".`,
    };
  }

  const selected = matchedCandidates[0];

  // Unit and quantity handling
  const rawQty = parsedItem.qty ?? 1;
  const nluUnit = parsedItem.unit;

  let billedUnit: ProductUnit = selected.unit;

  // If NLU supplied a unit, check reconciliation
  if (nluUnit) {
    const recon = reconcileNluUnit(nluUnit);
    if (!recon.isSupported || recon.needsReview || !recon.productUnit) {
      return {
        status: 'incompatible_unit',
        product: selected,
        ...EMPTY_MATCH,
        candidateProducts: [selected],
        clarificationMessage: `${selected.name} ke liye unit "${nluUnit}" samajh nahi aayi. Baraye meherbani unit dobara batayein.`,
        reason: recon.reason || `Unit ${nluUnit} is unsupported or needs review.`,
      };
    }

    if (!areUnitsCompatible(selected.unit, recon.productUnit)) {
      return {
        status: 'incompatible_unit',
        product: selected,
        ...EMPTY_MATCH,
        candidateProducts: [selected],
        clarificationMessage: `${selected.name} ki unit ${selected.unit} hai, magar aap ne ${nluUnit} farmaya. Durust unit batayein.`,
        reason: `Unit mismatch: product is in ${selected.unit}, voice specified ${nluUnit}.`,
      };
    }

    billedUnit = recon.productUnit;
  }

  let quantityMilli: number;
  try {
    quantityMilli = parseQuantityMilli(rawQty, billedUnit);
  } catch (error) {
    return {
      status: 'incompatible_unit',
      product: selected,
      ...EMPTY_MATCH,
      candidateProducts: [selected],
      clarificationMessage: `${selected.name} ki quantity ${rawQty} ${billedUnit} samajh nahi aayi. Baraye meherbani dobara batayein.`,
      reason: error instanceof MoneyError ? error.message : 'Quantity could not be read.',
    };
  }

  // Price: what was said wins; the catalogue price is only the fallback.
  let pricing: LinePricing;
  let priceSource: 'spoken' | 'catalogue';

  if (parsedItem.price !== null && parsedItem.price !== undefined) {
    let spokenPaisa: number;
    try {
      spokenPaisa = rupeesToPaisa(parsedItem.price);
    } catch {
      spokenPaisa = 0;
    }

    if (spokenPaisa <= 0) {
      return {
        status: 'invalid_price',
        product: selected,
        ...EMPTY_MATCH,
        candidateProducts: [selected],
        clarificationMessage: `${selected.name} ka rate samajh nahi aaya. Baraye meherbani rate dobara batayein.`,
        reason: `Spoken price ${parsedItem.price} is not a valid positive amount.`,
      };
    }

    if (parsedItem.price_type === 'total') {
      pricing = { kind: 'total', totalPaisa: spokenPaisa };
    } else {
      // "per_unit": the rate is per price_per (kg, dozen...), else per the unit that was said
      const perRecon = parsedItem.price_per ? reconcileNluUnit(parsedItem.price_per) : null;

      if (perRecon && (!perRecon.isSupported || !perRecon.productUnit)) {
        return {
          status: 'incompatible_unit',
          product: selected,
          ...EMPTY_MATCH,
          candidateProducts: [selected],
          clarificationMessage: `${selected.name} ke rate ki unit "${parsedItem.price_per}" samajh nahi aayi. Baraye meherbani dobara batayein.`,
          reason: perRecon.reason || `Price unit ${parsedItem.price_per} is unsupported.`,
        };
      }

      const priceUnit: ProductUnit = perRecon?.productUnit ?? billedUnit;

      if (!areSameFamily(priceUnit, billedUnit)) {
        return {
          status: 'incompatible_unit',
          product: selected,
          ...EMPTY_MATCH,
          candidateProducts: [selected],
          clarificationMessage: `${selected.name} ki quantity ${billedUnit} mein hai magar rate ${priceUnit} ke hisab se. Baraye meherbani dobara batayein.`,
          reason: `Price unit ${priceUnit} cannot price a quantity in ${billedUnit}.`,
        };
      }

      pricing = { kind: 'per_unit', pricePaisa: spokenPaisa, priceUnit };
    }

    priceSource = 'spoken';
  } else {
    pricing = { kind: 'per_unit', pricePaisa: selected.pricePaisa, priceUnit: selected.unit };
    priceSource = 'catalogue';
  }

  return {
    status: 'exact',
    product: selected,
    quantityMilli,
    unit: billedUnit,
    pricing,
    priceSource,
    candidateProducts: [selected],
  };
}
