// Builds src/domain/catalogue/catalogue.generated.ts from ../catalogue/products.json.
// The app can not import a file outside mobile/ (Metro and EAS only see this folder),
// so the data is copied in as TypeScript. The NLU reads the same JSON directly.
//
//   pnpm run catalogue:sync    write the file
//   pnpm run catalogue:check   fail if the file is out of date (CI runs this inside the tests too)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../../catalogue/products.json');
const target = resolve(here, '../src/domain/catalogue/catalogue.generated.ts');

export function buildCatalogueModule(json) {
  const products = JSON.parse(json).products;
  const rows = products.map((p) => `  ${JSON.stringify(p)},`).join('\n');

  return `// AUTO-GENERATED from catalogue/products.json by scripts/sync-catalogue.mjs. Do not edit by hand.
// To change a product: edit catalogue/products.json, then run \`pnpm run catalogue:sync\`.
import type { ProductUnit } from './products';

export type CatalogueCategory =
  | 'grain'
  | 'spice'
  | 'veg'
  | 'liquid'
  | 'bottle'
  | 'dairy'
  | 'dozen'
  | 'mombatti'
  | 'piece_goods'
  | 'packaged';

export type CatalogueEntry = {
  /** Canonical id. The NLU returns exactly this as \`product\`. */
  id: string;
  name: string;
  category: CatalogueCategory;
  unit: ProductUnit;
  /** Demo price in rupees per \`unit\`. The shopkeeper edits it. */
  price: number;
  /** Unit meant when only a count is said ("2 ande"). */
  spokenUnit?: ProductUnit;
  /** Roman Urdu spellings. */
  spellings: string[];
  /** Extra Roman Punjabi spellings. */
  paSpellings?: string[];
};

export const CATALOGUE: readonly CatalogueEntry[] = [
${rows}
];
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const next = buildCatalogueModule(readFileSync(source, 'utf8'));

  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8');
    } catch {
      // missing file counts as out of date
    }
    if (current !== next) {
      console.error('catalogue.generated.ts is out of date. Run: pnpm run catalogue:sync');
      process.exit(1);
    }
    console.log('catalogue.generated.ts is up to date.');
  } else {
    writeFileSync(target, next);
    console.log('wrote', target);
  }
}
