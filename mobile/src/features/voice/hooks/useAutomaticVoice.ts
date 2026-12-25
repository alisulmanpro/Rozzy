import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useIsFocused } from 'expo-router';
import Constants, { AppOwnership } from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';

import { useServices } from '@/data/ServicesProvider';
import { useSessionStore } from '@/state/sessionStore';

import type { ListeningStatus } from '../automaticListening';
import { isShiftRunning, startShift, stopShift } from '../shiftService';
import type { BillRecord } from '@/domain/records';
import {
  initialConversation,
  type AutomaticConversation,
} from '@/domain/voice/automaticConversation';

let cleanupQueue: Promise<void> = Promise.resolve();

export function useAutomaticVoice(enabled: boolean) {
  const services = useServices();
  const focused = useIsFocused();

  const accountId = useSessionStore((s) => s.accountId);
  const shopId = useSessionStore((s) => s.shop?.id);

  const [foreground, setForeground] = useState(
    AppState.currentState === 'active',
  );

  const [status, setStatus] =
    useState<ListeningStatus>('stopped');

  const [conversation, setConversation] =
    useState<AutomaticConversation>(initialConversation);

  const [audioLevel, setAudioLevel] = useState(0);

  const [receipt, setReceipt] = useState<{
    bill: BillRecord;
    accountId: string;
    shopId: string;
  } | null>(null);

  // "Dukaan shuru": while voice is on, a microphone foreground service keeps listening with the screen off
  const [shiftOn, setShiftOn] = useState(false);
  const wantShift = Boolean(enabled && focused && accountId && shopId);

  useEffect(() => {
    if (!wantShift) return;
    let cancelled = false;
    void startShift().then((ok) => {
      if (ok && !cancelled) setShiftOn(true);
    });
    return () => {
      cancelled = true;
      setShiftOn(false);
      void stopShift();
    };
  }, [wantShift]);

  const awake = foreground || shiftOn;

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (state) => setForeground(state === 'active'),
    );

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (
      !enabled ||
      !focused ||
      !awake ||
      !accountId ||
      !shopId
    ) {
      return;
    }

    let cancelled = false;

    let lifecycle:
      | ReturnType<
          typeof import('../automaticListening').createAutomaticListening
        >
      | undefined;

    const active = () => {
      const session = useSessionStore.getState();

      return (
        !cancelled &&
        (AppState.currentState === 'active' || isShiftRunning()) &&
        session.checked &&
        session.accountId === accountId &&
        session.shop?.id === shopId
      );
    };

    const start = async () => {
      await cleanupQueue;

      if (!active()) return;

      setAudioLevel(0);
      setConversation(initialConversation());
      setReceipt(null);
      setStatus('starting');

      if (
        Platform.OS !== 'android' ||
        Constants.appOwnership === AppOwnership.Expo ||
        !requireOptionalNativeModule('ExpoSpeechRecognition')
      ) {
        setStatus('unavailable');
        return;
      }

      try {
        const { createAutomaticController } =
          await import('../automaticController');

        const { createAutomaticListening } =
          await import('../automaticListening');

        if (!active()) return;

        const controller = createAutomaticController(
          services,
          accountId,
          shopId,
          active,
          (state) => {
            if (active()) setConversation(state);
          },
          (activity) => {
            if (active()) setStatus(activity);
          },
          (bill) => {
            if (active()) {
              setReceipt({ bill, accountId, shopId });
            }
          },
        );

        lifecycle = createAutomaticListening(
          controller,
          active,
          (nextStatus) => {
            if (!active()) return;
            setStatus(nextStatus);

            if (nextStatus === 'listening') {
              setReceipt(null);
            }
          },
          (level) => {
            if (active()) setAudioLevel(level);
          },
        );

        await lifecycle.start();
      } catch {
        if (active()) setStatus('unavailable');
      }
    };

    void start();

    return () => {
      cancelled = true;

      const previous = lifecycle;

      if (previous) {
        cleanupQueue = cleanupQueue
          .then(() => previous.dispose())
          .catch(() => {});
      }
    };
  }, [
    enabled,
    focused,
    awake,
    accountId,
    shopId,
    services,
  ]);

  const running = Boolean(
    enabled && focused && awake && accountId && shopId,
  );

  return {
    status: running ? status : 'stopped',
    phase: running ? conversation.phase : 'standby',
    items: running ? conversation.items : [],
    totalPaisa: running ? conversation.totalPaisa : 0,
    savedBill:
      running &&
      receipt?.accountId === accountId &&
      receipt?.shopId === shopId
        ? receipt.bill
        : null,
    audioLevel: running ? audioLevel : 0,
    isListening: running && status === 'listening',
  };
}
