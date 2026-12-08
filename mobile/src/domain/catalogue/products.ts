import { CATALOGUE, type CatalogueEntry } from '@/domain/catalogue/catalogue.generated';

export type ProductUnit = 'kg' | 'gram' | 'litre' | 'dozen' | 'piece' | 'packet' | 'pao';

export type Product = {
  /** Canonical catalogue id, the same string the NLU returns as `product` ("lal_mirch"). */
  id: string;
  name: string;
  aliases: string[];
  /** Demo price in rupees per `unit`. */
  price: number;
  unit: ProductUnit;
};

export const UNITS: ProductUnit[] = ['kg', 'gram', 'litre', 'dozen', 'piece', 'packet', 'pao'];

/** "lal_mirch" -> "lal mirch": how the canonical id is written as a spoken name. */
export function catalogueIdToName(id: string): string {
  return id.replace(/_/g, ' ');
}

/**
 * Every other way a shopkeeper may name this product: the canonical id (so what the NLU
 * returns always matches), all Roman Urdu and Punjabi spellings. Lower case, no duplicates,
 * without the display name itself.
 */
export function catalogueAliases(entry: CatalogueEntry): string[] {
  const own = entry.name.trim().toLowerCase();
  const all = [catalogueIdToName(entry.id), ...entry.spellings, ...(entry.paSpellings ?? [])]
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(all)].filter((value) => value !== own);
}

export function catalogueEntryById(id: string): CatalogueEntry | null {
  return CATALOGUE.find((entry) => entry.id === id) ?? null;
}

/** The products every new shop starts with (built from catalogue/products.json). */
export const products: Product[] = CATALOGUE.map((entry) => ({
  id: entry.id,
  name: entry.name,
  aliases: catalogueAliases(entry),
  price: entry.price,
  unit: entry.unit,
}));
