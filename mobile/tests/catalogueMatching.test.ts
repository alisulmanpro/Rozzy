/**
 * Task 3: one product list for the NLU and the app, no wrong silent matches.
 *  B1  "lal mirch" must never become "Hari mirch"
 *  B2  the NLU list and the app list are the same list
 *  B3  needs_review / low confidence is always asked, never added silently
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { randomUUID } from 'node:crypto';

import { DATABASE_VERSION, INITIAL_SCHEMA_SQL } from '@/core/database/schema';
import { getDatabase } from '@/core/database/database';
import { listProducts } from '@/core/database/repositories/productRepository';
import { seedShopCatalogue } from '@/core/database/repositories/catalogueSeeder';
import { CATALOGUE } from '@/shared/data/catalogue.generated';
import { UNITS, catalogueAliases, products } from '@/shared/data/products';
import {
  MIN_CONFIDENCE,
  matchParsedItemToProduct,
} from '@/shared/utils/productMatcher';
import { buildPendingItem } from '@/shared/utils/voiceCart';

import { makeParsedItem, makeProduct } from './helpers/fixtures';
import { createExpoDbAdapter, openMemoryDb, type RawDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => require('crypto').randomUUID(),
}));

jest.mock('@/core/database/database', () => ({
  getDatabase: jest.fn(),
}));

const CATALOGUE_JSON = path.resolve(__dirname, '../../catalogue/products.json');

function say(fields: Partial<Parameters<typeof makeParsedItem>[0]> & { product: string }) {
  return makeParsedItem({ qty: 1, unit: 'kg', confidence: 0.99, needs_review: false, ...fields });
}

describe('catalogue/products.json', () => {
  const file = JSON.parse(readFileSync(CATALOGUE_JSON, 'utf8')) as { products: typeof CATALOGUE };

  it('has the 55 products (39 NLU + 16 app-only)', () => {
    expect(file.products).toHaveLength(55);
    expect(products).toHaveLength(55);
  });

  it('the app copy (catalogue.generated.ts) is up to date: run `pnpm run catalogue:sync` if this fails', () => {
    // exits with code 1 (and throws here) when the generated file differs from catalogue/products.json
    expect(() =>
      execFileSync(process.execPath, ['scripts/sync-catalogue.mjs', '--check'], {
        cwd: path.resolve(__dirname, '..'),
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  it('ids are lower snake_case and unique, names are unique', () => {
    const ids = file.products.map((p) => p.id);
    const names = file.products.map((p) => p.name.toLowerCase());

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it('every product has a valid unit, a demo price and at least one spelling', () => {
    for (const p of file.products) {
      expect(UNITS).toContain(p.unit);
      if (p.spokenUnit) expect(UNITS).toContain(p.spokenUnit);
      expect(p.price).toBeGreaterThan(0);
      expect(p.spellings.length).toBeGreaterThan(0);
    }
  });

  it('no spelling belongs to two products (that would be a silent wrong match)', () => {
    const owner = new Map<string, string>();

    for (const p of file.products) {
      for (const spelling of [...p.spellings, ...(p.paSpellings ?? [])]) {
        const key = spelling.toLowerCase();
        expect({ spelling: key, owner: owner.get(key) ?? p.id }).toEqual({ spelling: key, owner: p.id });
        owner.set(key, p.id);
      }
    }
  });

  it('a bare "mirch" is not a spelling of any product (lal, hari and shimla differ)', () => {
    for (const p of file.products) {
      expect(catalogueAliases(p)).not.toContain('mirch');
    }
  });
});

describe('contract: what the NLU says -> the right app product (B2)', () => {
  let rawDb: RawDb;
  let seeded: Awaited<ReturnType<typeof listProducts>>;

  beforeEach(async () => {
    rawDb = openMemoryDb();
    rawDb.exec(INITIAL_SCHEMA_SQL);
    rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);
    rawDb.exec(`
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop1', 'Test Shop', datetime('now'), datetime('now'));
      INSERT INTO device_settings (setting_key, setting_value, updated_at) VALUES ('active_shop_id', 'shop1', datetime('now'));
    `);
    (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(rawDb));

    await seedShopCatalogue('shop1');
    seeded = await listProducts('');
  });

  it('a new shop is seeded with all 55 products', () => {
    expect(seeded).toHaveLength(55);
  });

  it.each(CATALOGUE.map((entry) => [entry.id, entry] as const))(
    'NLU product id %s finds exactly its own product',
    (id, entry) => {
      const match = matchParsedItemToProduct(say({ product: id, unit: null }), seeded);

      expect(match.status).toBe('exact');
      expect(match.product?.name).toBe(entry.name);
      expect(match.product?.unit).toBe(entry.unit);
    },
  );

  it('every spelling of every product (what was said) finds its own product, and is asked about', () => {
    for (const entry of CATALOGUE) {
      for (const spelling of [...entry.spellings, ...(entry.paSpellings ?? [])]) {
        // the NLU did not know the word: product "unknown", but it reports what was said
        const unknown = say({
          product: 'unknown',
          surface: spelling,
          unit: null,
          confidence: 0.3,
          needs_review: true,
        });

        const asked = matchParsedItemToProduct(unknown, seeded);
        expect({ spelling, status: asked.status, product: asked.product?.name }).toEqual({
          spelling,
          status: 'needs_review',
          product: entry.name,
        });

        const confirmed = matchParsedItemToProduct(unknown, seeded, { reviewConfirmed: true });
        expect({ spelling, status: confirmed.status, product: confirmed.product?.name }).toEqual({
          spelling,
          status: 'exact',
          product: entry.name,
        });
      }
    }
  });

  it('seeding twice adds nothing, and a shop with the old 37 products only gets the missing ones', async () => {
    expect(await seedShopCatalogue('shop1')).toBe(0);

    // an older install: some products already there under their old names
    rawDb.exec(`DELETE FROM products;`);
    for (const name of ['Ata', 'Pyaaz', 'Chai patti', 'Hari mirch']) {
      rawDb.exec(`
        INSERT INTO products (id, shop_id, name, aliases_json, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
        VALUES ('${randomUUID()}', 'shop1', '${name}', '["mirch"]', 'kg', 10000, 0, 0, 1, datetime('now'), datetime('now'));
      `);
    }

    expect(await seedShopCatalogue('shop1')).toBe(55 - 4);
    const names = (await listProducts('')).map((p) => p.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length); // no duplicates
  });
});

describe('B1: "lal mirch" is never "Hari mirch"', () => {
  const hari = makeProduct({ id: 'hari', name: 'Hari mirch', aliases: ['mirch'], unit: 'kg' });
  const shimla = makeProduct({ id: 'shimla', name: 'Shimla mirch', aliases: ['shimla'], unit: 'kg' });
  const lal = makeProduct({ id: 'lal', name: 'Lal mirch', aliases: ['lal mirch'], unit: 'kg' });

  it('with only Hari mirch in the shop (old alias "mirch"), "lal mirch" is not found', () => {
    const match = matchParsedItemToProduct(say({ product: 'lal_mirch', surface: 'lal mirch', qty: 1 }), [hari]);

    expect(match.status).toBe('not_found');
    expect(match.product).toBeNull();
    expect(match.spokenName).toBe('lal mirch');
  });

  it('with all three in the shop, "lal mirch" finds Lal mirch and "hari mirch" finds Hari mirch', () => {
    const shop = [hari, shimla, lal];

    expect(matchParsedItemToProduct(say({ product: 'lal_mirch' }), shop).product?.id).toBe('lal');
    expect(matchParsedItemToProduct(say({ product: 'hari_mirch' }), shop).product?.id).toBe('hari');
    expect(matchParsedItemToProduct(say({ product: 'shimla_mirch' }), shop).product?.id).toBe('shimla');
  });

  it('a bare "mirch" with seeded products asks which one (never picks)', () => {
    const shop = [
      makeProduct({ id: 'hari', name: 'Hari mirch' }),
      makeProduct({ id: 'shimla', name: 'Shimla mirch' }),
      makeProduct({ id: 'lal', name: 'Lal mirch' }),
    ];
    const match = matchParsedItemToProduct(say({ product: 'unknown', surface: 'mirch', needs_review: true }), shop);

    expect(match.status).toBe('ambiguous');
    expect(match.product).toBeNull();
    expect(match.candidateProducts.map((p) => p.id).sort()).toEqual(['hari', 'lal', 'shimla']);
  });

  it('a name inside a longer name is only suggested, never picked: "chawal" -> "Basmati chawal"?', () => {
    const basmati = makeProduct({ id: 'b', name: 'Basmati chawal', aliases: ['basmati'] });
    const match = matchParsedItemToProduct(say({ product: 'chawal' }), [basmati]);

    expect(match.status).toBe('needs_review');
    expect(match.product?.id).toBe('b');
    expect(match.quantityMilli).toBe(0);
  });

  it('an exact name beats a longer name: "ata" is Ata, not "Makki ka ata"', () => {
    const ata = makeProduct({ id: 'ata', name: 'Ata', aliases: ['atta'] });
    const makki = makeProduct({ id: 'makki', name: 'Makki ka ata' });

    expect(matchParsedItemToProduct(say({ product: 'ata' }), [ata, makki]).product?.id).toBe('ata');
  });
});

describe('B3: needs_review and low confidence are always asked', () => {
  const ata = makeProduct({ id: 'ata', name: 'Ata', unit: 'kg', pricePaisa: 4000 });

  it('needs_review = true is not added silently, even for a known product', () => {
    const match = matchParsedItemToProduct(say({ product: 'ata', needs_review: true }), [ata]);

    expect(match.status).toBe('needs_review');
    expect(match.product?.id).toBe('ata');
    expect(match.pricing).toBeNull();
    expect(match.clarificationMessage).toMatch(/Ata/);
  });

  it.each([0.3, 0.62, 0.83, 0.8999])('confidence %p (below %p) is asked', (confidence) => {
    expect(MIN_CONFIDENCE).toBe(0.9);
    expect(matchParsedItemToProduct(say({ product: 'ata', confidence }), [ata]).status).toBe('needs_review');
  });

  it.each([0.9, 0.95, 1])('confidence %p is trusted', (confidence) => {
    expect(matchParsedItemToProduct(say({ product: 'ata', confidence }), [ata]).status).toBe('exact');
  });

  it('a wrong guess for an unknown word ("tarbooz" -> tamatar, 0.83) is asked, not added', () => {
    const tamatar = makeProduct({ id: 't', name: 'Tamatar' });
    const match = matchParsedItemToProduct(
      say({ product: 'tamatar', surface: 'tarbooz', confidence: 0.83 }),
      [tamatar],
    );

    expect(match.status).toBe('needs_review');
  });

  it('once the shopkeeper says yes (reviewConfirmed) the same item is added with its spoken quantity and price', () => {
    const item = say({
      product: 'ata',
      qty: 3,
      unit: 'kg',
      price: 100,
      price_type: 'per_unit',
      price_per: 'kg',
      confidence: 0.6,
      needs_review: true,
    });

    expect(matchParsedItemToProduct(item, [ata]).status).toBe('needs_review');

    const pending = buildPendingItem(ata, item);
    expect(pending).not.toBeNull();
    expect(pending?.quantityMilli).toBe(3000);
    expect(pending?.pricing).toEqual({ kind: 'per_unit', pricePaisa: 10000, priceUnit: 'kg' });
  });

  it('a unit the app cannot bill gets its own message even when review is flagged', () => {
    const match = matchParsedItemToProduct(say({ product: 'ata', unit: 'mann', needs_review: true }), [ata]);

    expect(match.status).toBe('incompatible_unit');
  });

  it('the shop\'s own product is found by what was said (surface) when the NLU says "unknown"', () => {
    const chapati = makeProduct({ id: 'c', name: 'Chapati', aliases: [], unit: 'piece' });
    const match = matchParsedItemToProduct(
      say({ product: 'unknown', surface: 'chapati', unit: 'piece', confidence: 0.4, needs_review: true }),
      [chapati],
    );

    expect(match.status).toBe('needs_review');
    expect(match.product?.id).toBe('c');
  });

  it('unknown product with nothing the shop knows -> not_found with the spoken name', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'unknown', surface: 'chapati', needs_review: true, confidence: 0.4 }),
      [ata],
    );

    expect(match.status).toBe('not_found');
    expect(match.spokenName).toBe('chapati');
  });

  it('unknown product and no spoken words -> not_found, no name', () => {
    const match = matchParsedItemToProduct(say({ product: 'unknown', needs_review: true, confidence: 0.1 }), [ata]);

    expect(match.status).toBe('not_found');
    expect(match.spokenName).toBeNull();
  });
});
