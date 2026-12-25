import {
  integerToUrdu,
  paisaToUrdu,
} from '../src/domain/voice/urduMoney';

import {
  normalizeUrduSpeech,
} from '../src/features/voice/urduPronunciation';

describe('Urdu money pronunciation', () => {
  test.each([
    [0, 'صفر روپے'],
    [1, 'ایک پیسہ'],
    [75, 'پچھتر پیسے'],
    [100, 'ایک روپیہ'],
    [54000, 'پانچ سو چالیس روپے'],
    [126000, 'ایک ہزار دو سو ساٹھ روپے'],
    [15050, 'ایک سو پچاس روپے اور پچاس پیسے'],
    [101, 'ایک روپیہ اور ایک پیسہ'],
    [10000000, 'ایک لاکھ روپے'],
    [1000000000, 'ایک کروڑ روپے'],
  ])('converts %i paisa correctly', (amount, expected) => {
    expect(paisaToUrdu(amount)).toBe(expected);
  });

  test('supports every integer from zero to 99', () => {
    for (let n = 0; n <= 99; n++) {
      expect(integerToUrdu(n)).not.toMatch(/\d/);
      expect(integerToUrdu(n).length).toBeGreaterThan(0);
    }
  });

  test.each([
    -1,
    1.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ])('rejects invalid amount %s', (amount) => {
    expect(() => paisaToUrdu(amount)).toThrow();
  });
});

describe('Urdu speech corrections', () => {
  test('corrects greeting', () => {
    expect(normalizeUrduSpeech('جی بولیں'))
      .toBe('جی، بولیے');
  });

  test('corrects bill pronunciation', () => {
    expect(normalizeUrduSpeech('بل بنا دوں؟'))
      .toBe('بِل بنا دوں؟');
  });

  test('preserves numeric values', () => {
    expect(normalizeUrduSpeech('1260.50 روپے'))
      .toBe('1260.50 روپے');
  });

  test('does not change unrelated words', () => {
    expect(normalizeUrduSpeech('بالکل ٹھیک'))
      .toBe('بالکل ٹھیک');
  });
});
