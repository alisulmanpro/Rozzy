import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import {
  prepareAutomaticRecognition,
  startAutomaticRecognition,
  stopAutomaticRecognition,
} from './automaticRecognition';

import {
  getSelectedUrduVoice,
  stopAutomaticSpeech,
} from './automaticSpeech';

import type { createAutomaticController } from './automaticController';

type Controller = ReturnType<typeof createAutomaticController>;

export type ListeningStatus =
  | 'starting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'success'
  | 'paused'
  | 'voice-required'
  | 'unavailable'
  | 'stopped';

export function createAutomaticListening(
  controller: Controller,
  isActive: () => boolean,
  onStatus: (status: ListeningStatus) => void,
  onVolume: (level: number) => void,
) {
  let disposed = false;
  let processing = false;
  let starting = false;
  let accepting = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const active = () => !disposed && isActive();

  const status = (value: ListeningStatus) => {
    if (active()) onStatus(value);
  };

  function schedule(delay = 150) {
    if (!active() || processing || timer) return;

    if (!controller.canListen() || failures >= 5) {
      status('paused');
      return;
    }

    timer = setTimeout(() => {
      timer = null;

      if (starting) {
        schedule(500);
        return;
      }

      void listen();
    }, delay);
  }

  async function listen() {
    if (!active() || processing || starting) return;

    if (!controller.canListen()) {
      status('paused');
      return;
    }

    starting = true;

    console.log('[ROZZY Voice] Starting listening cycle');

    try {
      accepting = false;

      const started = await startAutomaticRecognition(
        controller.getState().phase === 'standby',
        active,
      );

      if (!active()) return;

      if (!started) {
        console.log('[ROZZY Voice] Recognition start failed');
        failures++;
        schedule(1000);
        return;
      }

      console.log('[ROZZY Voice] Recognition start requested');

      for (let attempt = 0; attempt < 20; attempt++) {
        if (!active() || accepting || processing || timer) return;

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 250),
        );
      }

      if (!active() || accepting || processing || timer) return;

      console.log('[ROZZY Voice] Recognition start timeout');

      failures++;

      const stopped = await stopAutomaticRecognition();

      if (!active()) return;

      if (!stopped) {
        failures = 5;
        status('unavailable');
        return;
      }

      schedule(1500);
    } catch {
      failures++;
      console.log('[ROZZY Voice] Listening cycle failed');
      schedule(1500);
    } finally {
      starting = false;
    }
  }

  const subscriptions = [
    ExpoSpeechRecognitionModule.addListener('start', () => {
      if (!active() || processing) return;

      console.log('[ROZZY Voice] Recognition started');
      accepting = true;
      failures = 0;
      status('listening');
    }),

    ExpoSpeechRecognitionModule.addListener('volumechange', (event) => {
      if (active() && accepting) {
        onVolume(Math.max(0, Math.min(1, (event.value + 2) / 12)));
      }
    }),

    ExpoSpeechRecognitionModule.addListener('result', (event) => {
      if (!active() || !accepting || processing || !event.isFinal) {
        return;
      }

      const text = event.results[0]?.transcript?.trim();

      if (!text) return;

      accepting = false;
      processing = true;
      failures = 0;
      onVolume(0);
      status('processing');

      void (async () => {
        try {
          const stopped = await stopAutomaticRecognition();

          if (!active()) return;

          if (!stopped) {
            failures = 5;
            status('paused');
            return;
          }

          await controller.handleTranscript(text);
        } finally {
          processing = false;

          if (active()) schedule();
        }
      })();
    }),

    ExpoSpeechRecognitionModule.addListener('end', () => {
      if (!active()) return;

      accepting = false;
      onVolume(0);

      console.log('[ROZZY Voice] Recognition ended');

      if (!processing) schedule(200);
    }),

    ExpoSpeechRecognitionModule.addListener('error', (event) => {
      if (!active() || processing) return;

      console.log('[ROZZY Voice] Recognition error:', event.error);

      accepting = false;
      onVolume(0);

      if (
        event.error === 'not-allowed' ||
        event.error === 'service-not-allowed' ||
        event.error === 'language-not-supported'
      ) {
        failures = 5;
        status('unavailable');
        return;
      }

      if (
        event.error !== 'no-speech' &&
        event.error !== 'speech-timeout'
      ) {
        failures++;
      }

      schedule(
        event.error === 'no-speech' ||
        event.error === 'speech-timeout'
          ? 200
          : 1500,
      );
    }),
  ];

  return {
    async start() {
      status('starting');

      try {
        const voice = await getSelectedUrduVoice();

        if (!active()) return;

        if (!voice) {
          status('voice-required');
          return;
        }

        const ready = await prepareAutomaticRecognition();

        if (!active()) return;

        if (!ready) {
          status('unavailable');
          return;
        }

        await listen();
      } catch {
        status('unavailable');
      }
    },

    async dispose() {
      disposed = true;
      accepting = false;

      if (timer) clearTimeout(timer);

      subscriptions.forEach((subscription) => subscription.remove());

      controller.dispose();

      await Promise.allSettled([
        stopAutomaticRecognition(),
        stopAutomaticSpeech(),
      ]);
    },
  };
}
