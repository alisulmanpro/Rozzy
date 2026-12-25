/**
 * Phase 1: the short read-back after every bill line ("دو کلو آٹا، اسی روپے") and the "galat" word.
 * Kept short on purpose: in a rush the shopkeeper only needs to hear a mistake, not a speech.
 */
import type { CreateBillItemInput } from '@/domain/records';
import { integerToUrdu, paisaToUrdu } from './urduMoney';
import { PRODUCT_NAMES } from './urduWords';

const URDU_NAME = new Map<string, string>();
for (const entries of Object.values(PRODUCT_NAMES)) {
  for (const [urdu, roman] of entries) {
    const key = roman.toLowerCase();
    if (!URDU_NAME.has(key)) URDU_NAME.set(key, urdu.split('|')[0].trim());
  }
}

const UNIT_URDU: Record<string, string> = {
  kg: 'کلو',
  g: 'گرام',
  L: 'لیٹر',
  dozen: 'درجن',
  piece: 'عدد',
  packet: 'پیکٹ',
  pao: 'پاؤ',
  chhatank: 'چھٹانک',
  seer: 'سیر',
  mann: 'من',
  ton: 'ٹن',
};

const QTY_WORDS: Record<string, string> = { '0.5': 'آدھا', '1.5': 'ڈیڑھ', '2.5': 'ڈھائی' };

export function qtyToUrdu(qty: number): string {
  const fixed = QTY_WORDS[String(qty)];
  if (fixed) return fixed;
  return Number.isInteger(qty) && qty >= 0 && qty < 100000 ? integerToUrdu(qty) : String(qty);
}

export function itemToUrdu(item: CreateBillItemInput): string {
  const given = item.productName ?? '';
  const name = URDU_NAME.get(given.toLowerCase()) ?? given;
  const unit = item.unit ? (UNIT_URDU[item.unit] ?? item.unit) : '';
  return [qtyToUrdu(Number(item.quantity)), unit, name].filter(Boolean).join(' ');
}

/** "دو کلو آٹا، ایک کلو چینی، کل ایک سو بیس روپے" */
export function readBackLine(items: readonly CreateBillItemInput[], totalPaisa: number): string {
  const money = paisaToUrdu(totalPaisa);
  if (items.length === 1) return `${itemToUrdu(items[0])}، ${money}`;
  return `${items.map(itemToUrdu).join('، ')}، کل ${money}`;
}

const REMOVE_WORDS = new Set([
  'galat',
  'ghalat',
  'galat hai',
  'ghalat hai',
  'hata do',
  'hata dein',
  'hata den',
  'hata dijiye',
  'nikal do',
  'nikaal do',
  'غلط',
  'غلط ہے',
  'ہٹا دو',
  'ہٹا دیں',
  'ہٹا دیجئے',
  'نکال دو',
  'نکال دیں',
]);

/** "galat" / "hata do": remove the last line that was read back. */
export function isRemoveLast(text: string): boolean {
  const cleaned = text
    .toLowerCase()
    .replace(/[.,!?،۔؟]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return REMOVE_WORDS.has(cleaned);
}
