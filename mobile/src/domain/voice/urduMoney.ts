import { NUMBER_ROWS } from './urduWords';

const NUMBER_NAMES = new Map<number, string>([
  [0, 'صفر'],
]);

for (const row of NUMBER_ROWS) {
  if (
    Number.isInteger(row.value) &&
    !NUMBER_NAMES.has(row.value)
  ) {
    NUMBER_NAMES.set(row.value, row.urdu.split('|')[0]);
  }
}

const SCALES = [
  [1_000_000_000_000, 'کھرب'],
  [10_000_000_000, 'ارب'],
  [10_000_000, 'کروڑ'],
  [100_000, 'لاکھ'],
  [1_000, 'ہزار'],
  [100, 'سو'],
] as const;

export function integerToUrdu(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid Urdu number');
  }

  if (value < 100) {
    const word = NUMBER_NAMES.get(value);

    if (!word) {
      throw new Error('Missing Urdu number');
    }

    return word;
  }

  for (const [scale, name] of SCALES) {
    if (value >= scale) {
      const count = Math.floor(value / scale);
      const remainder = value % scale;

      return [
        integerToUrdu(count),
        name,
        remainder ? integerToUrdu(remainder) : '',
      ].filter(Boolean).join(' ');
    }
  }

  throw new Error('Unsupported Urdu number');
}

export function paisaToUrdu(totalPaisa: number): string {
  if (
    !Number.isSafeInteger(totalPaisa) ||
    totalPaisa < 0
  ) {
    throw new Error('Invalid money amount');
  }

  const rupees = Math.floor(totalPaisa / 100);
  const paisa = totalPaisa % 100;

  const parts: string[] = [];

  if (rupees > 0 || paisa === 0) {
    parts.push(
      `${integerToUrdu(rupees)} ${
        rupees === 1 ? 'روپیہ' : 'روپے'
      }`,
    );
  }

  if (paisa > 0) {
    parts.push(
      `${integerToUrdu(paisa)} ${
        paisa === 1 ? 'پیسہ' : 'پیسے'
      }`,
    );
  }

  return parts.join(' اور ');
}
