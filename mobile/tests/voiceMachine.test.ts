import {
  canStartListening,
  initialVoiceState,
  micButton,
  TTS_FAILED_NOTE,
  voiceDetailText,
  voiceReducer,
  voiceStatusText,
  type VoiceEvent,
  type VoiceState,
} from '@/domain/voice/voiceMachine';

const run = (events: VoiceEvent[], from: VoiceState = initialVoiceState) => events.reduce(voiceReducer, from);

describe('voice state machine (Task 8)', () => {
  it('goes idle -> starting -> listening -> processing -> done for a normal bill', () => {
    const states = [initialVoiceState];
    for (const e of [
      { type: 'PRESS_START' },
      { type: 'MIC_OPENED' },
      { type: 'SPEECH_START' },
      { type: 'TRANSCRIPT', text: 'do kilo cheeni', raw: '' },
      { type: 'SENTENCE' },
      { type: 'MIC_CLOSED' },
      { type: 'DONE', addedItems: true },
    ] as VoiceEvent[]) {
      states.push(voiceReducer(states[states.length - 1], e));
    }
    expect(states.map((s) => s.phase)).toEqual([
      'idle', 'starting', 'listening', 'listening', 'listening', 'processing', 'processing', 'done',
    ]);
  });

  it('ignores a mic press while starting, processing or while Rozzy talks', () => {
    const starting = run([{ type: 'PRESS_START' }]);
    expect(voiceReducer(starting, { type: 'PRESS_START' })).toBe(starting);

    const processing = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }, { type: 'SENTENCE' }]);
    expect(voiceReducer(processing, { type: 'PRESS_START' })).toBe(processing);

    const talking = run([{ type: 'TTS_START' }]);
    expect(canStartListening(talking)).toBe(false);
    expect(voiceReducer(talking, { type: 'PRESS_START' })).toBe(talking);
  });

  it('a late "mic opened" during processing does not go back to listening', () => {
    const processing = run([{ type: 'PRESS_START' }, { type: 'SENTENCE' }]);
    expect(voiceReducer(processing, { type: 'MIC_OPENED' }).phase).toBe('processing');
  });

  it('a second sentence while one is processing is ignored', () => {
    const processing = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }, { type: 'SENTENCE' }]);
    expect(voiceReducer(processing, { type: 'SENTENCE' })).toBe(processing);
  });

  it('asks a question, then the answer starts a new listen and keeps the question open', () => {
    const asking = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }, { type: 'SENTENCE' }, { type: 'ASK' }]);
    expect(asking.phase).toBe('asking');
    expect(asking.questionOpen).toBe(true);
    expect(micButton(asking).label).toBe('Jawab bolein');

    // the mic closes with nothing said: back to the open question, not to idle
    const silent = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }, { type: 'MIC_CLOSED' }], asking);
    expect(silent.phase).toBe('asking');

    const answered = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }, { type: 'SENTENCE' }, { type: 'NOT_UNDERSTOOD' }], asking);
    expect(answered.phase).toBe('asking');
  });

  it('opens the new-item form and returns to processing when it closes', () => {
    const custom = run([{ type: 'PRESS_START' }, { type: 'SENTENCE' }, { type: 'CUSTOM_ITEM' }]);
    expect(custom.phase).toBe('customItem');
    expect(voiceReducer(custom, { type: 'PRESS_START' })).toBe(custom);
    expect(run([{ type: 'CUSTOM_DONE' }, { type: 'DONE', addedItems: false }], custom).phase).toBe('idle');
  });

  it('a failed start or a failed run shows the message and goes back to rest', () => {
    const failedStart = run([{ type: 'PRESS_START' }, { type: 'START_FAILED', message: 'Mic ki ijazat nahi' }]);
    expect(failedStart.phase).toBe('idle');
    expect(voiceDetailText(failedStart)).toBe('Mic ki ijazat nahi');

    const failedRun = run([{ type: 'PRESS_START' }, { type: 'SENTENCE' }, { type: 'FAILED', message: 'Server nahi mila' }]);
    expect(failedRun.phase).toBe('idle');
    expect(failedRun.message).toBe('Server nahi mila');
  });

  it('shows the text when text-to-speech fails (B12)', () => {
    const s = run([{ type: 'TTS_START' }, { type: 'TTS_FAILED', text: 'Kitni cheeni?' }]);
    expect(s.assistantSpeaking).toBe(false);
    expect(s.message).toBe(`Kitni cheeni?\n\n${TTS_FAILED_NOTE}`);
  });

  it('STOP resets everything but keeps the last message', () => {
    const busy = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }, { type: 'MESSAGE', text: 'x' }, { type: 'TTS_START' }]);
    const stopped = voiceReducer(busy, { type: 'STOP' });
    expect(stopped).toEqual({ ...initialVoiceState, message: 'x' });
  });

  it('volume only moves the animation while listening', () => {
    expect(voiceReducer(initialVoiceState, { type: 'VOLUME', level: 0.5 })).toBe(initialVoiceState);
    const listening = run([{ type: 'PRESS_START' }, { type: 'MIC_OPENED' }]);
    expect(voiceReducer(listening, { type: 'VOLUME', level: 3 }).audioLevel).toBe(1);
  });

  it('every phase has a status text', () => {
    const phases: VoiceState['phase'][] = ['idle', 'starting', 'listening', 'processing', 'asking', 'customItem', 'done'];
    for (const phase of phases) {
      expect(voiceStatusText({ ...initialVoiceState, phase }).length).toBeGreaterThan(5);
    }
    expect(micButton({ ...initialVoiceState, phase: 'listening' })).toMatchObject({ listening: true, disabled: false });
    expect(micButton({ ...initialVoiceState, phase: 'processing' }).disabled).toBe(true);
  });
});
