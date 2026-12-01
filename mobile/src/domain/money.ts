/**
 * Money rules (Task 2/20)
 *
 * Every amount in the app is an INTEGER number of paisa (1 rupee = 100 paisa).
 * No float multiplication, no float division. The only place where a value is
 * rounded is `mulDivRound`, and it rounds half up, exactly once.
 */

export type Paisa = number;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

const DECIMAL_PATTERN = /^(-?)(\d*)(?:\.(\d*))?$/;

export type DecimalParts = {
  negative: boolean;
  /** All digits without the decimal point, e.g. "12.50" -> 1250n */
  digits: bigint;
  /** Number of digits after the decimal point, e.g. "12.50" -> 2 */
  fractionDigits: number;
};

/**
 * Splits a decimal string (or a plain number) into exact integer parts.
 * Numbers are first written with `toFixed(10)`, which gives the exact decimal
 * expansion of the double (so 33.33 stays 33.33 and 1e-7 never becomes "1e-7").
 */
export function parseDecimal(input: string | number, label = 'amount'): DecimalParts {
  let text: string;

  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new MoneyError(`Enter a valid ${label}.`);
    }
    text = input.toFixed(10);
  } else {
    text = input.trim();
  }

  const match = DECIMAL_PATTERN.exec(text);

  if (!match || (match[2] === '' && (match[3] ?? '') === '')) {
    throw new MoneyError(`Enter a valid ${label}.`);
  }

  const negative = match[1] === '-';
  const whole = match[2] ?? '';
  let fraction = match[3] ?? '';

  // Drop trailing zeros so "2.5000000000" and "2.5" are the same value.
  fraction = fraction.replace(/0+$/, '');

  return {
    negative,
    digits: BigInt(`${whole}${fraction}` || '0'),
    fractionDigits: fraction.length,
  };
}

function toSafeNumber(value: bigint, label: string): number {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(-Number.MAX_SAFE_INTEGER)
  ) {
    throw new MoneyError(`${label} is too large.`);
  }
  return Number(value);
}

/** Integer division of bigint, rounding half away from zero. `den` must be > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  const negative = num < 0n;
  const abs = negative ? -num : num;
  const quotient = (2n * abs + den) / (2n * den);
  return negative ? -quotient : quotient;
}

/**
 * Exact `value * numerator / denominator`, rounded half up ONCE at the end.
 * Works with BigInt in the middle, so large prices x large quantities never lose precision.
 */
export function mulDivRound(
  value: number,
  numerator: number,
  denominator: number,
  label = 'amount',
): number {
  if (!Number.isInteger(value) || !Number.isInteger(numerator) || !Number.isInteger(denominator)) {
    throw new MoneyError(`${label} must be a whole number of units.`);
  }
  if (denominator <= 0) {
    throw new MoneyError('Division by zero in money calculation.');
  }

  const result = divRoundHalfUp(BigInt(value) * BigInt(numerator), BigInt(denominator));
  return toSafeNumber(result, label);
}

/**
 * Converts a decimal text/number like "100", "99.5", 33.33 into paisa.
 * More than 2 decimal places are rounded half up (e.g. "8.335" -> 834 paisa).
 */
export function rupeesToPaisa(input: string | number, label = 'amount'): Paisa {
  const { negative, digits, fractionDigits } = parseDecimal(input, label);

  if (negative && digits !== 0n) {
    throw new MoneyError(`Enter a valid ${label}.`);
  }

  // paisa = digits * 100 / 10^fractionDigits
  const paisa = divRoundHalfUp(digits * 100n, 10n ** BigInt(fractionDigits));
  return toSafeNumber(paisa, label);
}

/** Adds paisa values and refuses to go past the safe integer range. */
export function sumPaisa(values: readonly Paisa[]): Paisa {
  let total = 0n;
  for (const value of values) {
    if (!Number.isInteger(value)) {
      throw new MoneyError('Money amounts must be whole paisa.');
    }
    total += BigInt(value);
  }
  return toSafeNumber(total, 'Total');
}

function groupThousands(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 123456 -> "1,234.56" (no currency symbol). */
export function formatPaisaPlain(paisa: Paisa): string {
  if (!Number.isInteger(paisa)) {
    throw new MoneyError('Money amounts must be whole paisa.');
  }

  const negative = paisa < 0;
  const abs = Math.abs(paisa);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;

  return `${negative ? '-' : ''}${groupThousands(String(rupees))}.${String(rest).padStart(2, '0')}`;
}

/**
 * THE display rule for money. Every screen and the receipt use this:
 * "Rs. 1,234.50" (always 2 decimals, never rounded to whole rupees).
 */
export function formatPaisa(paisa: Paisa): string {
  const plain = formatPaisaPlain(paisa);
  return plain.startsWith('-') ? `-Rs. ${plain.slice(1)}` : `Rs. ${plain}`;
}

/** Paisa -> text for an input box, e.g. 15050 -> "150.5", 15000 -> "150". */
export function paisaToInputText(paisa: Paisa): string {
  return formatPaisaPlain(paisa).replace(/,/g, '').replace(/\.?0+$/, '');
}
