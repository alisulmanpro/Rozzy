import type { ProductRecord } from '@/core/database/repositories/productRepository';
import type { ParsedItem } from '@/types';

/**
 * Builds a ParsedItem the way the NLU backend returns it.
 * Every field the tests care about is passed explicitly; the rest default to null.
 */
export function makeParsedItem(
  fields: Pick<ParsedItem, 'product' | 'qty' | 'unit' | 'confidence' | 'needs_review'> &
    Partial<ParsedItem>,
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

/**
 * Builds a catalogue product. Money is in paisa and stock in milli-units
 * (kg/litre: 1000 = 1 unit, see src/domain/quantity.ts).
 */
export function makeProduct(
  fields: Pick<ProductRecord, 'id' | 'name'> & Partial<ProductRecord>,
): ProductRecord {
  return {
    shop_id: 's1',
    aliases: [],
    barcode: null,
    unit: 'kg',
    pricePaisa: 10000,
    stockMilli: 100000,
    lowStockMilli: 10000,
    isActive: true,
    createdAt: '',
    updatedAt: '',
    ...fields,
  };
}
