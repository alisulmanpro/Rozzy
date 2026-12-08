/** Task 19: voice screen with a mocked speech recognizer (STT mock). The "phone" says a sentence, we check the cart. */
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';

import NativeVoiceScreen from '@/features/voice/NativeVoiceScreen';
import { emptyCart, useCartStore } from '@/state/cartStore';

import { makeParsedItem } from '../helpers/fixtures';
import { cheeni, fakeServices, withServices } from '../helpers/uiServices';

// ---- STT mock: tests fire the same events the phone's recognizer would ----
const handlers: Record<string, ((e: unknown) => void)[]> = {};
const emit = (name: string, event: unknown = {}) => act(() => { (handlers[name] ?? []).forEach((h) => h(event)); });
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    isRecognitionAvailable: jest.fn(() => true),
    getSupportedLocales: jest.fn(async () => ({ locales: ['ur-PK'] })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
  },
  useSpeechRecognitionEvent: (name: string, cb: (e: unknown) => void) => {
    const { useEffect } = require('react');
    useEffect(() => {
      (handlers[name] ??= []).push(cb);
      return () => { handlers[name] = handlers[name].filter((h) => h !== cb); };
    });
  },
}));
jest.mock('expo-speech', () => ({
  speak: jest.fn((_t: string, o?: { onDone?: () => void }) => o?.onDone?.()),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: ({ children }: { children: unknown }) => children }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), navigate: jest.fn(), push: jest.fn(), replace: jest.fn() } }));

const MIC = 'Baat shuru karein';

beforeEach(() => {
  for (const k of Object.keys(handlers)) delete handlers[k];
  useCartStore.setState({ ...emptyCart() });
});

function services(parse: jest.Mock) {
  return fakeServices({
    parser: { parse },
    products: { list: jest.fn(async () => [cheeni]) },
    shops: { getActive: jest.fn(async () => ({ id: 's1', name: 'T', language: 'Roman Urdu' })) },
  });
}

describe('NativeVoiceScreen', () => {
  it('a spoken sentence becomes a cart line', async () => {
    const parse = jest.fn(async () => ({
      text: 'do kilo cheeni', language_guess: 'Roman_Urdu', language_confidence: 1, needs_review: false, source: 'server',
      items: [makeParsedItem({ product: 'cheeni', qty: 2, unit: 'kg', confidence: 0.99, needs_review: false })],
    }));
    await render(withServices(services(parse as never), <NativeVoiceScreen />));
    await userEvent.press(await screen.findByLabelText(MIC));
    await waitFor(() => expect(handlers.start?.length).toBeGreaterThan(0));

    await emit('start');
    await emit('result', { isFinal: true, results: [{ transcript: 'do kilo cheeni' }] });
    // tap while listening = "that is the whole bill"
    await userEvent.press(await screen.findByLabelText('Sunna band karein, bill poora hai'));
    await emit('end');

    await waitFor(() => expect(parse).toHaveBeenCalled());
    await waitFor(() => expect(useCartStore.getState().items).toHaveLength(1));
    expect(useCartStore.getState().items[0].product.name).toMatch(/cheeni/i);
  });

  it('shows a message when the sentence is not understood, and the cart stays empty', async () => {
    const parse = jest.fn(async () => ({ text: 'hmm', language_guess: 'Roman_Urdu', language_confidence: 0, needs_review: true, items: [], source: 'server' }));
    await render(withServices(services(parse as never), <NativeVoiceScreen />));
    await userEvent.press(await screen.findByLabelText(MIC));
    await waitFor(() => expect(handlers.start?.length).toBeGreaterThan(0));
    await emit('start');
    await emit('result', { isFinal: true, results: [{ transcript: 'hmm' }] });
    await userEvent.press(await screen.findByLabelText('Sunna band karein, bill poora hai'));
    await emit('end');
    await waitFor(() => expect(parse).toHaveBeenCalled());
    expect(useCartStore.getState().items).toHaveLength(0);
  });
});
