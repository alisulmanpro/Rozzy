/**
 * "Custom item banao": what the shopkeeper said is not in the shop's product list, so the app
 * offers a small form (name + rate + unit) instead of only "dobara bolo".
 * The form is prefilled from what was said (or from the catalogue when the product is a known
 * catalogue product the shop does not have yet).
 */
import { MoneyError, paisaToInputText, rupeesToPaisa } from '@/domain/money';
import type { CreateProductInput } from '@/core/database/repositories/productRepository';
import {
  catalogueEntryById,
  catalogueIdToName,
  type ProductUnit,
} from '@/shared/data/products';
import { normalizeName } from '@/shared/utils/productMatcher';
import { reconcileNluUnit } from '@/shared/utils/units';
import type { ParsedItem } from '@/types';

export type CustomItemDraft = {
  name: string;
  unit: ProductUnit;
  /** Rupees per `unit`, as typed. */
  rateText: string;
};

export type CustomItemResult =
  | { ok: true; input: CreateProductInput }
  | { ok: false; error: string };

/** "chapati" -> "Chapati", "lal MIRCH" -> "Lal mirch" (same look as the catalogue names). */
export function toDisplayName(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ').toLowerCase();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : '';
}

/** The name to prefill: the catalogue name for a known product, else the words that were said. */
function draftName(item: ParsedItem, spokenName: string | null): string {
  const known = item.product && item.product !== 'unknown' ? catalogueEntryById(item.product) : null;
  if (known) return known.name;

  if (spokenName) return toDisplayName(spokenName);
  if (item.product && item.product !== 'unknown') return toDisplayName(catalogueIdToName(item.product));
  return '';
}

export function draftFromSpoken(item: ParsedItem, spokenName: string | null): CustomItemDraft {
  const known = item.product && item.product !== 'unknown' ? catalogueEntryById(item.product) : null;
  const spokenUnit = reconcileNluUnit(item.unit).productUnit;
  const unit: ProductUnit = known?.unit ?? spokenUnit ?? 'piece';

  // A rate said per the same unit is the best rate to prefill.
  let rateText = '';
  const perUnit = item.price_type === 'per_unit' && item.price !== null && item.price > 0;
  const rateUnit = reconcileNluUnit(item.price_per).productUnit ?? spokenUnit;

  if (perUnit && rateUnit === unit) {
    try {
      rateText = paisaToInputText(rupeesToPaisa(item.price as number));
    } catch {
      rateText = '';
    }
  } else if (known) {
    rateText = paisaToInputText(rupeesToPaisa(known.price));
  }

  return { name: draftName(item, spokenName), unit, rateText };
}

/** Checks the form and builds the product to save. Messages are for the shopkeeper. */
export function customItemToProductInput(
  draft: CustomItemDraft,
  spokenName: string | null,
): CustomItemResult {
  const name = draft.name.trim().replace(/\s+/g, ' ');

  if (!name) {
    return { ok: false, error: 'Item ka naam likhein.' };
  }

  let pricePaisa: number;
  try {
    pricePaisa = rupeesToPaisa(draft.rateText, 'rate');
  } catch (error) {
    if (error instanceof MoneyError) {
      return { ok: false, error: 'Rate sahi likhein (jaise 120 ya 99.50).' };
    }
    throw error;
  }

  if (pricePaisa <= 0) {
    return { ok: false, error: 'Rate zero se zyada hona chahiye.' };
  }

  // The words that were said become an alias, so the next time it matches by itself.
  const aliases: string[] = [];
  if (spokenName) {
    const spoken = normalizeName(spokenName);
    if (spoken && spoken !== normalizeName(name)) aliases.push(spoken);
  }

  return { ok: true, input: { name, aliases, unit: draft.unit, pricePaisa } };
}
