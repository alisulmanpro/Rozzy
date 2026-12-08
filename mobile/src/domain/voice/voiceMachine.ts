/**
 * The Voice screen as one state machine (Task 8).
 *
 * Before, the screen had six booleans (starting, recognizing, speaking, assistant speaking,
 * processing, ...) that could disagree. Now one `phase` says where we are, and the reducer
 * decides which events are allowed in it. Anything else is ignored, so e.g. a late "mic opened"
 * while the bill is being processed cannot flip the screen back to listening.
 *
 *   idle ──press──▶ starting ──mic open──▶ listening ──sentence──▶ processing
 *     ▲                │ fail                  │ mic closed, nothing said      │
 *     └────────────────┴───────────────────────┘                               │
 *   processing ──ask──▶ asking ──press──▶ starting ... (the answer is the next sentence)
 *   processing ──new item──▶ customItem ──saved / cancelled──▶ processing result
 *   processing ──done──▶ done (items went to the bill) | idle (nothing to add)
 *
 * `assistantSpeaking` is a flag, not a phase: Rozzy can talk in any phase.
 * Pure: no React, no Expo. Tested in tests/voiceMachine.test.ts.
 */

export type VoicePhase = 'idle' | 'starting' | 'listening' | 'processing' | 'asking' | 'customItem' | 'done';

export type VoiceState = {
  phase: VoicePhase;
  /** A question (which one? haan / nahi) is waiting for an answer. */
  questionOpen: boolean;
  /** The shopkeeper's voice is coming in right now. */
  userSpeaking: boolean;
  /** Rozzy is talking (text-to-speech). */
  assistantSpeaking: boolean;
  /** 0..1, drives the animation. */
  audioLevel: number;
  transcript: string;
  /** What the phone heard in Urdu script, shown small. */
  heardRaw: string;
  message: string;
};

export type VoiceEvent =
  | { type: 'PRESS_START' }
  | { type: 'START_FAILED'; message: string }
  | { type: 'MIC_OPENED' }
  | { type: 'MIC_CLOSED' }
  | { type: 'SPEECH_START' }
  | { type: 'SPEECH_END' }
  | { type: 'VOLUME'; level: number }
  | { type: 'TRANSCRIPT'; text: string; raw: string }
  | { type: 'SENTENCE' }
  | { type: 'ASK' }
  | { type: 'NOT_UNDERSTOOD' }
  | { type: 'CUSTOM_ITEM' }
  | { type: 'CUSTOM_DONE' }
  | { type: 'DONE'; addedItems: boolean }
  | { type: 'FAILED'; message: string }
  | { type: 'MESSAGE'; text: string }
  | { type: 'TTS_START' }
  | { type: 'TTS_END' }
  | { type: 'TTS_FAILED'; text: string }
  | { type: 'STOP' };

export const initialVoiceState: VoiceState = {
  phase: 'idle',
  questionOpen: false,
  userSpeaking: false,
  assistantSpeaking: false,
  audioLevel: 0,
  transcript: '',
  heardRaw: '',
  message: '',
};

export const TTS_FAILED_NOTE = '(Rozzy ki awaaz play nahi ho saki, isliye likh kar dikhaya hai.)';

/** Phases where the mic button may start a new listen. */
const CAN_START: readonly VoicePhase[] = ['idle', 'asking', 'done'];

/** Where to go when a listen or a run ends without a result. */
const rest = (s: VoiceState): VoicePhase => (s.questionOpen ? 'asking' : 'idle');

export function canStartListening(s: VoiceState): boolean {
  return CAN_START.includes(s.phase) && !s.assistantSpeaking;
}

export function voiceReducer(s: VoiceState, e: VoiceEvent): VoiceState {
  switch (e.type) {
    case 'PRESS_START':
      if (!canStartListening(s)) return s;
      return { ...s, phase: 'starting', message: '', transcript: '', heardRaw: '', audioLevel: 0 };

    case 'START_FAILED':
      if (s.phase !== 'starting') return s;
      return { ...s, phase: rest(s), message: e.message };

    case 'MIC_OPENED':
      if (s.phase !== 'starting' && s.phase !== 'listening') return s;
      return { ...s, phase: 'listening' };

    case 'MIC_CLOSED':
      // in processing the sentence already left: the mic closing changes nothing
      if (s.phase !== 'listening' && s.phase !== 'starting') {
        return { ...s, userSpeaking: false, audioLevel: s.assistantSpeaking ? s.audioLevel : 0 };
      }
      return { ...s, phase: rest(s), userSpeaking: false, audioLevel: 0 };

    case 'SPEECH_START':
      return s.phase === 'listening' ? { ...s, userSpeaking: true } : s;

    case 'SPEECH_END':
      return { ...s, userSpeaking: false, audioLevel: s.assistantSpeaking ? s.audioLevel : 0 };

    case 'VOLUME':
      if (s.phase !== 'listening' || s.assistantSpeaking) return s;
      return { ...s, audioLevel: Math.max(0, Math.min(1, e.level)) };

    case 'TRANSCRIPT':
      if (s.phase !== 'listening' && s.phase !== 'starting') return s;
      return { ...s, transcript: e.text, heardRaw: e.raw };

    case 'SENTENCE':
      if (s.phase !== 'listening' && s.phase !== 'starting' && s.phase !== 'idle' && s.phase !== 'asking') return s;
      return { ...s, phase: 'processing', userSpeaking: false, audioLevel: 0 };

    case 'ASK':
      if (s.phase !== 'processing') return s;
      return { ...s, phase: 'asking', questionOpen: true };

    case 'NOT_UNDERSTOOD':
      if (s.phase !== 'processing') return s;
      return { ...s, phase: rest(s) };

    case 'CUSTOM_ITEM':
      if (s.phase !== 'processing') return s;
      return { ...s, phase: 'customItem', questionOpen: false };

    case 'CUSTOM_DONE':
      // the form was saved or cancelled; the result (DONE) follows
      if (s.phase !== 'customItem') return s;
      return { ...s, phase: 'processing' };

    case 'DONE':
      if (s.phase !== 'processing') return s;
      return { ...s, phase: e.addedItems ? 'done' : 'idle', questionOpen: false };

    case 'FAILED':
      if (s.phase !== 'processing' && s.phase !== 'customItem') return { ...s, message: e.message };
      return { ...s, phase: 'idle', questionOpen: false, message: e.message };

    case 'MESSAGE':
      return { ...s, message: e.text };

    case 'TTS_START':
      return { ...s, assistantSpeaking: true, audioLevel: 0.65 };

    case 'TTS_END':
      return { ...s, assistantSpeaking: false, audioLevel: 0 };

    case 'TTS_FAILED':
      return { ...s, assistantSpeaking: false, audioLevel: 0, message: `${e.text}\n\n${TTS_FAILED_NOTE}` };

    case 'STOP':
      return { ...initialVoiceState, message: s.message };
  }
}

/** The big status line under the animation. Also read by TalkBack (Task 10: status as text). */
export function voiceStatusText(s: VoiceState): string {
  if (s.assistantSpeaking) return 'Main jawab de rahi hoon…';
  switch (s.phase) {
    case 'starting':
      return 'Microphone tayyar ho raha hai…';
    case 'listening':
      return s.userSpeaking ? 'Main sun rahi hoon…' : 'Aapki awaaz ka intezar hai…';
    case 'processing':
      return 'Rozzy samajh rahi hai…';
    case 'asking':
      return 'Jawab dene ke liye mic dabayein';
    case 'customItem':
      return 'Naya item banayein';
    case 'done':
      return 'Items bill mein chale gaye';
    case 'idle':
      return s.transcript ? 'Awaaz samajh aa gayi' : 'Bolne ke liye button dabayein';
  }
}

/** The text in the transcript box: live words while listening, else the last message. */
export function voiceDetailText(s: VoiceState): string {
  const listening = s.phase === 'listening';
  if (listening && s.transcript) return s.transcript;
  if (s.message) return s.message;
  if (s.transcript) return s.transcript;
  return listening ? 'Aap bolna shuru karein. Main sun rahi hoon.' : 'Center button dabayein aur bolna shuru karein.';
}

/** The animation moves while someone talks or Rozzy thinks. */
export function voiceIsActive(s: VoiceState): boolean {
  return (s.phase === 'listening' && s.userSpeaking) || s.assistantSpeaking || s.phase === 'processing';
}

/** Mic button: disabled while busy; while listening a tap means "that is the whole bill". */
export function micButton(s: VoiceState): { disabled: boolean; listening: boolean; label: string } {
  const listening = s.phase === 'listening';
  return {
    listening,
    disabled: !listening && !canStartListening(s),
    label: listening ? 'Sunna band karein, bill poora hai' : s.questionOpen ? 'Jawab bolein' : 'Baat shuru karein',
  };
}
