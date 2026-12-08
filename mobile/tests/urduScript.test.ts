/**
 * Task 4 (B8): the phone's Urdu speech recognition answers in Urdu script, the NLU reads Roman Urdu.
 */
import { CATALOGUE } from '@/domain/catalogue/catalogue.generated';
import {
  COMMON_WORDS,
  PRODUCT_NAMES,
  normalizeTranscript,
} from '@/domain/voice/urduScript';

describe('normalizeTranscript', () => {
  it('turns the Task 4 sentence into Roman Urdu', () => {
    expect(normalizeTranscript('دو کلو آٹا اور ایک کلو چینی')).toBe('do kilo ata aur aik kilo cheeni');
  });

  it('leaves Roman Urdu alone', () => {
    expect(normalizeTranscript('do kilo ata aur ek kilo cheeni')).toBe('do kilo ata aur ek kilo cheeni');
    expect(normalizeTranscript('  2.5 kilo   lal mirch 300 rupay ')).toBe('2.5 kilo lal mirch 300 rupay');
  });

  it('reads digits in any script and digits next to Urdu words', () => {
    expect(normalizeTranscript('۲ کلو آٹا')).toBe('2 kilo ata');
    expect(normalizeTranscript('٣ کلو چینی')).toBe('3 kilo cheeni');
    expect(normalizeTranscript('2کلو آٹا')).toBe('2 kilo ata');
    expect(normalizeTranscript('ڈھائی کلو آٹا')).toBe('dhai kilo ata');
    expect(normalizeTranscript('2٫5 کلو آٹا')).toBe('2.5 kilo ata');
  });

  it('keeps one number word as a word and joins a run of number words into digits', () => {
    expect(normalizeTranscript('تین کلو آٹا')).toBe('teen kilo ata');
    expect(normalizeTranscript('آدھا کلو چینی')).toBe('aadha kilo cheeni');
    expect(normalizeTranscript('ڈیڑھ کلو آٹا')).toBe('dedh kilo ata');
    expect(normalizeTranscript('دو سو پچاس روپے')).toBe('250 rupay');
    expect(normalizeTranscript('ایک سو روپے')).toBe('100 rupay');
    expect(normalizeTranscript('سو روپے')).toBe('sau rupay');
    expect(normalizeTranscript('دو ہزار پانچ سو')).toBe('2500');
    expect(normalizeTranscript('ڈیڑھ سو روپے')).toBe('150 rupay');
  });

  it('writes numbers the NLU has no word for as digits', () => {
    expect(normalizeTranscript('پندرہ روپے')).toBe('15 rupay');
    expect(normalizeTranscript('پچیس کلو آٹا')).toBe('25 kilo ata');
    expect(normalizeTranscript('ننانوے روپے')).toBe('99 rupay');
  });

  it('keeps "do" (give) in "likh do" - the NLU tells it from the number by position', () => {
    expect(normalizeTranscript('ایک کلو آٹا لکھ دو')).toBe('aik kilo ata likh do');
  });

  it('reads price words', () => {
    expect(normalizeTranscript('دو کلو آٹا چالیس روپے کلو کے حساب سے')).toBe('do kilo ata chalees rupay kilo ke hisab se');
    expect(normalizeTranscript('پچاس روپے کی الائچی')).toBe('pachas rupay ki ilachi');
  });

  it('reads multi-word product names', () => {
    expect(normalizeTranscript('ایک پیکٹ ٹوتھ پیسٹ')).toBe('aik packet toothpaste');
    expect(normalizeTranscript('دو لال مرچ اور تین ہری مرچ')).toBe('do lal mirch aur teen hari mirch');
    expect(normalizeTranscript('ایک کلو مکئی کا آٹا')).toBe('aik kilo makki ka ata');
    expect(normalizeTranscript('دو ڈبل روٹی')).toBe('do double roti');
  });

  it('accepts the other ways the same Urdu letters are typed', () => {
    // Arabic yeh/kaf/heh instead of the Urdu letters; with and without zabar/zer
    expect(normalizeTranscript('دو كيلو آٹا')).toBe('do kilo ata');
    expect(normalizeTranscript('دو کِلو آٹَا')).toBe('do kilo ata');
    expect(normalizeTranscript('ایک پاؤ چینی')).toBe('aik pao cheeni');
    expect(normalizeTranscript('ایک پاو چینی')).toBe('aik pao cheeni');
  });

  it('reads yes, no and the end words', () => {
    expect(normalizeTranscript('ہاں')).toBe('haan');
    expect(normalizeTranscript('ہاں جی')).toBe('haan ji');
    expect(normalizeTranscript('نہیں')).toBe('nahi');
    expect(normalizeTranscript('بس')).toBe('bas');
    expect(normalizeTranscript('ختم')).toBe('khatam');
    expect(normalizeTranscript('ہو گیا')).toBe('ho gaya');
    expect(normalizeTranscript('ہوگیا')).toBe('ho gaya');
  });

  it('keeps a word it does not know in Urdu script instead of guessing', () => {
    expect(normalizeTranscript('دو چپاتی')).toBe('do چپاتی');
  });

  it('removes Urdu full stops and question marks', () => {
    expect(normalizeTranscript('دو کلو آٹا۔')).toBe('do kilo ata');
  });

  it('returns an empty string for empty text', () => {
    expect(normalizeTranscript('')).toBe('');
    expect(normalizeTranscript('   ')).toBe('');
  });
});

describe('Urdu product names match the catalogue', () => {
  const spellingsOf = (id: string) => {
    const entry = CATALOGUE.find((candidate) => candidate.id === id);
    return entry ? [...entry.spellings, ...(entry.paSpellings ?? [])] : [];
  };

  it('has Urdu names for every catalogue product (add them in urduScript.ts when you add a product)', () => {
    const missing = CATALOGUE.filter((entry) => !PRODUCT_NAMES[entry.id]?.length).map((entry) => entry.id);
    expect(missing).toEqual([]);
  });

  it('has no Urdu names for a product that is not in the catalogue', () => {
    const ids = new Set(CATALOGUE.map((entry) => entry.id));
    expect(Object.keys(PRODUCT_NAMES).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('turns every Urdu spelling into one of the product\'s catalogue spellings', () => {
    const wrong: string[] = [];

    for (const [id, names] of Object.entries(PRODUCT_NAMES)) {
      for (const [urdu, roman] of names) {
        if (!spellingsOf(id).includes(roman)) wrong.push(`${id}: "${roman}" is not a catalogue spelling`);

        for (const variant of urdu.split('|')) {
          const got = normalizeTranscript(variant);
          if (got !== roman) wrong.push(`${id}: "${variant}" -> "${got}", expected "${roman}"`);
        }
      }
    }

    expect(wrong).toEqual([]);
  });

  it('uses only words the NLU knows for units, money and fillers', () => {
    const nluWords = new Set(
      CATALOGUE.flatMap((entry) => [...entry.spellings, ...(entry.paSpellings ?? [])]).flatMap((spelling) =>
        spelling.split(' '),
      ),
    );
    // units, money, joiners and fillers the NLU was trained on (nlu/src/rozzy_nlu/data_gen.py, vocab.py)
    const trained = new Set([
      'kilo', 'gram', 'litre', 'dozen', 'pao', 'seer', 'mann', 'chhatank', 'ton', 'packet', 'piece', 'adad',
      'rupay', 'aur', 'te', 'ate', 'ka', 'ki', 'ke', 'se', 'hisab', 'rate', 'da', 'di', 'naal',
      'bhai', 'bhaiya', 'yaar', 'veere', 'paaji', 'suno', 'likh', 'de', 'dedo', 'chahiye', 'acha', 'hai',
      'haan', 'ji', 'nahi', 'na', 'theek', 'sahi', 'bilkul', 'galat', 'bas', 'khatam', 'ho', 'gaya', 'karo', 'ho gaya',
    ]);

    const unknown = Object.keys(COMMON_WORDS).filter(
      (roman) => !trained.has(roman) && !roman.split(' ').every((word) => nluWords.has(word)),
    );
    expect(unknown).toEqual([]);
  });
});
