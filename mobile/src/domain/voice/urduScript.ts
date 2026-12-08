/**
 * Task 4 (B8): on many phones the `ur-PK` speech recognition answers in Urdu script
 * ("دو کلو آٹا اور ایک کلو چینی"), but the NLU only reads Roman Urdu ("do kilo ata aur aik kilo cheeni").
 * `normalizeTranscript` turns the first into the second before the text goes to the NLU.
 *
 * Rules:
 *  - Text without Urdu letters is left alone (only digits like ۲ are turned into 2).
 *  - Known words are written the way the NLU was trained (units, numbers, "aur", "rupay", product names).
 *  - A run of number words ("دو سو پچاس") becomes one number (250); a single word stays a word ("do"),
 *    because "do" also means "give" ("likh do") and the NLU tells those apart by position.
 *  - A word that is not known stays in Urdu script. The matcher then says "not in your shop" and the
 *    shopkeeper can make a custom item with the name he said, instead of getting a wrong guess.
 *
 * The product names are checked against catalogue/products.json by tests/urduScript.test.ts,
 * so a product cannot be added without its Urdu name.
 */

import { COMMON_WORDS, NUMBER_ROWS, PRODUCT_NAMES } from './urduWords';

export { COMMON_WORDS, PRODUCT_NAMES };

const URDU_LETTER = /[؀-ۿݐ-ݿ]/;

/** Same letter, many ways to type it. Used for the text AND for the word lists below. */
function canon(text: string): string {
  return text
    .replace(/[ً-ٰٟـ​-‏⁠﻿]/g, '') // zabar/zer/pesh, tatweel, invisible marks
    .replace(/[يى]/g, 'ی') // ي ى -> ی
    .replace(/ك/g, 'ک') // ك -> ک
    .replace(/[هھۀۂۃة]/g, 'ہ') // ه ھ ۀ ۂ ۃ ة -> ہ
    .replace(/ۓ/g, 'ے') // ۓ -> ے
    .replace(/[أإٱ]/g, 'ا') // أ إ ٱ -> ا
    .replace(/ؤ/g, 'و') // ؤ -> و  (پاؤ = پاو)
    .replace(/ں/g, 'ن') // ں -> ن  (ہاں = ہان)
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)) // ٠-٩
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0)) // ۰-۹
    .replace(/٫/g, '.');
}

/** "a|b|c" -> canonical variants */
function variants(list: string): string[] {
  return list.split('|').map((variant) => canon(variant.trim())).filter(Boolean);
}

// ───────────────────────── numbers ─────────────────────────

type NumberWord =
  | { kind: 'num'; value: number; roman?: string }
  | { kind: 'sau' }
  | { kind: 'hazaar' };

const NUMBER_WORDS = new Map<string, NumberWord>();
for (const row of NUMBER_ROWS) {
  for (const word of variants(row.urdu)) {
    // the first row for a spelling wins ("نوے" is 90 whichever Roman spelling comes second)
    if (!NUMBER_WORDS.has(word)) NUMBER_WORDS.set(word, { kind: 'num', value: row.value, roman: row.roman });
  }
}
NUMBER_WORDS.set(canon('سو'), { kind: 'sau' });
NUMBER_WORDS.set(canon('ہزار'), { kind: 'hazaar' });

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

/** Same arithmetic as parse_number() in the NLU: "do hazaar paanch sau" = 2500, "dedh sau" = 150. */
function composeNumber(words: NumberWord[]): number {
  let total = 0;
  let current = 0;

  for (const word of words) {
    if (word.kind === 'num') {
      current += word.value;
    } else if (word.kind === 'sau') {
      current = (current || 1) * 100;
    } else {
      total += (current || 1) * 1000;
      current = 0;
    }
  }

  return total + current;
}

function numberRunToText(words: NumberWord[]): string {
  if (words.length === 1) {
    const only = words[0];
    if (only.kind === 'sau') return 'sau';
    if (only.kind === 'hazaar') return 'hazaar';
    // one word the NLU knows stays a word ("do", "dhai"); the others become digits ("پندرہ" -> 15)
    return only.roman ?? formatNumber(only.value);
  }

  return formatNumber(composeNumber(words));
}

const WORDS = new Map<string, string>();
const PHRASES = new Map<string, string>(); // multi-word, keyed by the words joined with a space
let longestPhrase = 1;

function addWord(urduVariants: string, roman: string) {
  for (const variant of variants(urduVariants)) {
    const wordCount = variant.split(' ').length;
    if (wordCount === 1) {
      WORDS.set(variant, roman);
    } else {
      PHRASES.set(variant, roman);
      longestPhrase = Math.max(longestPhrase, wordCount);
    }
  }
}

for (const entries of Object.values(PRODUCT_NAMES)) {
  for (const [urdu, roman] of entries) addWord(urdu, roman);
}
for (const [roman, urdu] of Object.entries(COMMON_WORDS)) addWord(urdu, roman);

// ───────────────────────── the function ─────────────────────────

/**
 * Urdu-script speech text -> Roman Urdu for the NLU. Safe to call on any text, including Roman text.
 * "دو کلو آٹا اور ایک کلو چینی" -> "do kilo ata aur aik kilo cheeni"
 */
export function normalizeTranscript(text: string): string {
  const cleaned = canon(text)
    .replace(/[۔؟!?؛]/g, ' ')
    .replace(/(\d)([؀-ۿ])/g, '$1 $2')
    .replace(/([؀-ۿ])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || !URDU_LETTER.test(cleaned)) return cleaned;

  const tokens = cleaned.split(' ');
  const out: string[] = [];
  let index = 0;

  while (index < tokens.length) {
    // 1. a known phrase ("ٹوتھ پیسٹ"), longest first
    let phraseLength = 0;
    for (let length = Math.min(longestPhrase, tokens.length - index); length >= 2; length -= 1) {
      const roman = PHRASES.get(tokens.slice(index, index + length).join(' '));
      if (roman !== undefined) {
        out.push(roman);
        phraseLength = length;
        break;
      }
    }
    if (phraseLength > 0) {
      index += phraseLength;
      continue;
    }

    // 2. a run of number words ("دو سو پچاس" -> 250)
    const run: NumberWord[] = [];
    while (index + run.length < tokens.length) {
      const word = NUMBER_WORDS.get(tokens[index + run.length]);
      if (!word) break;
      run.push(word);
    }
    if (run.length > 0) {
      out.push(numberRunToText(run));
      index += run.length;
      continue;
    }

    // 3. one known word, else the word as it is (Roman words, digits, names we do not know)
    out.push(WORDS.get(tokens[index]) ?? tokens[index]);
    index += 1;
  }

  return out.join(' ');
}

/** True when the text still has Urdu letters after normalizing, i.e. words we could not read. */
export function hasUnknownUrduWords(text: string): boolean {
  return URDU_LETTER.test(text);
}
