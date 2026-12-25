import { randomUUID } from 'expo-crypto';

import type { AppServices } from '@/data/services';
import type { BillRecord } from '@/domain/records';
import {
  initialConversation,
  handleVoiceReply,
  acceptParsedItems,
  voicePrompts,
  type AutomaticConversation,
} from '@/domain/voice/automaticConversation';

import { saveAutomaticBill } from './automaticBillSave';
import { speakAutomaticPrompt } from './automaticSpeech';
import { stopAutomaticRecognition } from './automaticRecognition';

export function createAutomaticController(
  services: AppServices,
  accountId: string,
  shopId: string,
  isActive: () => boolean,
  onChange: (state: AutomaticConversation) => void,
  onActivity?: (activity: 'processing' | 'speaking' | 'success') => void,
  onSaved?: (bill: BillRecord) => void,
) {
  let state = initialConversation();
  let clientBillId = randomUUID();
  let busy = false;
  let disposed = false;
  let paused = false;
  let abort: AbortController | null = null;

  const active = () => !disposed && isActive();

  const update = (next: AutomaticConversation) => {
    state = next;
    if (active()) onChange(state);
  };

  const speak = async (
    message: string,
    activity: 'speaking' | 'success' = 'speaking',
  ) => {
    if (!active()) return false;

    const stopped = await stopAutomaticRecognition();

    if (!stopped || !active()) {
      paused = true;
      return false;
    }

    onActivity?.(activity);

    const success = await speakAutomaticPrompt(message, active);

    if (active()) onActivity?.('processing');

    if (!success) paused = true;

    return success;
  };

  async function handleTranscript(text: string): Promise<void> {
    if (!active() || busy || paused || !text.trim()) return;

    busy = true;

    try {
      if (__DEV__) {
        console.log('[ROZZY STT] Phase:', state.phase);
        console.log('[ROZZY STT] Heard:', text);
      }

      let transition = handleVoiceReply(state, text);

      if (__DEV__) {
        console.log('[ROZZY NLU] Action:', transition.action);
        console.log('[ROZZY NLU] Next phase:', transition.state.phase);
      }

      if (transition.action === 'parseItems') {
        abort = new AbortController();

        const parsed = await services.parser.parse(
          text,
          abort.signal,
        );

        if (!active()) return;

        if (__DEV__) {
          console.log('[ROZZY Parser] Items:', parsed.items.length);
          console.log('[ROZZY Parser] Needs review:', parsed.needs_review);
        }

        transition = acceptParsedItems(
          transition.state,
          parsed.items,
          parsed.needs_review,
        );
      }

      if (!active()) return;

      update(transition.state);

      if (transition.action === 'speak' && transition.message) {
        await speak(transition.message);
      }

      if (transition.action === 'saveBill') {
        let savedBill: BillRecord;

        try {
          savedBill = await saveAutomaticBill(
            services,
            state,
            accountId,
            shopId,
            clientBillId,
            active,
          );
        } catch {
          if (active()) {
            paused = true;
            await speak(
              'بل محفوظ ہونے کی تصدیق نہیں ہو سکی۔ براہ کرم بلوں کی فہرست چیک کریں۔',
            );
          }

          return;
        }

        if (!active()) return;

        const total = savedBill.total_paisa;

        onSaved?.(savedBill);

        clientBillId = randomUUID();
        update(initialConversation());

        await speak(voicePrompts.saved(total), 'success');

        for (let i = 0; i < 50 && active(); i++) {
          await new Promise<void>((resolve) =>
            setTimeout(resolve, 100),
          );
        }
      }
    } catch {
      if (active()) {
        await speak(voicePrompts.retry);
      }
    } finally {
      busy = false;
      abort = null;
    }
  }

  return {
    handleTranscript,

    getState: () => state,

    isBusy: () => busy,

    canListen: () =>
      active() &&
      !busy &&
      !paused &&
      state.phase !== 'saving',

    dispose() {
      disposed = true;
      abort?.abort();
    },
  };
}
