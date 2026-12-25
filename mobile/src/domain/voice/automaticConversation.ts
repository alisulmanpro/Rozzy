import { paisaToUrdu } from './urduMoney';
import type { ParsedItem } from '@/domain/nlu';
import { prepareDirectVoiceBill } from '@/domain/voice/directBilling';
import type { CreateBillItemInput } from '@/domain/records';
import { isRemoveLast, readBackLine } from './readBack';

export type ConversationPhase =
  | 'standby'
  | 'awaitingStart'
  | 'collectingItems'
  | 'awaitingMore'
  | 'awaitingConfirmation'
  | 'saving';

export type AutomaticConversation = {
  phase: ConversationPhase;
  items: CreateBillItemInput[];
  totalPaisa: number;
  /** What each spoken line added, newest last, so "galat" can take the last line back out. */
  batches: { count: number; paisa: number }[];
};

export function initialConversation(): AutomaticConversation {
  return {
    phase: 'standby',
    items: [],
    totalPaisa: 0,
    batches: [],
  };
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?،۔؟]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isWakePhrase(text: string): boolean {
  return [
    'hello rozzy',
    'hello rozy',
    'hello rosy',
    'hey rozzy',
    'hey rozy',
    'hey rosy',
    'hi rozzy',
    'ہیلو روزی',
    'ہیلو روزیّ',
    'ہے روزی',
    'ہائے روزی',
  ].includes(normalize(text));
}

export function isYesReply(text: string): boolean {
  return [
    'yes',
    'haan',
    'han',
    'ji',
    'ji haan',
    'ji han',
    'g han',
    'جی',
    'ہاں',
    'جی ہاں',
  ].includes(normalize(text));
}

function isStartAgreement(text: string): boolean {
  return isYesReply(text) || [
    'g',
    'jee',
    'bilkul',
    'ji bilkul',
    'haan bana do',
    'ji bana dein',
    'جی بالکل',
    'بالکل',
    'ہاں بنا دو',
    'جی بنا دیں',
    'بنا دو',
    'بنا دیں',
  ].includes(normalize(text));
}

export function isPaymentConfirmation(text: string): boolean {
  return isYesReply(text) &&
    !['ji', 'جی'].includes(normalize(text));
}

/** "total batao": the shopkeeper asks what the bill is so far. */
export function isTotalQuestion(text: string): boolean {
  return [
    'total',
    'total batao',
    'total kitna',
    'total kitna hua',
    'total kitna hai',
    'kitne hue',
    'kitne hue hain',
    'ab tak kitna',
    'ab tak kitna hua',
    'کل',
    'ٹوٹل',
    'ٹوٹل بتاؤ',
    'ٹوٹل کتنا',
    'ٹوٹل کتنا ہوا',
    'کتنے ہوئے',
    'اب تک کتنا',
    'اب تک کتنا ہوا',
  ].includes(normalize(text));
}

export function isNoReply(text: string): boolean {
  return [
    'no',
    'nahi',
    'nahin',
    'ji nahi',
    'نہیں',
    'جی نہیں',
  ].includes(normalize(text));
}

export function isFinishOrder(text: string): boolean {
  const extraCommands = [
    'banao',
    'bana do',
    'bill banao',
    'bill banaen',
    'bill banayein',
    'make bill',
    'make the bill',
    'بناؤ',
    'بنا دو',
    'بنا دیں',
    'بنائیں',
    'بل بناؤ',
    'بل بنائیں',
    'بل بناو',
    'حساب بناؤ',
    'حساب بنا دو',
    'حساب بنا دیں',
    'حساب بنائیں',
  ];

  if (extraCommands.includes(normalize(text))) {
    return true;
  }

  return [
    'bas',
    'bill bana do',
    'bill bana dein',
    'bill bna do',
    'aur kuch nahi',
    'بس',
    'بل بنا دو',
    'بل بنا دیں',
    'اور کچھ نہیں',
  ].includes(normalize(text));
}

export const voicePrompts = {
  wake: 'جی، سن رہی ہوں۔ New bill بنانا ہے؟',
  items: 'جی، items بتائیں۔',
  more: 'اور کچھ add کرنا ہے، یا bill بنا دوں؟',
  moreShort: 'اور؟',
  removed: 'ٹھیک ہے، ہٹا دیا۔',
  totalSoFar: (totalPaisa: number) => `اب تک کل ${paisaToUrdu(totalPaisa)}۔`,
  nothingToRemove: 'ہٹانے کے لیے کچھ نہیں ہے۔',
  cancelled: 'ٹھیک ہے، بل محفوظ نہیں کیا گیا۔',
  retry: 'Sorry، دوبارہ بتائیں۔',
  confirm: (totalPaisa: number) =>
    `کل ${paisaToUrdu(totalPaisa)} ہوئے۔ کیا پوری نقد رقم وصول ہو گئی ہے اور بل محفوظ کر دوں؟`,
  saved: (totalPaisa: number) =>
    `آپ کا ${paisaToUrdu(totalPaisa)} کا بل بن گیا ہے۔`,
};

export type ConversationAction =
  | 'listen'
  | 'speak'
  | 'parseItems'
  | 'saveBill';

export type ConversationTransition = {
  state: AutomaticConversation;
  action: ConversationAction;
  message?: string;
};

export function handleVoiceReply(
  state: AutomaticConversation,
  text: string,
): ConversationTransition {
  switch (state.phase) {
    case 'standby':
      return isWakePhrase(text)
        ? {
            state: { ...state, phase: 'awaitingStart' },
            action: 'speak',
            message: voicePrompts.wake,
          }
        : { state, action: 'listen' };

    case 'awaitingStart':
      if (isStartAgreement(text)) {
        return {
          state: { ...state, phase: 'collectingItems' },
          action: 'speak',
          message: voicePrompts.items,
        };
      }

      if (isNoReply(text)) {
        return {
          state: initialConversation(),
          action: 'listen',
        };
      }

      return {
        state: { ...state, phase: 'collectingItems' },
        action: 'parseItems',
      };

    case 'collectingItems':
    case 'awaitingMore':
      if (isRemoveLast(text)) return removeLastLine(state);

      if (isTotalQuestion(text)) {
        return {
          state,
          action: 'speak',
          message:
            state.items.length === 0
              ? voicePrompts.items
              : voicePrompts.totalSoFar(state.totalPaisa),
        };
      }

      if (isFinishOrder(text) || isNoReply(text)) {
        if (state.items.length === 0) {
          return {
            state,
            action: 'speak',
            message: voicePrompts.items,
          };
        }

        return {
          state: { ...state, phase: 'awaitingConfirmation' },
          action: 'speak',
          message: voicePrompts.confirm(
            state.totalPaisa,
          ),
        };
      }

      if (isYesReply(text)) {
        return {
          state: { ...state, phase: 'collectingItems' },
          action: 'speak',
          message: voicePrompts.items,
        };
      }

      return { state, action: 'parseItems' };

    case 'awaitingConfirmation':
      if (isRemoveLast(text)) return removeLastLine(state);

      if (isPaymentConfirmation(text) && state.items.length > 0) {
        return {
          state: { ...state, phase: 'saving' },
          action: 'saveBill',
        };
      }

      if (isNoReply(text)) {
        return {
          state: { ...state, phase: 'awaitingMore' },
          action: 'speak',
          message: 'بل محفوظ نہیں ہوا۔ اور کچھ شامل کرنا ہے یا بل بنا دوں؟',
        };
      }

      return {
        state,
        action: 'speak',
        message: voicePrompts.confirm(
          state.totalPaisa,
        ),
      };

    case 'saving':
      return { state, action: 'listen' };
  }
}

function removeLastLine(state: AutomaticConversation): ConversationTransition {
  const last = state.batches[state.batches.length - 1];

  if (!last || state.items.length < last.count) {
    return {
      state,
      action: 'speak',
      message: voicePrompts.nothingToRemove,
    };
  }

  const items = state.items.slice(0, state.items.length - last.count);

  return {
    state: {
      phase: items.length > 0 ? 'awaitingMore' : 'collectingItems',
      items,
      totalPaisa: state.totalPaisa - last.paisa,
      batches: state.batches.slice(0, -1),
    },
    action: 'speak',
    message: voicePrompts.removed,
  };
}

export function acceptParsedItems(
  state: AutomaticConversation,
  parsedItems: readonly ParsedItem[],
  needsReview = false,
): ConversationTransition {
  if (
    state.phase !== 'collectingItems' &&
    state.phase !== 'awaitingMore'
  ) {
    return { state, action: 'listen' };
  }

  const result = prepareDirectVoiceBill(parsedItems);

  if (!result.ok || needsReview) {
    return {
      state: { ...state, phase: 'collectingItems' },
      action: 'speak',
      message: result.ok ? voicePrompts.retry : result.message,
    };
  }

  const totalPaisa = state.totalPaisa + result.totalPaisa;

  if (!Number.isSafeInteger(totalPaisa)) {
    return {
      state,
      action: 'speak',
      message: voicePrompts.retry,
    };
  }

  return {
    state: {
      phase: 'awaitingMore',
      items: [...state.items, ...result.items],
      totalPaisa,
      batches: [
        ...state.batches,
        { count: result.items.length, paisa: result.totalPaisa },
      ],
    },
    action: 'speak',
    message: `${readBackLine(result.items, result.totalPaisa)}۔ ${voicePrompts.moreShort}`,
  };
}
