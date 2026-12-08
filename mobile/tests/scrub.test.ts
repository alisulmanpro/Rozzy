import { buildTrainingSample, scrubSentence } from '@/domain/scrub';
import { request } from '@/data/api/http';

describe('training samples are scrubbed', () => {
  test('phone numbers and e-mails go, prices and quantities stay', () => {
    expect(scrubSentence('do kilo ata 40 rupee 03001234567 ko')).toBe('do kilo ata 40 rupee ko');
    expect(scrubSentence('ata 40 ali@example.com')).toBe('ata 40');
    expect(scrubSentence('teen kilo cheeni 150 rupay')).toBe('teen kilo cheeni 150 rupay');
  });

  test('the customer name is removed (every word of it, any case)', () => {
    expect(scrubSentence('Ahmed Khan ko 2 kilo ata do', ['Ahmed Khan'])).toBe('ko 2 kilo ata do');
    expect(scrubSentence('ahmed ka udhaar 2 kilo ata', ['Ahmed'])).toBe('ka udhaar 2 kilo ata');
  });

  test('no sentence or no bill lines = no sample; long text is cut', () => {
    expect(buildTrainingSample([], [{ productName: 'Ata', quantity: '2', unit: 'kg', price: '40' }], [])).toBeNull();
    expect(buildTrainingSample(['do kilo ata'], [], [])).toBeNull();
    const s = buildTrainingSample(['x '.repeat(600)], [{ productName: 'Ata', quantity: '2', unit: 'kg', price: '40' }], [])!;
    expect(s.text.length).toBeLessThanOrEqual(500);
    expect(s.final_items).toEqual([{ product: 'Ata', qty: '2', unit: 'kg', price: '40' }]);
  });
});

describe('http: sync needs', () => {
  const res = (status: number, body?: unknown) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body }) as unknown as Response;

  test('sends the shop token as a bearer header', async () => {
    const fetchImpl = jest.fn(async (_u: string, _i: RequestInit) => res(200, {}));
    await request({ url: 'http://x', bearer: 'tok', fetchImpl });
    expect((fetchImpl.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  test('a 204 answer (DELETE) is not a bad response', async () => {
    const fetchImpl = jest.fn(async (_u: string, _i: RequestInit) => res(204));
    await expect(request({ url: 'http://x', method: 'DELETE', fetchImpl })).resolves.toBeNull();
  });
});
