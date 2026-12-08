/** Task 19 contract test: the backend's real answers (shared JSON file) must pass the app's zod schema.
 * The Python side (backend/tests/test_contract.py) checks the backend still gives exactly these answers. */
import fixture from '../../nlu/tests/fixtures/api_contract.json';
import { parseResponseSchema } from '@/data/api/schemas';

describe('API contract: /v1/parse', () => {
  it.each(fixture.cases.map((c) => [c.request.text, c.response] as const))('accepts the answer for "%s"', (_t, response) => {
    const r = parseResponseSchema.safeParse(response);
    expect(r.success).toBe(true);
  });

  it('rejects an answer with a wrong shape', () => {
    const bad = { ...fixture.cases[0].response, items: 'nope' };
    expect(parseResponseSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects an unknown unit', () => {
    const c = JSON.parse(JSON.stringify(fixture.cases[0].response));
    c.items[0].unit = 'bucket';
    expect(parseResponseSchema.safeParse(c).success).toBe(false);
  });
});
