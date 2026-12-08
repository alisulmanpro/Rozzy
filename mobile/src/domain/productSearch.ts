/**
 * Finding products by what was said (Task 7: split out of productMatcher.ts).
 * Whole names and aliases only, never part of a word (B1).
 */
import type { ProductRecord } from '@/domain/records';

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
export function findProductsByName(catalogue: ProductRecord[], phrase: string): ProductRecord[] {
  const normalized = normalizeName(phrase);
  if (!normalized) return [];

  return catalogue.filter((p) => p.isActive && isNameOrAliasMatch(p, normalized));
}

/**
 * Products whose name or alias CONTAINS the phrase as whole words ("chawal" -> "Basmati chawal").
 * Only used to ASK the shopkeeper, never to pick silently. The other way round (the phrase contains
 * a short alias, "lal mirch" contains "mirch") is never used: that was bug B1.
 */
export function findProductsContaining(catalogue: ProductRecord[], phrase: string): ProductRecord[] {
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
