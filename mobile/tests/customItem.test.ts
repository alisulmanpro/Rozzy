import {
  customItemToProductInput,
  draftFromSpoken,
  toDisplayName,
} from '@/shared/utils/customItem';
import { interpretClarificationReply } from '@/shared/utils/voiceCart';

import { makeParsedItem, makeProduct } from './helpers/fixtures';

function say(fields: Partial<Parameters<typeof makeParsedItem>[0]>) {
  return makeParsedItem({
    product: 'unknown',
    qty: null,
    unit: null,
    confidence: 0.3,
    needs_review: true,
    ...fields,
  });
}

describe('custom item: the form is prefilled from what was said', () => {
  it('an unknown word becomes the name; unit defaults to piece; no rate guessed', () => {
    expect(draftFromSpoken(say({ surface: 'chapati' }), 'chapati')).toEqual({
      name: 'Chapati',
      unit: 'piece',
      rateText: '',
    });
  });

  it('the spoken unit and a per-unit rate in the same unit are used ("2 kilo gajar 80 rupay kilo")', () => {
    const draft = draftFromSpoken(
      say({ surface: 'gajar', qty: 2, unit: 'kg', price: 80, price_type: 'per_unit', price_per: 'kg' }),
      'gajar',
    );

    expect(draft).toEqual({ name: 'Gajar', unit: 'kg', rateText: '80' });
  });

  it('a rate per another unit is not guessed (price per dozen, quantity in pieces)', () => {
    const draft = draftFromSpoken(
      say({ surface: 'kinno', qty: 2, unit: 'piece', price: 120, price_type: 'per_unit', price_per: 'dozen' }),
      'kinno',
    );

    expect(draft.unit).toBe('piece');
    expect(draft.rateText).toBe('');
  });

  it('a total price is not turned into a rate', () => {
    const draft = draftFromSpoken(say({ surface: 'gajar', price: 50, price_type: 'total' }), 'gajar');

    expect(draft.rateText).toBe('');
  });

  it('a catalogue product the shop does not have yet uses the catalogue name, unit and demo price', () => {
    const draft = draftFromSpoken(say({ product: 'lal_mirch', surface: 'lal mirch', confidence: 0.99, needs_review: false }), 'lal mirch');

    expect(draft).toEqual({ name: 'Lal mirch', unit: 'kg', rateText: '900' });
  });

  it('toDisplayName tidies the text', () => {
    expect(toDisplayName('  lal   MIRCH ')).toBe('Lal mirch');
    expect(toDisplayName('')).toBe('');
  });
});

describe('custom item: the form is checked before saving', () => {
  const draft = { name: 'Chapati', unit: 'piece' as const, rateText: '15' };

  it('builds the product with the rate in whole paisa', () => {
    const result = customItemToProductInput(draft, 'chapati');

    expect(result).toEqual({
      ok: true,
      input: { name: 'Chapati', aliases: [], unit: 'piece', pricePaisa: 1500 },
    });
  });

  it('keeps what was said as an alias when it differs from the name ("gajar" -> "Carrot")', () => {
    const result = customItemToProductInput({ ...draft, name: 'Carrot' }, 'gajar');

    expect(result.ok && result.input.aliases).toEqual(['gajar']);
  });

  it.each([
    [{ ...draft, name: '   ' }, /naam/i],
    [{ ...draft, rateText: '' }, /rate/i],
    [{ ...draft, rateText: 'abc' }, /rate/i],
    [{ ...draft, rateText: '-5' }, /rate/i],
    [{ ...draft, rateText: '0' }, /zero/i],
  ])('refuses %j', (bad, message) => {
    const result = customItemToProductInput(bad, null);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(message);
  });

  it('a rate with paisa stays exact', () => {
    const result = customItemToProductInput({ ...draft, rateText: '99.50' }, null);

    expect(result.ok && result.input.pricePaisa).toBe(9950);
  });
});

describe('interpretClarificationReply', () => {
  const ata = makeProduct({ id: 'ata', name: 'Ata', aliases: ['atta'] });
  const makki = makeProduct({ id: 'makki', name: 'Makki ka ata', aliases: ['makki'] });

  it('a product name picks that product', () => {
    expect(interpretClarificationReply('makki ka', [ata, makki])).toEqual({ kind: 'product', product: makki });
  });

  it('two products named in the reply is unclear', () => {
    expect(interpretClarificationReply('ata ya makki', [ata, makki]).kind).toBe('unclear');
  });

  it.each(['haan', 'ji haan', 'Jee', 'bilkul theek', 'yes'])('"%s" accepts the one suggested product', (reply) => {
    expect(interpretClarificationReply(reply, [ata])).toEqual({ kind: 'product', product: ata });
  });

  it('"haan" with two candidates is unclear (which one?)', () => {
    expect(interpretClarificationReply('haan', [ata, makki]).kind).toBe('unclear');
  });

  it.each(['nahi', 'nahin', 'nahi yeh nahi', 'no', 'galat'])('"%s" means none of them', (reply) => {
    expect(interpretClarificationReply(reply, [ata])).toEqual({ kind: 'no' });
  });

  it('"haan nahi" (both) and unrelated talk are unclear', () => {
    expect(interpretClarificationReply('haan nahi', [ata]).kind).toBe('unclear');
    expect(interpretClarificationReply('do kilo cheeni', [ata]).kind).toBe('unclear');
  });
});
