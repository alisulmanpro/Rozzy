import type { ParsedItem } from '@/types';

/**
 * Builds a ParsedItem the way the NLU backend returns it.
 * Every field the tests care about is passed explicitly; the rest default to null.
 */
export function makeParsedItem(
  fields: Pick<ParsedItem, 'product' | 'qty' | 'unit' | 'confidence' | 'needs_review'>,
): ParsedItem {
  return {
    price: null,
    price_type: null,
    price_per: null,
    qty_base: null,
    unit_price: null,
    line_total: null,
    ...fields,
  };
}
