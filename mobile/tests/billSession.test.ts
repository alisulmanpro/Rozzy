/**
 * Task 4: the bill session (B9 one bill in pieces, B10 nothing keeps listening when the screen closes),
 * tested with a fake microphone and fake timers. The real phone only changes WHEN these events come.
 */
import { BillSession, type RecognitionEngine } from '@/features/voice/billSession';

type Calls = { start: string[]; stop: number; abort: number };

function setup(engineOverrides: Partial<RecognitionEngine> = {}) {
  const calls: Calls = { start: [], stop: 0, abort: 0 };
  const sentences: string[] = [];
  const messages: string[] = [];
  const transcripts: { text: string; raw: string }[] = [];

  const engine: RecognitionEngine = {
    start: (lang) => {
      calls.start.push(lang);
    },
    stop: () => {
      calls.stop += 1;
    },
    abort: () => {
      calls.abort += 1;
    },
    ...engineOverrides,
  };

  const session = new BillSession(engine, {
    onSentence: (sentence) => sentences.push(sentence),
    onMessage: (message) => messages.push(message),
    onTranscript: (text, raw) => transcripts.push({ text, raw }),
  });

  /** the phone says "I started" after start() */
  const begin = (lang = 'ur-PK', singleShot = false) => {
    session.begin(lang, singleShot);
    session.onStart();
  };

  return { session, calls, sentences, messages, transcripts, begin };
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('one bill in one session', () => {
  it('turns Urdu script into one Roman sentence when the shopkeeper taps stop', () => {
    const { session, calls, sentences, transcripts, begin } = setup();
    begin();

    session.onResult('دو کلو آٹا اور ایک کلو چینی', false);
    session.onResult('دو کلو آٹا اور ایک کلو چینی', true);
    expect(sentences).toEqual([]); // nothing is sent yet: he may go on

    session.finish();
    expect(calls.stop).toBe(1);
    session.onEnd(); // the phone says it stopped

    expect(sentences).toEqual(['do kilo ata aur aik kilo cheeni']);
    expect(transcripts[transcripts.length - 1]).toEqual({
      text: 'do kilo ata aur aik kilo cheeni',
      raw: 'دو کلو آٹا اور ایک کلو چینی',
    });
    expect(session.isOpen).toBe(false);
  });

  it('keeps Roman text as it is and shows no "phone heard" text', () => {
    const { session, sentences, transcripts, begin } = setup();
    begin();

    session.onResult('do kilo ata aur ek kilo cheeni', true);
    session.finish();
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata aur ek kilo cheeni']);
    expect(transcripts[0].raw).toBe('');
  });

  it('collects pieces said with pauses and ends on "bas" (the end word is not sent)', () => {
    const { session, calls, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    jest.advanceTimersByTime(1000); // a short pause is fine
    session.onResult('ایک کلو چینی بس', true);

    expect(calls.stop).toBe(1); // "bas" ends the session
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata aur aik kilo cheeni']);
  });

  it('ends on an end word that is still only a guess (interim) and does not count the last piece twice', () => {
    const { session, sentences, calls, begin } = setup();
    begin();

    session.onResult('do kilo ata khatam', false);
    expect(calls.stop).toBe(1);

    // after stop() the phone sends the final words, with the end word again
    session.onResult('do kilo ata khatam', true);
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata']);
  });

  it('ends after 3 seconds of silence', () => {
    const { session, calls, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    jest.advanceTimersByTime(2900);
    expect(calls.stop).toBe(0);

    jest.advanceTimersByTime(200);
    expect(calls.stop).toBe(1);
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata']);
  });

  it('starts counting the silence again when he speaks again', () => {
    const { session, calls, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    jest.advanceTimersByTime(2500);
    session.onSpeechStart(); // he talks again: no timer while he talks
    jest.advanceTimersByTime(5000);
    expect(calls.stop).toBe(0);

    session.onResult('ek kilo cheeni', true);
    session.onSpeechEnd();
    jest.advanceTimersByTime(3100);
    expect(calls.stop).toBe(1);
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata aur ek kilo cheeni']);
  });

  it('does not double the bill when the phone sends the whole sentence again with every final result', () => {
    const { session, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    session.onResult('do kilo ata ek kilo cheeni', true);
    session.finish();
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata ek kilo cheeni']);
  });

  it('uses the words that were still a guess when the phone never sends a final result', () => {
    const { session, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', false);
    session.finish();
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata']);
  });

  it('says so when he only said "bas"', () => {
    const { session, sentences, messages, begin } = setup();
    begin();

    session.onResult('بس', true);
    session.onEnd();

    expect(sentences).toEqual([]);
    expect(messages).toEqual(['Kuch sunai nahi diya. Dobara mic dabayein aur bolein.']);
  });

  it('answering a question ends at the first finished sentence', () => {
    const { session, calls, sentences, begin } = setup();
    begin('ur-PK', true);

    session.onResult('ہاں', true);
    expect(calls.stop).toBe(1);
    session.onEnd();

    expect(sentences).toEqual(['haan']);
  });
});

describe('a phone that stops listening by itself', () => {
  it('listens again after a pause and keeps what was said before (Android 12 and below)', () => {
    const { session, calls, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    session.onEnd(); // the phone stopped after the first sentence
    expect(calls.start).toEqual(['ur-PK']);

    jest.advanceTimersByTime(300);
    expect(calls.start).toEqual(['ur-PK', 'ur-PK']); // listening again
    session.onStart();

    session.onResult('ek kilo cheeni', true);
    jest.advanceTimersByTime(3100); // silence ends the session
    session.onEnd();

    expect(sentences).toEqual(['do kilo ata aur ek kilo cheeni']);
  });

  it('gives up after a few restarts that heard nothing', () => {
    const { session, calls, sentences, messages, begin } = setup();
    begin();

    for (let i = 0; i < 3; i += 1) {
      session.onEnd();
      jest.advanceTimersByTime(300);
      session.onStart();
    }
    expect(calls.start).toHaveLength(4);

    session.onEnd(); // the 4th time in a row without a word
    expect(sentences).toEqual([]);
    expect(messages).toEqual(['Awaaz sunai nahi di. Mic ke paas bol kar dobara koshish karein.']);
    expect(session.isOpen).toBe(false);
  });

  it('sends the words it has after the restarts give up', () => {
    const { session, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    for (let i = 0; i < 4; i += 1) {
      session.onEnd();
      jest.advanceTimersByTime(300);
      session.onStart();
    }

    expect(sentences).toEqual(['do kilo ata']);
  });

  it('flushes after the grace time when the phone never says it stopped', () => {
    const { session, calls, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    session.finish();
    expect(sentences).toEqual([]);

    jest.advanceTimersByTime(1600);
    expect(calls.abort).toBe(1);
    expect(sentences).toEqual(['do kilo ata']);
  });
});

describe('problems', () => {
  it('"no speech" after words ends the bill, it is not an error', () => {
    const { session, sentences, messages, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    session.onError('no-speech');

    expect(sentences).toEqual(['do kilo ata']);
    expect(messages).toEqual([]);
  });

  it('"no speech" with nothing said tells him and closes the session', () => {
    const { session, sentences, messages, begin } = setup();
    begin();

    session.onError('no-speech');

    expect(sentences).toEqual([]);
    expect(messages[0]).toMatch(/Awaaz sunai nahi di/);
    expect(session.isOpen).toBe(false);
  });

  it('other errors tell him what to do and throw the words away', () => {
    const { session, sentences, messages, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    session.onError('network');

    expect(sentences).toEqual([]);
    expect(messages[0]).toMatch(/Internet/);
    expect(session.isOpen).toBe(false);

    session.onEnd(); // the phone's "end" after the error does nothing
    expect(sentences).toEqual([]);
  });

  it('falls back to Urdu when Punjabi is not installed on the phone', () => {
    const { session, calls, messages, sentences, begin } = setup();
    begin('pa-PK');

    session.onError('language-not-supported');
    expect(messages[0]).toMatch(/Urdu use ho rahi hai/);

    jest.advanceTimersByTime(300);
    expect(calls.start).toEqual(['pa-PK', 'ur-PK']);

    session.onStart();
    session.onResult('do kilo ata', true);
    session.finish();
    session.onEnd();
    expect(sentences).toEqual(['do kilo ata']);
  });

  it('does not start twice when the phone also says "end" after the language error', () => {
    const { session, calls, begin } = setup();
    begin('pa-PK');

    session.onError('language-not-supported');
    session.onEnd();
    jest.advanceTimersByTime(1000);

    expect(calls.start).toEqual(['pa-PK', 'ur-PK']);
  });

  it('tells him when the phone cannot start listening', () => {
    const { session, messages } = setup({
      start: () => {
        throw new Error('no service');
      },
    });

    session.begin('ur-PK');

    expect(messages[0]).toMatch(/start nahi ho saki/);
    expect(session.isOpen).toBe(false);
  });
});

describe('closing the screen (B10)', () => {
  it('stops the microphone and sends nothing', () => {
    const { session, calls, sentences, begin } = setup();
    begin();

    session.onResult('do kilo ata', true);
    session.dispose();

    expect(calls.abort).toBe(1);
    jest.advanceTimersByTime(10000); // the silence timer must not fire
    expect(calls.stop).toBe(0);

    session.onEnd();
    session.onResult('ek kilo cheeni', true);
    expect(sentences).toEqual([]);
  });

  it('does nothing when it was not listening', () => {
    const { session, calls } = setup();
    session.dispose();
    expect(calls.abort).toBe(0);
  });

  it('cancels a restart that was waiting', () => {
    const { session, calls, begin } = setup();
    begin();

    session.onEnd(); // a restart is waiting
    session.dispose();
    jest.advanceTimersByTime(1000);

    expect(calls.start).toEqual(['ur-PK']);
  });

  it('turns the microphone off when it only started after the session was closed', () => {
    const { session, calls } = setup();
    session.begin('ur-PK'); // "start" has not arrived yet
    session.dispose();
    const abortsBefore = calls.abort;

    session.onStart();

    expect(calls.abort).toBe(abortsBefore + 1);
    expect(session.isListening).toBe(false);
  });
});
