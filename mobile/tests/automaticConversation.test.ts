import {
  initialConversation,
  handleVoiceReply,
  acceptParsedItems,
} from '@/domain/voice/automaticConversation';

import type { ParsedItem } from '@/domain/nlu';

function item(overrides: Partial<ParsedItem> = {}): ParsedItem {
  return {
    product: 'ghee',
    surface: 'ghee',
    qty: 2,
    unit: 'kg',
    price: 540,
    price_type: 'per_unit',
    price_per: 'kg',
    confidence: 1,
    needs_review: false,
    qty_base: null,
    unit_price: null,
    line_total: null,
    ...overrides,
  };
}

function startOrder() {
  const wake = handleVoiceReply(
    initialConversation(),
    'Hello Rozzy',
  );

  return handleVoiceReply(wake.state, 'Ji haan').state;
}

function readyToConfirm() {
  const order = acceptParsedItems(startOrder(), [item()]);

  return handleVoiceReply(
    order.state,
    'bill bana do',
  ).state;
}

describe('Automatic voice conversation', () => {
  test('ignores unrelated standby speech', () => {
    const result = handleVoiceReply(
      initialConversation(),
      'hello everyone',
    );

    expect(result.state.phase).toBe('standby');
    expect(result.action).toBe('listen');
  });

  test('recognizes Hello Rozzy', () => {
    const result = handleVoiceReply(
      initialConversation(),
      'Hello Rozzy',
    );

    expect(result.state.phase).toBe('awaitingStart');
    expect(result.action).toBe('speak');
  });

  test('recognizes Urdu wake phrase', () => {
    expect(
      handleVoiceReply(
        initialConversation(),
        'ہیلو روزی',
      ).state.phase,
    ).toBe('awaitingStart');
  });

  test('starts collecting items after yes', () => {
    expect(startOrder().phase).toBe('collectingItems');
  });

  test('returns to standby when new bill is declined', () => {
    const wake = handleVoiceReply(
      initialConversation(),
      'Hello Rozzy',
    );

    expect(
      handleVoiceReply(wake.state, 'nahi').state.phase,
    ).toBe('standby');
  });

  test('accumulates multiple spoken orders', () => {
    const first = acceptParsedItems(startOrder(), [item()]);

    const second = acceptParsedItems(first.state, [
      item({
        product: 'namak',
        surface: 'namak',
        qty: 3,
        price: 60,
      }),
    ]);

    expect(second.state.items).toHaveLength(2);
    expect(second.state.totalPaisa).toBe(126000);
    expect(second.state.phase).toBe('awaitingMore');
  });

  test('preserves previous items after invalid order', () => {
    const first = acceptParsedItems(startOrder(), [item()]);

    const invalid = acceptParsedItems(first.state, [
      item({ price: null }),
    ]);

    expect(invalid.state.items).toHaveLength(1);
    expect(invalid.state.totalPaisa).toBe(108000);
  });

  test('rejects response requiring review', () => {
    const result = acceptParsedItems(
      startOrder(),
      [item()],
      true,
    );

    expect(result.state.items).toHaveLength(0);
  });

  test('does not confirm an empty bill', () => {
    const result = handleVoiceReply(
      startOrder(),
      'bill bana do',
    );

    expect(result.action).not.toBe('saveBill');
    expect(result.state.phase).toBe('collectingItems');
  });

  test('requests payment and save confirmation', () => {
    expect(readyToConfirm().phase)
      .toBe('awaitingConfirmation');
  });

  test('allows save after positive confirmation', () => {
    const result = handleVoiceReply(
      readyToConfirm(),
      'Ji haan',
    );

    expect(result.action).toBe('saveBill');
    expect(result.state.phase).toBe('saving');
  });

  test('does not save after negative confirmation', () => {
    const result = handleVoiceReply(
      readyToConfirm(),
      'nahi',
    );

    expect(result.action).not.toBe('saveBill');
    expect(result.state.items).toHaveLength(1);
  });

  test('does not save after unclear confirmation', () => {
    const result = handleVoiceReply(
      readyToConfirm(),
      'maybe',
    );

    expect(result.action).not.toBe('saveBill');
    expect(result.state.phase)
      .toBe('awaitingConfirmation');
  });

  test('does not issue a duplicate save action', () => {
    const first = handleVoiceReply(
      readyToConfirm(),
      'Ji haan',
    );

    const duplicate = handleVoiceReply(
      first.state,
      'Ji haan',
    );

    expect(duplicate.action).not.toBe('saveBill');
  });
});

test.each(['ji', 'جی'])(
  'does not save on acknowledgement alone: %s',
  (reply) => {
    const result = handleVoiceReply(
      readyToConfirm(),
      reply,
    );

    expect(result.action).not.toBe('saveBill');
    expect(result.state.phase).toBe('awaitingConfirmation');
  },
);
