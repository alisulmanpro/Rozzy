/**
 * Task 4: one bill said in pieces (B9), the recognition language from Settings (B12),
 * the voice chosen by language (B12) and clear error messages.
 */
import {
  SILENCE_TIMEOUT_MS,
  addFinalPart,
  joinUtterances,
  pickRecognitionLanguage,
  splitEndWord,
} from '@/features/voice/voiceSession';
import { describeRecognitionError } from '@/features/voice/voiceErrors';
import { pickVoice, type VoiceChoice } from '@/features/voice/voiceTts';

describe('splitEndWord', () => {
  it('cuts "bas", "khatam" and "ho gaya" off the end', () => {
    expect(splitEndWord('ek kilo cheeni bas')).toEqual({ text: 'ek kilo cheeni', ended: true });
    expect(splitEndWord('do kilo ata khatam')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata ho gaya')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata hogaya')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata bas karo')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata bas ho gaya')).toEqual({ text: 'do kilo ata', ended: true });
  });

  it('accepts a polite word after the end word and "aur" before it', () => {
    expect(splitEndWord('do kilo ata bas ji')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata bas bhai')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata aur bas')).toEqual({ text: 'do kilo ata', ended: true });
    expect(splitEndWord('do kilo ata, bas')).toEqual({ text: 'do kilo ata', ended: true });
  });

  it('says only the end word -> nothing left, but ended', () => {
    expect(splitEndWord('bas')).toEqual({ text: '', ended: true });
    expect(splitEndWord('Khatam!')).toEqual({ text: '', ended: true });
  });

  it('does not end on "bas" in the middle of a sentence', () => {
    expect(splitEndWord('bas ek kilo cheeni')).toEqual({ text: 'bas ek kilo cheeni', ended: false });
    expect(splitEndWord('do kilo ata')).toEqual({ text: 'do kilo ata', ended: false });
    expect(splitEndWord('')).toEqual({ text: '', ended: false });
  });
});

describe('joinUtterances', () => {
  it('joins the pieces of one bill with "aur" so the NLU splits the items', () => {
    expect(joinUtterances(['do kilo ata', 'ek kilo cheeni'])).toBe('do kilo ata aur ek kilo cheeni');
  });

  it('does not say "aur" twice', () => {
    expect(joinUtterances(['do kilo ata aur', 'ek kilo cheeni'])).toBe('do kilo ata aur ek kilo cheeni');
    expect(joinUtterances(['do kilo ata', 'aur ek kilo cheeni'])).toBe('do kilo ata aur ek kilo cheeni');
    expect(joinUtterances(['do kilo ata,', ', ek kilo cheeni'])).toBe('do kilo ata aur ek kilo cheeni');
  });

  it('skips empty pieces', () => {
    expect(joinUtterances(['', '  ', 'do kilo ata'])).toBe('do kilo ata');
    expect(joinUtterances([])).toBe('');
  });
});

describe('addFinalPart', () => {
  it('adds each finished piece', () => {
    expect(addFinalPart(['do kilo ata'], 'ek kilo cheeni')).toEqual(['do kilo ata', 'ek kilo cheeni']);
    expect(addFinalPart([], 'do kilo ata')).toEqual(['do kilo ata']);
  });

  it('ignores an empty piece', () => {
    expect(addFinalPart(['do kilo ata'], '  ')).toEqual(['do kilo ata']);
  });

  it('does not count the same words twice when the engine sends the whole sentence again', () => {
    expect(addFinalPart(['do kilo ata'], 'do kilo ata ek kilo cheeni')).toEqual(['do kilo ata ek kilo cheeni']);
    expect(addFinalPart(['do kilo ata', 'ek kilo cheeni'], 'do kilo ata ek kilo cheeni ek litre doodh')).toEqual([
      'do kilo ata ek kilo cheeni ek litre doodh',
    ]);
  });

  it('keeps a real repeat: the shopkeeper says the same thing twice', () => {
    expect(addFinalPart(['ek kilo cheeni'], 'ek kilo cheeni')).toEqual(['ek kilo cheeni', 'ek kilo cheeni']);
  });
});

describe('silence timeout', () => {
  it('is 3 seconds (the rule agreed with Ali)', () => {
    expect(SILENCE_TIMEOUT_MS).toBe(3000);
  });
});

describe('pickRecognitionLanguage', () => {
  it('uses ur-PK for Roman Urdu', () => {
    expect(pickRecognitionLanguage('Roman Urdu', [])).toEqual({ lang: 'ur-PK', fellBack: false });
    expect(pickRecognitionLanguage(undefined, ['ur-PK', 'pa-PK'])).toEqual({ lang: 'ur-PK', fellBack: false });
  });

  it('uses pa-PK for Punjabi when the phone supports it', () => {
    expect(pickRecognitionLanguage('Punjabi', ['en-US', 'ur-PK', 'pa-PK'])).toEqual({ lang: 'pa-PK', fellBack: false });
    expect(pickRecognitionLanguage('Punjabi', ['pa_PK'])).toEqual({ lang: 'pa-PK', fellBack: false });
  });

  it('tries pa-PK when the phone cannot list its languages (Android 12 and below)', () => {
    expect(pickRecognitionLanguage('Punjabi', [])).toEqual({ lang: 'pa-PK', fellBack: false });
  });

  it('falls back to Urdu when the phone lists its languages and pa-PK is not one of them', () => {
    // pa-IN is Gurmukhi script, which nothing in the app can read, so it is not a substitute
    expect(pickRecognitionLanguage('Punjabi', ['en-US', 'ur-PK', 'pa-IN'])).toEqual({ lang: 'ur-PK', fellBack: true });
  });
});

describe('pickVoice', () => {
  const voice = (identifier: string, language: string, quality = 'Default'): VoiceChoice =>
    ({ identifier, name: identifier, language, quality }) as VoiceChoice;

  it('picks by language, not by the word "female" in the name', () => {
    const voices = [voice('en-us-x', 'en-US'), voice('ur-pk-x-cfn-network', 'ur-PK'), voice('hi-in-x', 'hi-IN')];
    expect(pickVoice(voices, null)?.identifier).toBe('ur-pk-x-cfn-network');
  });

  it('prefers Urdu, then Hindi', () => {
    expect(pickVoice([voice('hi-1', 'hi-IN'), voice('ur-1', 'ur-IN')], null)?.identifier).toBe('ur-1');
    expect(pickVoice([voice('en-1', 'en-IN'), voice('hi-1', 'hi-IN')], null)?.identifier).toBe('hi-1');
  });

  it('prefers the better quality inside one language', () => {
    const voices = [voice('ur-low', 'ur-PK', 'Default'), voice('ur-high', 'ur-PK', 'Enhanced')];
    expect(pickVoice(voices, null)?.identifier).toBe('ur-high');
  });

  it('keeps a voice the shopkeeper picked himself', () => {
    const voices = [voice('ur-1', 'ur-PK'), voice('en-1', 'en-US')];
    expect(pickVoice(voices, 'en-1')?.identifier).toBe('en-1');
  });

  it('ignores a saved voice that is no longer installed', () => {
    expect(pickVoice([voice('ur-1', 'ur-PK')], 'gone')?.identifier).toBe('ur-1');
  });

  it('returns null when there is no Urdu or Hindi voice (the app then shows the text)', () => {
    expect(pickVoice([voice('en-1', 'en-US')], null)).toBeNull();
    expect(pickVoice([], null)).toBeNull();
  });
});

describe('describeRecognitionError', () => {
  it('explains each problem and what to do', () => {
    expect(describeRecognitionError('not-allowed', 'ur-PK').message).toMatch(/Microphone.*allow/);
    expect(describeRecognitionError('network', 'ur-PK').message).toMatch(/Internet/);
    expect(describeRecognitionError('audio-capture', 'ur-PK').message).toMatch(/Microphone/);
    expect(describeRecognitionError('service-not-allowed', 'ur-PK').message).toMatch(/service/);
    expect(describeRecognitionError('busy', 'ur-PK').message).toMatch(/masroof/);
  });

  it('treats "no speech" as silence', () => {
    for (const code of ['no-speech', 'speech-timeout']) {
      const info = describeRecognitionError(code, 'ur-PK');
      expect(info.silence).toBe(true);
      expect(info.message).toMatch(/Awaaz sunai nahi di/);
    }
  });

  it('shows nothing when the app stopped the recognition itself', () => {
    expect(describeRecognitionError('aborted', 'ur-PK').message).toBeNull();
  });

  it('asks the screen to fall back to Urdu when Punjabi is not supported, but not for Urdu', () => {
    expect(describeRecognitionError('language-not-supported', 'pa-PK').languageUnsupported).toBe(true);
    const urdu = describeRecognitionError('language-not-supported', 'ur-PK');
    expect(urdu.languageUnsupported).toBe(false);
    expect(urdu.message).toMatch(/Urdu/);
  });

  it('names an unknown code instead of hiding it', () => {
    expect(describeRecognitionError('something-new', 'ur-PK').message).toContain('something-new');
  });
});
