/** The parts a BillSession is built from (Task 7: kept apart so billSession.ts stays short). */
import { SILENCE_TIMEOUT_MS } from '@/domain/voice/voiceSession';

/** The microphone. In the app this is ExpoSpeechRecognitionModule. */
export interface RecognitionEngine {
  /** May throw when the phone cannot start. */
  start(lang: string): void;
  stop(): void;
  abort(): void;
}

export interface BillSessionCallbacks {
  /** What the shopkeeper has said so far (Roman Urdu), and what the phone really returned when that was Urdu script. */
  onTranscript(text: string, heardRaw: string): void;
  /** The whole bill, as one sentence for the NLU. */
  onSentence(sentence: string): void;
  /** Something to tell the shopkeeper: nothing heard, a problem with the microphone. */
  onMessage(message: string): void;
}

export interface BillSessionOptions {
  silenceMs: number;
  /** After stop(): how long to wait for the last words and the "end" event. */
  stopGraceMs: number;
  /** The recognizer may stop by itself this many times in a row without hearing anything. */
  maxSilentRestarts: number;
  restartDelayMs: number;
}

export const DEFAULT_OPTIONS: BillSessionOptions = {
  silenceMs: SILENCE_TIMEOUT_MS,
  stopGraceMs: 1500,
  maxSilentRestarts: 3,
  restartDelayMs: 250,
};
