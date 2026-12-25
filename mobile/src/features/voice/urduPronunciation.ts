/**
 * Rozzy Urdu speech normalization.
 * Only modifies spoken output, never billing data.
 */

const WORD_CORRECTIONS: Readonly<Record<string, string>> = {
  'بولیں': 'بولیے',
  'بل': 'بِل',
  'رقم': 'رَقَم',
  'نقد': 'نَقد',
  'وصول': 'وُصول',
  'محفوظ': 'مَحفوظ',
  'کل': 'کُل',
};

export function normalizeUrduSpeech(text: string): string {
  let result = text.normalize('NFC');

  for (const [original, corrected] of Object.entries(
    WORD_CORRECTIONS,
  )) {
    result = result.replace(
      new RegExp(
        `(^|[\\s،۔؟!])${original}(?=$|[\\s،۔؟!])`,
        'gu',
      ),
      (_, prefix: string) => prefix + corrected,
    );
  }

  return result
    .replace(/جی\s*،?\s*بولیے/g, 'جی، بولیے')
    .replace(/\s+/g, ' ')
    .trim();
}
