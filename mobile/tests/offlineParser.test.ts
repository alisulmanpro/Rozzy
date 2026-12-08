import { readFileSync } from 'fs';
import { join } from 'path';

import { ApiError } from '@/domain/apiError';
import { parseOffline, tagTokens, matchLenForTest } from '@/domain/offline';
import { parseNumber, tokenize } from '@/domain/offline/vocab';
import { offlineParser, withFallback, type SentenceParser } from '@/data/parsers/sentenceParser';
import type { ParseResponse } from '@/domain/nlu';

type Case = { text: string; tags: string; items: Record<string, unknown>[] };
const FIELDS = ['product', 'qty', 'unit', 'price', 'price_type', 'price_per', 'line_total'] as const;
// same file as nlu/tests/test_offline_fixtures.py
const cases: Case[] = JSON.parse(readFileSync(join(__dirname, '../../nlu/tests/fixtures/offline_cases.json'), 'utf8')).cases;

describe('offline parser: shared fixtures', () => {
  test.each(cases.map((c) => [c.text, c] as const))('%s', (_t, c) => {
    expect(tagTokens(tokenize(c.text), matchLenForTest).join(' ')).toBe(c.tags);
    const got = parseOffline(c.text).items.map((i) => Object.fromEntries(FIELDS.map((f) => [f, i[f]])));
    expect(got).toEqual(c.items);
  });
});

describe('offline parser: behaviour', () => {
  test('"do kilo ata 40 rupee" works with no server (Task 14 test)', () => {
    const [item] = parseOffline('do kilo ata 40 rupee').items;
    expect(item).toMatchObject({ product: 'ata', qty: 2, unit: 'kg', price: 40, line_total: 80 });
  });

  test('D1: qty + price + "ki" is the rate, no qty is the total', () => {
    expect(parseOffline('3 kilo atta 100 rupee ki').items[0]).toMatchObject({ price_type: 'per_unit', line_total: 300 });
    expect(parseOffline('50 rupee ki ilachi').items[0]).toMatchObject({ price_type: 'total', line_total: 50 });
  });

  test('the answer is always marked "check this" and says it is offline', () => {
    const r = parseOffline('do kilo ata 40 rupee');
    expect(r.needs_review).toBe(true);
    expect(r.source).toBe('offline');
  });

  test('a product it has never heard of is flagged, never guessed', () => {
    const [item] = parseOffline('2 kilo tarbooz 80 rupay bhai likh do').items;
    expect(item).toMatchObject({ product: 'unknown', surface: 'tarbooz', needs_review: true });
  });

  test('one letter off still finds the product but asks', () => {
    const [item] = parseOffline('2 kilo cheenii').items;
    expect(item.product).toBe('cheeni');
    expect(item.needs_review).toBe(true);
  });

  test('filler words and empty input make no items', () => {
    expect(parseOffline('').items).toEqual([]);
    expect(parseOffline('bhai likh do').items).toEqual([]);
  });

  test('number words', () => {
    expect(parseNumber(['do', 'sau', 'pachas'])).toBe(250);
    expect(parseNumber(['dedh'])).toBe(1.5);
    expect(parseNumber(['ek', 'hazaar'])).toBe(1000);
    expect(parseNumber(['2.5'])).toBe(2.5);
    expect(parseNumber(['ata'])).toBeNull();
  });

  test('offlineParser forces review on every item', async () => {
    const r = await offlineParser.parse('do kilo ata 40 rupee');
    expect(r.items.every((i) => i.needs_review)).toBe(true);
  });
});

describe('fallback strategy', () => {
  const server = (err: unknown): SentenceParser => ({ name: 'server', parse: async () => { throw err; } });
  const good: ParseResponse = { text: 'x', language_guess: 'Roman_Urdu', language_confidence: 1, items: [], needs_review: false };

  test('uses the server when it answers', async () => {
    const p = withFallback({ name: 's', parse: async () => good }, offlineParser);
    expect(await p.parse('do kilo ata')).toBe(good);
  });

  test.each(['offline', 'timeout', 'server', 'rateLimited', 'badResponse'] as const)('server %s -> phone parser', async (kind) => {
    const p = withFallback(server(new ApiError(kind)), offlineParser);
    expect((await p.parse('do kilo ata 40 rupee')).source).toBe('offline');
  });

  test('a cancelled request and a bad request are not hidden by the fallback', async () => {
    await expect(withFallback(server(new ApiError('cancelled')), offlineParser).parse('x')).rejects.toBeInstanceOf(ApiError);
    await expect(withFallback(server(new ApiError('invalid')), offlineParser).parse('x')).rejects.toBeInstanceOf(ApiError);
    const ctl = new AbortController();
    ctl.abort();
    await expect(withFallback(server(new Error('boom')), offlineParser).parse('x', ctl.signal)).rejects.toThrow('boom');
  });
});

describe('circuit breaker (Task 18)', () => {
  const good: ParseResponse = { text: 'x', language_guess: 'Roman_Urdu', language_confidence: 1, items: [], needs_review: false };

  test('after 3 failures in a row the server is not tried for 60 s, then once more', async () => {
    let t = 0;
    const primary = jest.fn(async (): Promise<ParseResponse> => { throw new ApiError('timeout'); });
    const p = withFallback({ name: 's', parse: primary }, offlineParser, { now: () => t });

    for (let i = 0; i < 3; i++) expect((await p.parse('do kilo ata 40 rupee')).source).toBe('offline');
    expect(primary).toHaveBeenCalledTimes(3);

    expect((await p.parse('do kilo ata 40 rupee')).source).toBe('offline');
    expect(primary).toHaveBeenCalledTimes(3);              // open: the server was skipped

    t = 61_000;
    await p.parse('do kilo ata 40 rupee');
    expect(primary).toHaveBeenCalledTimes(4);              // one try after the pause
  });

  test('a success resets the count, so scattered failures never open it', async () => {
    const primary = jest.fn()
      .mockRejectedValueOnce(new ApiError('timeout')).mockRejectedValueOnce(new ApiError('timeout'))
      .mockResolvedValueOnce(good)
      .mockRejectedValueOnce(new ApiError('timeout')).mockRejectedValueOnce(new ApiError('timeout'))
      .mockResolvedValue(good);
    const p = withFallback({ name: 's', parse: primary }, offlineParser);
    for (let i = 0; i < 6; i++) await p.parse('do kilo ata 40 rupee');
    expect(primary).toHaveBeenCalledTimes(6);
  });
});
