/**
 * What happens to a spoken sentence (Task 7: pulled out of the Voice screen):
 * NLU -> product matching -> questions (which one? haan / nahi) -> new-item form -> the bill.
 * Items go straight into the cart store (Task 8), so nothing is handed over through storage (B21).
 */
import { useRef, useState, type Dispatch } from 'react';
import { router } from 'expo-router';

import { ApiError, describeError } from '@/domain/apiError';
import { useServices } from '@/data/ServicesProvider';
import type { PendingCartItem } from '@/domain/cart';
import { customItemToProductInput, draftFromSpoken, type CustomItemDraft } from '@/domain/customItem';
import type { ParsedItem } from '@/domain/nlu';
import { answerQuestion, nextStep, retryMessage, startTurn, type TurnState } from '@/domain/voice/clarificationQueue';
import type { VoiceEvent } from '@/domain/voice/voiceMachine';
import { buildPendingItem, describePendingItem } from '@/domain/voiceCart';
import { useCartStore } from '@/state/cartStore';

import type { Speak } from './useAssistantVoice';

export type CustomItemForm = {
  item: ParsedItem;
  spokenName: string | null;
  staged: PendingCartItem[];
  draft: CustomItemDraft;
};

export function useVoiceTurn(dispatch: Dispatch<VoiceEvent>, speak: Speak, mounted: { current: boolean }) {
  const { parser, products, telemetry } = useServices();
  const [custom, setCustom] = useState<CustomItemForm | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customBusy, setCustomBusy] = useState(false);

  /** The sentence waiting for answers, see clarificationQueue.ts */
  const turnRef = useRef<TurnState | null>(null);
  /** Goes up on every stop, so an answer that comes back late is thrown away. */
  const epochRef = useRef(0);
  const busyRef = useRef(false);
  /** Cancels the server request when the screen closes (Task 13). */
  const abortRef = useRef<AbortController | null>(null);

  /** Puts the items into the bill and goes to the Bill screen. */
  const finish = async (items: PendingCartItem[], text: string) => {
    useCartStore.getState().addPending(items);
    dispatch({ type: 'DONE', addedItems: items.length > 0 });
    await speak(text, items.length > 0 ? () => router.navigate('/bill') : undefined);
  };

  const openCustom = async (item: ParsedItem, staged: PendingCartItem[], intro: string, spokenName: string | null) => {
    setCustomError(null);
    setCustom({ item, spokenName, staged, draft: draftFromSpoken(item, spokenName) });
    dispatch({ type: 'CUSTOM_ITEM' });
    await speak(intro);
  };

  /** Asks the next question, opens the new-item form, or adds the bill. */
  const continueTurn = async (turn: TurnState) => {
    const step = nextStep(turn);

    if (step.kind === 'ask') {
      turnRef.current = turn;
      dispatch({ type: 'ASK' });
      await speak(step.message);
      return;
    }

    turnRef.current = null;
    if (step.kind === 'custom') {
      await openCustom(step.item, turn.staged, step.message, step.spokenName);
    } else if (step.kind === 'done') {
      await finish(step.items, step.message);
    } else {
      dispatch({ type: 'DONE', addedItems: false });
      await speak(step.message);
    }
  };

  /** One sentence from the bill session. While a question is open, it is the answer. */
  const handleSentence = async (sentence: string) => {
    if (!sentence.trim() || busyRef.current) return;

    const epoch = epochRef.current;
    const stale = () => !mounted.current || epoch !== epochRef.current;
    busyRef.current = true;
    dispatch({ type: 'SENTENCE' });

    try {
      const open = turnRef.current;
      if (open) {
        // "haan / nahi / which one?": no NLU call needed
        const { turn, understood } = answerQuestion(open, sentence);
        if (!understood) {
          dispatch({ type: 'NOT_UNDERSTOOD' });
          await speak(retryMessage(open));
          return;
        }
        await continueTurn(turn);
        return;
      }

      dispatch({ type: 'MESSAGE', text: 'Rozzy samajh rahi hai…' });
      abortRef.current = new AbortController();
      const startedAt = Date.now();
      const parsed = await parser.parse(sentence, abortRef.current.signal);
      if (stale()) return;
      telemetry.track(parsed.source === 'offline' ? 'parse_offline' : 'parse_ok', {
        ms: Date.now() - startedAt,
        items: parsed.items?.length ?? 0,
        review: !!parsed.needs_review,
      });
      const offlineAnswer = parsed.source === 'offline';

      if (!parsed.items || parsed.items.length === 0) {
        dispatch({ type: 'NOT_UNDERSTOOD' });
        await speak('Koi cheez samajh nahi aayi. Baraye meherbani dobara batayein.');
        return;
      }

      useCartStore.getState().noteHeard(sentence);
      const catalogue = await products.list('');
      if (stale()) return;
      if (offlineAnswer) {
        // Task 14: the server was not reachable, the phone parser answered. Tell the shopkeeper to check.
        dispatch({ type: 'MESSAGE', text: 'Internet nahi hai: phone ne samjha hai, har cheez check karein.' });
      }
      await continueTurn(startTurn(parsed.items, catalogue));
    } catch (err) {
      if (stale()) return;
      telemetry.track('parse_fail', { outcome: err instanceof ApiError ? err.kind : 'unknown' });
      dispatch({ type: 'FAILED', message: describeError(err) });
      await speak('Server se rabta nahi ho saka. Likh kar bill banayein.', undefined, false);
    } finally {
      // a newer run may already be going: only the current run resets the lock
      if (epoch === epochRef.current) busyRef.current = false;
    }
  };

  const submitCustom = async (draft: CustomItemDraft) => {
    if (!custom || customBusy) return;

    const result = customItemToProductInput(draft, custom.spokenName);
    if (!result.ok) {
      setCustomError(result.error);
      return;
    }

    setCustomBusy(true);
    setCustomError(null);

    try {
      const product = await products.create(result.input);
      // the quantity, unit and price that were said are used for the new product too
      const pending = buildPendingItem(product, custom.item);
      const items = pending ? [...custom.staged, pending] : custom.staged;
      setCustom(null);
      dispatch({ type: 'CUSTOM_DONE' });
      await finish(
        items,
        pending
          ? `${describePendingItem(pending)} bill mein shaamil kar diya.`
          : `${product.name} ban gaya. Bill screen par quantity daal kar add karein.`,
      );
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Item nahi ban saka. Dobara koshish karein.');
    } finally {
      setCustomBusy(false);
    }
  };

  const cancelCustom = async () => {
    const staged = custom?.staged ?? [];
    setCustom(null);
    setCustomError(null);
    dispatch({ type: 'CUSTOM_DONE' });
    await finish(
      staged,
      staged.length > 0 ? 'Baqi items bill mein shaamil kar diye hain. Bill screen par check karein.' : 'Theek hai, item chhor diya.',
    );
  };

  /** Drops the open question and any answer still on its way. */
  const reset = () => {
    epochRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    turnRef.current = null;
  };

  return {
    handleSentence,
    hasOpenQuestion: () => turnRef.current !== null,
    reset,
    custom: { form: custom, error: customError, busy: customBusy, submit: submitCustom, cancel: cancelCustom },
  };
}
