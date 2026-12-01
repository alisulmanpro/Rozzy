/**
 * Task 4 (B11): one sentence with several items. The clear ones are kept, every question uses the quantity
 * and price of ITS OWN item, and the answers are applied one by one.
 */
import {
  answerQuestion,
  nextStep,
  retryMessage,
  startTurn,
} from '@/features/voice/clarificationQueue';

import { makeParsedItem, makeProduct } from './helpers/fixtures';

const ata = makeProduct({ id: 'p_ata', name: 'Ata', aliases: ['ata'], unit: 'kg', pricePaisa: 4000 });
const makki = makeProduct({ id: 'p_makki', name: 'Makki ka ata', aliases: ['makki'], unit: 'kg', pricePaisa: 5000 });
const cheeni = makeProduct({ id: 'p_cheeni', name: 'Cheeni', aliases: ['cheeni'], unit: 'kg', pricePaisa: 15000 });
const doodh = makeProduct({ id: 'p_doodh', name: 'Doodh', aliases: ['doodh'], unit: 'litre', pricePaisa: 20000 });
const lalMirch = makeProduct({ id: 'p_lal', name: 'Lal mirch', aliases: ['lal mirch'], unit: 'kg', pricePaisa: 90000 });
const catalogue = [ata, makki, cheeni, doodh, lalMirch];

const said = (product: string, surface: string, qty: number | null, unit: 'kg' | 'L' | null, extra = {}) =>
  makeParsedItem({ product, surface, qty, unit, confidence: 0.99, needs_review: false, ...extra });

describe('startTurn', () => {
  it('keeps clear items and asks only about the unsure one', () => {
    const turn = startTurn(
      [
        said('cheeni', 'cheeni', 2, 'kg'),
        said('ata', 'ata', 3, 'kg', { confidence: 0.5, needs_review: true }), // unsure -> asked
        said('doodh', 'doodh', 1, 'L'),
      ],
      catalogue,
    );

    expect(turn.staged.map((line) => line.product.name)).toEqual(['Cheeni', 'Doodh']);
    expect(turn.questions).toHaveLength(1);
    expect(turn.questions[0].item.qty).toBe(3);
  });

  it('puts things that are not in the shop into notFound and bad lines into skipped', () => {
    const turn = startTurn(
      [
        said('unknown', 'chapati', 2, null, { confidence: 0.3, needs_review: true }),
        said('cheeni', 'cheeni', 2, 'kg', { price: 0, price_type: 'per_unit', price_per: 'kg' }),
        said('ata', 'ata', 1, 'kg'),
      ],
      catalogue,
    );

    expect(turn.notFound.map((missing) => missing.spokenName)).toEqual(['chapati']);
    expect(turn.skipped).toHaveLength(1);
    expect(turn.staged.map((line) => line.product.name)).toEqual(['Ata']);
  });
});

describe('answering questions', () => {
  // the NLU is not sure about "ata" -> asked; "lal mirch" is clear
  const sentence = [
    said('ata', 'ata', 3, 'kg', { needs_review: true, confidence: 0.6 }),
    said('lal_mirch', 'lal mirch', 1, 'kg'),
  ];

  it('stages the answered item with ITS OWN quantity, next to the items that were already clear', () => {
    let turn = startTurn(sentence, catalogue);
    expect(turn.questions).toHaveLength(1);

    const answered = answerQuestion(turn, 'haan');
    expect(answered.understood).toBe(true);
    turn = answered.turn;

    const step = nextStep(turn);
    expect(step.kind).toBe('done');
    if (step.kind !== 'done') return;

    const byName = Object.fromEntries(step.items.map((line) => [line.product.name, line.quantityMilli]));
    expect(byName).toEqual({ 'Lal mirch': 1000, Ata: 3000 }); // 3 kg Ata, not the 1 kg of the other item
  });

  it('asks the same question again when the answer is not clear', () => {
    const turn = startTurn(sentence, catalogue);
    const answered = answerQuestion(turn, 'hmm');

    expect(answered.understood).toBe(false);
    expect(answered.turn).toBe(turn);
    expect(retryMessage(turn)).toMatch(/Haan ya nahi/);
  });

  it('asks several questions one after another, each with its own quantity', () => {
    const turn = startTurn(
      [
        said('ata', 'ata', 3, 'kg', { needs_review: true, confidence: 0.6 }),
        said('doodh', 'doodh', 2, 'L', { needs_review: true, confidence: 0.6 }),
      ],
      catalogue,
    );

    expect(turn.questions).toHaveLength(2);

    const first = answerQuestion(turn, 'haan').turn;
    const second = nextStep(first);
    expect(second.kind).toBe('ask');

    const last = answerQuestion(first, 'haan').turn;
    const done = nextStep(last);
    expect(done.kind).toBe('done');
    if (done.kind !== 'done') return;

    expect(done.items.map((line) => [line.product.name, line.quantityMilli])).toEqual([
      ['Ata', 3000],
      ['Doodh', 2000],
    ]);
  });

  it('"nahi" turns the item into a new item, and the clear items are kept for later', () => {
    const turn = startTurn(sentence, catalogue);
    const answered = answerQuestion(turn, 'nahi').turn;
    const step = nextStep(answered);

    expect(step.kind).toBe('custom');
    if (step.kind !== 'custom') return;
    expect(step.item.qty).toBe(3);
    expect(answered.staged.map((line) => line.product.name)).toEqual(['Lal mirch']);
  });

  it('tells the shopkeeper about a line that could not be used, and still adds the others', () => {
    const turn = startTurn(
      [said('cheeni', 'cheeni', 2, 'kg', { price: 0, price_type: 'per_unit', price_per: 'kg' }), said('ata', 'ata', 1, 'kg')],
      catalogue,
    );
    const step = nextStep(turn);

    expect(step.kind).toBe('done');
    if (step.kind !== 'done') return;
    expect(step.items.map((line) => line.product.name)).toEqual(['Ata']);
    expect(step.message).toMatch(/Cheeni ka rate samajh nahi aaya/);
  });

  it('says so when nothing could be used', () => {
    const turn = startTurn([said('cheeni', 'cheeni', 2, 'kg', { price: 0, price_type: 'per_unit', price_per: 'kg' })], catalogue);
    const step = nextStep(turn);

    expect(step.kind).toBe('nothing');
    expect(step.message).toMatch(/Cheeni ka rate/);
  });
});
