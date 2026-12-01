/**
 * Task 4 (B9, B10): the "one bill, said in pieces" session, with no React and no phone code inside,
 * so every rule can be tested with a fake microphone and fake timers (tests/billSession.test.ts).
 *
 * A session starts when the shopkeeper taps the mic and ends when
 *   - he says an end word ("bas", "khatam", "ho gaya"), or
 *   - nothing was said for SILENCE_TIMEOUT_MS, or
 *   - he taps the mic again.
 * Then everything he said goes out as ONE sentence (`onSentence`).
 * The phone's recognizer often stops by itself after a pause: while the session is open it is started again.
 */
import { describeRecognitionError } from './voiceErrors';
import { normalizeTranscript } from './urduScript';
import { SILENCE_TIMEOUT_MS, addFinalPart, joinUtterances, splitEndWord } from './voiceSession';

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

const DEFAULT_OPTIONS: BillSessionOptions = {
  silenceMs: SILENCE_TIMEOUT_MS,
  stopGraceMs: 1500,
  maxSilentRestarts: 3,
  restartDelayMs: 250,
};

const NOTHING_HEARD = 'Awaaz sunai nahi di. Mic ke paas bol kar dobara koshish karein.';

type Timer = ReturnType<typeof setTimeout>;

export class BillSession {
  private open = false;
  private finishing = false;
  private listening = false;
  private singleShot = false;
  private lang = 'ur-PK';
  private parts: string[] = [];
  private interim = '';
  private silentRestarts = 0;
  private silenceTimer: Timer | null = null;
  private stopTimer: Timer | null = null;
  private restartTimer: Timer | null = null;
  private readonly options: BillSessionOptions;

  constructor(
    private readonly engine: RecognitionEngine,
    private callbacks: BillSessionCallbacks,
    options: Partial<BillSessionOptions> = {},
  ) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /** The screen gives the newest callbacks after every render, so they never use old state. */
  setCallbacks(callbacks: BillSessionCallbacks): void {
    this.callbacks = callbacks;
  }

  /** A session is running (the microphone may be between two starts). */
  get isOpen(): boolean {
    return this.open;
  }

  /** The microphone is on right now. */
  get isListening(): boolean {
    return this.listening;
  }

  /**
   * Starts a session.
   * @param singleShot an answer to a question ("haan / nahi"): the first finished sentence ends it.
   */
  begin(lang: string, singleShot = false): void {
    this.reset();
    this.open = true;
    this.lang = lang;
    this.singleShot = singleShot;

    try {
      this.engine.start(lang);
    } catch {
      this.reset();
      this.callbacks.onMessage('Voice recognition start nahi ho saki. Dobara koshish karein.');
    }
  }

  /** The shopkeeper taps the mic while it listens: that is the whole bill. */
  finish(): void {
    if (!this.open || this.finishing) return;

    this.finishing = true;
    this.clear('silenceTimer');
    this.clear('restartTimer');

    if (!this.listening) {
      this.flush();
      return;
    }

    this.engine.stop();
    // The "end" event normally flushes. This is only for a recognizer that never answers.
    this.stopTimer = setTimeout(() => {
      this.stopTimer = null;
      if (this.listening) {
        this.listening = false;
        this.engine.abort();
      }
      this.flush();
    }, this.options.stopGraceMs);
  }

  /** The screen closes: stop everything, say nothing. */
  dispose(): void {
    const wasActive = this.open || this.listening;
    this.reset();
    this.listening = false;
    if (wasActive) this.engine.abort();
  }

  // ── events from the recognizer ──

  onStart(): void {
    // the session was closed while the microphone was still starting: do not leave it on
    if (!this.open) {
      this.engine.abort();
      return;
    }

    this.listening = true;
  }

  onEnd(): void {
    this.listening = false;
    if (!this.open) return;

    if (this.finishing) {
      this.flush();
      return;
    }

    // The recognizer stopped by itself (Android 12 and below has no continuous mode, or it gave up after
    // a pause) but the bill is not finished: listen again so the shopkeeper can go on.
    if (this.silentRestarts >= this.options.maxSilentRestarts) {
      if (this.hasWords()) {
        this.finish();
      } else {
        this.reset();
        this.callbacks.onMessage(NOTHING_HEARD);
      }
      return;
    }

    this.silentRestarts += 1;
    this.scheduleRestart();
  }

  onSpeechStart(): void {
    // he is talking again: the silence is counted from the next words
    this.clear('silenceTimer');
  }

  onSpeechEnd(): void {
    if (this.open && !this.finishing && this.hasWords()) this.armSilenceTimer();
  }

  onResult(raw: string, isFinal: boolean): void {
    if (!this.open) return;

    const heard = raw.trim();
    if (!heard) return;

    this.silentRestarts = 0;

    // Urdu script -> Roman Urdu (B8), then cut "bas / khatam / ho gaya" off the end
    const normalized = normalizeTranscript(heard);
    const { text, ended } = splitEndWord(normalized);

    if (isFinal) {
      this.parts = addFinalPart(this.parts, text);
      this.interim = '';
    } else {
      this.interim = text;
    }

    this.callbacks.onTranscript(
      joinUtterances([...this.parts, this.interim]),
      heard !== normalized ? heard : '',
    );

    // after stop() the last words may still arrive; they are added but do not start another finish
    if (this.finishing) return;

    if (ended || (isFinal && this.singleShot)) {
      this.finish();
    } else if (this.hasWords()) {
      this.armSilenceTimer();
    }
  }

  onError(code: string): void {
    this.listening = false;
    // the app stopped the recognition itself, or the session was already closed
    if (!this.open) return;

    const info = describeRecognitionError(code, this.lang);

    // The phone gave up waiting. If words were said, the bill is finished; it is not an error.
    if (info.silence && this.hasWords()) {
      this.flush();
      return;
    }

    // Punjabi is not installed on this phone: go on in Urdu
    if (info.languageUnsupported) {
      this.lang = 'ur-PK';
      if (info.message) this.callbacks.onMessage(info.message);
      this.scheduleRestart();
      return;
    }

    this.reset();
    if (info.message) this.callbacks.onMessage(info.message);
  }

  // ── inside ──

  private hasWords(): boolean {
    return this.parts.length > 0 || this.interim !== '';
  }

  private clear(timer: 'silenceTimer' | 'stopTimer' | 'restartTimer'): void {
    const handle = this[timer];
    if (handle) {
      clearTimeout(handle);
      this[timer] = null;
    }
  }

  private reset(): void {
    this.open = false;
    this.finishing = false;
    this.singleShot = false;
    this.parts = [];
    this.interim = '';
    this.silentRestarts = 0;
    this.clear('silenceTimer');
    this.clear('stopTimer');
    this.clear('restartTimer');
  }

  private armSilenceTimer(): void {
    this.clear('silenceTimer');
    this.silenceTimer = setTimeout(() => {
      this.silenceTimer = null;
      this.finish();
    }, this.options.silenceMs);
  }

  /** Listens again after a short moment. Only one restart can be waiting at a time. */
  private scheduleRestart(): void {
    if (this.restartTimer) return;

    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (!this.open || this.finishing || this.listening) return;

      try {
        this.engine.start(this.lang);
      } catch {
        this.reset();
        this.callbacks.onMessage('Voice recognition dobara start nahi ho saki. Mic dobara dabayein.');
      }
    }, this.options.restartDelayMs);
  }

  /** Everything said goes to the NLU as one sentence. */
  private flush(): void {
    if (!this.open) return;

    const parts = [...this.parts];
    if (this.interim) parts.push(this.interim);
    this.reset();

    const sentence = joinUtterances(parts);

    if (!sentence) {
      this.callbacks.onMessage('Kuch sunai nahi diya. Dobara mic dabayein aur bolein.');
      return;
    }

    this.callbacks.onSentence(sentence);
  }
}
