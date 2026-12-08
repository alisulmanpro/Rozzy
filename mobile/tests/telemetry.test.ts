import { createTelemetry } from '@/data/telemetry/telemetry';
import { voiceEditStats, type TelemetryEvent } from '@/domain/telemetry';
import { useCartStore } from '@/state/cartStore';
import { makeProduct } from './helpers/fixtures';

const flushAll = () => new Promise((r) => setImmediate(r));

describe('telemetry buffer', () => {
  test('sends events in a batch, only when enabled', async () => {
    const send = jest.fn(async (_e: TelemetryEvent[]) => {});
    const t = createTelemetry({ enabled: async () => true, send });
    t.track('app_start', { ms: 900 });
    t.track('bill_saved', { items: 2 });
    await t.flush();
    expect(send).toHaveBeenCalledWith([{ name: 'app_start', props: { ms: 900 } }, { name: 'bill_saved', props: { items: 2 } }]);
  });

  test('opted out: nothing is sent and the buffer is emptied', async () => {
    const send = jest.fn(async (_e: TelemetryEvent[]) => {});
    const t = createTelemetry({ enabled: async () => false, send });
    t.track('app_start');
    await t.flush();
    expect(send).not.toHaveBeenCalled();
    await t.flush();
    expect(send).not.toHaveBeenCalled();
  });

  test('a failed send never throws and is tried again', async () => {
    const send = jest.fn(async (_e: TelemetryEvent[]) => {}).mockRejectedValueOnce(new Error('offline'));
    const t = createTelemetry({ enabled: async () => true, send });
    t.track('parse_fail', { outcome: 'offline' });
    await expect(t.flush()).resolves.toBeUndefined();
    await t.flush();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).toEqual([{ name: 'parse_fail', props: { outcome: 'offline' } }]);
  });

  test('flushes by itself when a batch is full, and keeps at most maxBuffer events', async () => {
    const send = jest.fn(async (_e: TelemetryEvent[]) => {});
    const t = createTelemetry({ enabled: async () => true, send, maxBatch: 3 });
    for (let i = 0; i < 3; i++) t.track('voice_started');
    await flushAll();
    expect(send).toHaveBeenCalledTimes(1);

    const down = jest.fn(async (_e: TelemetryEvent[]) => { throw new Error('x'); });
    const t2 = createTelemetry({ enabled: async () => true, send: down, maxBatch: 1000, maxBuffer: 5 });
    for (let i = 0; i < 9; i++) t2.track('voice_started', { i });
    await t2.flush();
    await t2.flush();
    expect(down.mock.calls[1][0]).toHaveLength(5);
  });
});

describe('voice accuracy metric', () => {
  const p = makeProduct({ id: 'ata', name: 'Ata' });

  test('counts lines voice made, how many were edited and how many removed', () => {
    expect(voiceEditStats([{ voice: 'said' }, { voice: 'edited' }, {}], 1)).toEqual({
      items: 3, voice_items: 3, voice_edited: 1, voice_removed: 1,
    });
  });

  test('cart: voice lines are marked, editing marks them edited, typed lines stay unmarked', () => {
    useCartStore.getState().reset();
    const s = useCartStore.getState();
    s.addProduct(makeProduct({ id: 'cheeni', name: 'Cheeni' }));
    const pending = { product: p, quantityMilli: 2000, unit: 'kg' as const, pricing: { kind: 'rate' as const, pricePaisa: 4000, priceUnit: 'kg' as const, totalPaisa: null } };
    useCartStore.getState().addPending([pending as never]);
    const items = () => useCartStore.getState().items;
    const typed = items().find((i) => i.product.id === 'cheeni')!;
    const said = items().find((i) => i.product.id === 'ata')!;
    expect(typed.voice).toBeUndefined();
    expect(said.voice).toBe('said');

    useCartStore.getState().updateItem(said.key, 'quantity', '3');
    useCartStore.getState().updateItem(typed.key, 'quantity', '5');
    expect(items().find((i) => i.key === said.key)!.voice).toBe('edited');
    expect(items().find((i) => i.key === typed.key)!.voice).toBeUndefined();

    useCartStore.getState().removeItem(said.key);
    expect(useCartStore.getState().voiceRemoved).toBe(1);
    useCartStore.getState().reset();
    expect(useCartStore.getState().voiceRemoved).toBe(0);
  });
});

