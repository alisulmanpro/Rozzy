import type { LinePricing } from '@/domain/billing';
import { MoneyError, rupeesToPaisa } from '@/domain/money';
import { areSameFamily, parseQuantityMilli } from '@/domain/quantity';
import {
  areUnitsCompatible,
  isUnsupportedUnit,
  reconcileNluUnit,
  regionalUnitMessage,
} from '@/shared/utils/units';
import type { ProductRecord } from '@/core/database/repositories/productRepository';
import { catalogueIdToName, type ProductUnit } from '@/shared/data/products';
import type { ParsedItem } from '@/types';

export type MatchStatus =
  | 'exact'
  | 'ambiguous'
  | 'not_found'
  | 'incompatible_unit'
  | 'invalid_price'
  | 'needs_review';

/**
 * Items the NLU is less sure of than this are always confirmed with the shopkeeper.
 * On the synthetic test set (nlu/data/Test.csv) 96% of the right answers score above 0.9,
 * while wrong guesses for words the model does not know ("tarbooz" -> tamatar) score about 0.6-0.85.
 * Revisit with the hand-written test set (Task 5).
 */
export const MIN_CONFIDENCE = 0.9;

export interface MatchOptions {
  /** The shopkeeper already confirmed this item, so do not ask again. */
  reviewConfirmed?: boolean;
}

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
  /** What the shopkeeper said for a product that is not in the shop ("chapati"). Set for 'not_found'. */
  spokenName: string | null;
  clarificationMessage?: string;
  reason?: string;
}

const EMPTY_MATCH = {
  quantityMilli: 0,
  unit: null,
  pricing: null,
  priceSource: null,
  spokenName: null,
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

/** The active products whose name or alias is exactly this phrase (whole phrase, never part of it). */
function findProductsByName(catalogue: ProductRecord[], phrase: string): ProductRecord[] {
  const normalized = normalizeName(phrase);
  if (!normalized) return [];

  return catalogue.filter((p) => p.isActive && isNameOrAliasMatch(p, normalized));
}

/**
 * Products whose name or alias CONTAINS the phrase as whole words ("chawal" -> "Basmati chawal").
 * Only used to ASK the shopkeeper, never to pick silently. The other way round (the phrase contains
 * a short alias, "lal mirch" contains "mirch") is never used: that was bug B1.
 */
function findProductsContaining(catalogue: ProductRecord[], phrase: string): ProductRecord[] {
  const words = normalizeName(phrase).split(' ').filter(Boolean);
  if (words.length === 0) return [];

  const contains = (candidate: string): boolean => {
    const candidateWords = normalizeName(candidate).split(' ');
    for (let start = 0; start + words.length <= candidateWords.length; start += 1) {
      if (words.every((word, offset) => candidateWords[start + offset] === word)) return true;
    }
    return false;
  };

  return catalogue.filter(
    (p) => p.isActive && (contains(p.name) || p.aliases.some(contains)),
  );
}

/**
 * Matches a parsed NLU item against the active catalogue of products.
 *
 * Rules:
 * 1. Find the product by its WHOLE name or alias, never by a part of it. "lal mirch" must not
 *    land on "Hari mirch" just because both contain "mirch" (B1). The NLU returns the catalogue id
 *    ("lal_mirch"); when the shop has no such product, the words the shopkeeper said (`surface`)
 *    are tried too, so the shop's own products ("chapati") can be found.
 * 2. Nothing found -> not_found (the app offers to create a custom item).
 *    More than one product found -> ambiguous.
 * 3. needs_review or confidence below MIN_CONFIDENCE -> needs_review: always ask the shopkeeper,
 *    never add silently (B3). `options.reviewConfirmed` skips this once they said yes.
 * 4. Check unit compatibility via unit reconciliation. If unit is incompatible, report incompatible_unit.
 * 5. Keep the quantity in the unit that was SAID (2 piece stays 2 piece, 500 g stays 500 g).
 *    No conversion to the catalogue unit, so nothing is rounded.
 * 6. Use the SPOKEN price when there is one ("100 rupay kilo k hisab se", or a total).
 *    The catalogue price is used only when no price was said.
 */
export function matchParsedItemToProduct(
  parsedItem: ParsedItem,
  catalogue: ProductRecord[],
  options: MatchOptions = {},
): ProductMatchResult {
  const queryProduct = parsedItem.product?.trim() ?? '';
  const isUnknown = !queryProduct || queryProduct.toLowerCase() === 'unknown';
  const surface = parsedItem.surface?.trim() || null;

  let matchedCandidates = isUnknown ? [] : findProductsByName(catalogue, queryProduct);

  if (matchedCandidates.length === 0 && surface) {
    matchedCandidates = findProductsByName(catalogue, surface);
  }

  // No product has exactly this name: products that contain it ("chawal" -> "Basmati chawal")
  // are only suggested, and the shopkeeper is always asked.
  let onlySuggested = false;
  if (matchedCandidates.length === 0) {
    matchedCandidates = isUnknown ? [] : findProductsContaining(catalogue, queryProduct);
    if (matchedCandidates.length === 0 && surface) {
      matchedCandidates = findProductsContaining(catalogue, surface);
    }
    onlySuggested = matchedCandidates.length > 0;
  }

  // 0 candidates -> not found
  if (matchedCandidates.length === 0) {
    const spokenName = surface ?? (isUnknown ? null : catalogueIdToName(queryProduct));

    return {
      status: 'not_found',
      product: null,
      ...EMPTY_MATCH,
      spokenName,
      candidateProducts: [],
      clarificationMessage: spokenName
        ? `"${spokenName}" catalogue mein nahi mila.`
        : 'Yeh cheez catalogue mein nahi mili. Baraye meherbani cheez ka naam dobara batayein.',
      reason: isUnknown
        ? 'Product name is unknown or unparsed.'
        : `No matching active product found for "${queryProduct}".`,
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
      reason: `Multiple products matched "${queryProduct || surface}".`,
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
        clarificationMessage: isUnsupportedUnit(nluUnit)
          ? regionalUnitMessage(selected.name, nluUnit)
          : `${selected.name} ke liye unit "${nluUnit}" samajh nahi aayi. Baraye meherbani unit dobara batayein.`,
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
          clarificationMessage: isUnsupportedUnit(parsedItem.price_per)
            ? regionalUnitMessage(selected.name, parsedItem.price_per)
            : `${selected.name} ke rate ki unit "${parsedItem.price_per}" samajh nahi aayi. Baraye meherbani dobara batayein.`,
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

  // The NLU is not sure (or says "ask"), or the name was only a partial match:
  // ask the shopkeeper, never add silently. Done last so unusable items get their own message.
  if (!options.reviewConfirmed) {
    const lowConfidence =
      typeof parsedItem.confidence === 'number' && parsedItem.confidence < MIN_CONFIDENCE;

    if (parsedItem.needs_review || lowConfidence || onlySuggested) {
      return {
        status: 'needs_review',
        product: selected,
        ...EMPTY_MATCH,
        candidateProducts: [selected],
        clarificationMessage: `Kya aap ka matlab ${selected.name} hai? Haan ya nahi bolein.`,
        reason: parsedItem.needs_review
          ? 'The NLU flagged this item for review.'
          : onlySuggested
            ? `"${queryProduct || surface}" is only part of the name "${selected.name}".`
            : `NLU confidence ${parsedItem.confidence} is below ${MIN_CONFIDENCE}.`,
      };
    }
  }

  return {
    status: 'exact',
    product: selected,
    quantityMilli,
    unit: billedUnit,
    pricing,
    priceSource,
    spokenName: null,
    candidateProducts: [selected],
  };
}
