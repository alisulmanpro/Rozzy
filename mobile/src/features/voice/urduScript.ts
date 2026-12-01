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

type NumberRow = {
  value: number;
  /** Set when the NLU knows this number as a word (see nlu/src/rozzy_nlu/vocab.py). */
  roman?: string;
  urdu: string;
};

const NUMBER_ROWS: NumberRow[] = [
  { value: 1, roman: 'aik', urdu: 'ایک' },
  { value: 2, roman: 'do', urdu: 'دو' },
  { value: 3, roman: 'teen', urdu: 'تین' },
  { value: 4, roman: 'char', urdu: 'چار' },
  { value: 5, roman: 'panch', urdu: 'پانچ' },
  { value: 5, roman: 'panj', urdu: 'پنج' },
  { value: 6, roman: 'chhe', urdu: 'چھ|چھے' },
  { value: 7, roman: 'saat', urdu: 'سات' },
  { value: 7, roman: 'satt', urdu: 'ست' },
  { value: 8, roman: 'aath', urdu: 'آٹھ' },
  { value: 8, roman: 'atth', urdu: 'اٹھ' },
  { value: 9, roman: 'nau', urdu: 'نو' },
  { value: 10, roman: 'das', urdu: 'دس' },
  { value: 11, urdu: 'گیارہ' },
  { value: 12, urdu: 'بارہ' },
  { value: 13, urdu: 'تیرہ' },
  { value: 14, urdu: 'چودہ' },
  { value: 15, urdu: 'پندرہ' },
  { value: 16, urdu: 'سولہ' },
  { value: 17, urdu: 'سترہ' },
  { value: 18, urdu: 'اٹھارہ' },
  { value: 19, urdu: 'انیس' },
  { value: 20, roman: 'bees', urdu: 'بیس' },
  { value: 20, roman: 'veeh', urdu: 'ویہہ|ویہ' },
  { value: 21, urdu: 'اکیس' },
  { value: 22, urdu: 'بائیس' },
  { value: 23, urdu: 'تئیس' },
  { value: 24, urdu: 'چوبیس' },
  { value: 25, urdu: 'پچیس' },
  { value: 26, urdu: 'چھبیس' },
  { value: 27, urdu: 'ستائیس' },
  { value: 28, urdu: 'اٹھائیس' },
  { value: 29, urdu: 'انتیس' },
  { value: 30, roman: 'tees', urdu: 'تیس' },
  { value: 30, roman: 'tih', urdu: 'تیہہ|تریہہ' },
  { value: 31, urdu: 'اکتیس' },
  { value: 32, urdu: 'بتیس' },
  { value: 33, urdu: 'تینتیس' },
  { value: 34, urdu: 'چونتیس' },
  { value: 35, urdu: 'پینتیس' },
  { value: 36, urdu: 'چھتیس' },
  { value: 37, urdu: 'سینتیس' },
  { value: 38, urdu: 'اڑتیس' },
  { value: 39, urdu: 'انتالیس' },
  { value: 40, roman: 'chalees', urdu: 'چالیس' },
  { value: 40, roman: 'chaali', urdu: 'چالی' },
  { value: 41, urdu: 'اکتالیس' },
  { value: 42, urdu: 'بیالیس' },
  { value: 43, urdu: 'تینتالیس' },
  { value: 44, urdu: 'چوالیس' },
  { value: 45, urdu: 'پینتالیس' },
  { value: 46, urdu: 'چھیالیس' },
  { value: 47, urdu: 'سینتالیس' },
  { value: 48, urdu: 'اڑتالیس' },
  { value: 49, urdu: 'انچاس' },
  { value: 50, roman: 'pachas', urdu: 'پچاس' },
  { value: 50, roman: 'panjah', urdu: 'پنجاہ' },
  { value: 51, urdu: 'اکیاون|اکاون' },
  { value: 52, urdu: 'باون' },
  { value: 53, urdu: 'ترپن' },
  { value: 54, urdu: 'چون' },
  { value: 55, urdu: 'پچپن' },
  { value: 56, urdu: 'چھپن' },
  { value: 57, urdu: 'ستاون' },
  { value: 58, urdu: 'اٹھاون' },
  { value: 59, urdu: 'انسٹھ' },
  { value: 60, roman: 'saath', urdu: 'ساٹھ' },
  { value: 61, urdu: 'اکسٹھ' },
  { value: 62, urdu: 'باسٹھ' },
  { value: 63, urdu: 'تریسٹھ' },
  { value: 64, urdu: 'چونسٹھ' },
  { value: 65, urdu: 'پینسٹھ' },
  { value: 66, urdu: 'چھیاسٹھ' },
  { value: 67, urdu: 'سڑسٹھ' },
  { value: 68, urdu: 'اڑسٹھ' },
  { value: 69, urdu: 'انہتر' },
  { value: 70, roman: 'sattar', urdu: 'ستر' },
  { value: 71, urdu: 'اکہتر' },
  { value: 72, urdu: 'بہتر' },
  { value: 73, urdu: 'تہتر' },
  { value: 74, urdu: 'چوہتر' },
  { value: 75, urdu: 'پچھتر' },
  { value: 76, urdu: 'چھہتر' },
  { value: 77, urdu: 'ستتر' },
  { value: 78, urdu: 'اٹھہتر' },
  { value: 79, urdu: 'اناسی' },
  { value: 80, roman: 'assi', urdu: 'اسی' },
  { value: 81, urdu: 'اکیاسی' },
  { value: 82, urdu: 'بیاسی' },
  { value: 83, urdu: 'تراسی' },
  { value: 84, urdu: 'چوراسی' },
  { value: 85, urdu: 'پچاسی' },
  { value: 86, urdu: 'چھیاسی' },
  { value: 87, urdu: 'ستاسی' },
  { value: 88, urdu: 'اٹھاسی' },
  { value: 89, urdu: 'نواسی' },
  { value: 90, roman: 'nabbay', urdu: 'نوے' },
  { value: 90, roman: 'navve', urdu: 'نوے' },
  { value: 91, urdu: 'اکانوے' },
  { value: 92, urdu: 'بانوے' },
  { value: 93, urdu: 'ترانوے' },
  { value: 94, urdu: 'چورانوے' },
  { value: 95, urdu: 'پچانوے' },
  { value: 96, urdu: 'چھیانوے' },
  { value: 97, urdu: 'ستانوے' },
  { value: 98, urdu: 'اٹھانوے' },
  { value: 99, urdu: 'ننانوے' },
  // fractions: the NLU has one Roman word for each
  { value: 0.5, roman: 'aadha', urdu: 'آدھا|آدھے|آدھی|آدھ' },
  { value: 1.5, roman: 'dedh', urdu: 'ڈیڑھ' },
  { value: 2.5, roman: 'dhai', urdu: 'ڈھائی' },
  { value: 1.25, roman: 'sawa', urdu: 'سوا' },
  { value: 0.75, roman: 'paune', urdu: 'پونے' },
  { value: 0.75, roman: 'paun', urdu: 'پون' },
];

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

// ───────────────────────── product names ─────────────────────────

/**
 * Every catalogue product, with the Urdu spellings people say or STT writes, and the Roman spelling
 * from catalogue/products.json that each one becomes. "a|b" = several spellings of the same name.
 * Order inside one product does not matter: longer phrases are matched first.
 */
export const PRODUCT_NAMES: Record<string, [urdu: string, roman: string][]> = {
  ata: [['آٹا|آٹے|اٹا|اٹے', 'ata']],
  maida: [['میدہ|میدے', 'maida']],
  chawal: [['چاول', 'chawal']],
  cheeni: [['چینی|شکر', 'cheeni']],
  namak: [['نمک', 'namak'], ['سیندھا نمک', 'sendha namak']],
  lal_mirch: [['لال مرچ|لال مرچیں|لال مرچی', 'lal mirch']],
  haldi: [['ہلدی', 'haldi']],
  dhania: [['دھنیا|دھنیہ', 'dhania']],
  zeera: [['زیرہ|زیرے|جیرہ', 'zeera']],
  daal_chana: [['دال چنا|چنا دال|دال چنے', 'daal chana']],
  daal_masoor: [['دال مسور|مسور دال', 'daal masoor'], ['مسور', 'masoor']],
  daal_mash: [['دال ماش|ماش دال', 'daal mash']],
  chanay: [['چنے', 'chanay']],
  lobia: [['لوبیا', 'lobia']],
  doodh: [['دودھ', 'doodh']],
  dahi: [['دہی', 'dahi']],
  makhan: [['مکھن', 'makhan']],
  ghee: [['گھی', 'ghee'], ['دیسی گھی', 'desi ghee']],
  tel: [['تیل', 'tel'], ['آئل', 'oil'], ['کوکنگ آئل', 'cooking oil']],
  anday: [['انڈے|انڈا|انڈہ|انڈوں', 'anday']],
  chai_patti: [['چائے پتی|چاے پتی|چائے کی پتی', 'chai patti'], ['چائے|چاے|چائ', 'chai']],
  sabun: [['صابن', 'sabun']],
  surf: [['سرف', 'surf'], ['واشنگ پاؤڈر', 'washing powder']],
  biscuit: [['بسکٹ|بسکٹس', 'biscuit']],
  noodles: [['نوڈلز|نوڈلس|نوڈل', 'noodles']],
  aloo: [['آلو|الو|آلوں', 'aloo']],
  pyaz: [['پیاز', 'pyaz']],
  tamatar: [['ٹماٹر', 'tamatar']],
  lehsan: [['لہسن', 'lehsan']],
  adrak: [['ادرک', 'adrak']],
  kela: [['کیلا|کیلے', 'kela']],
  seb: [['سیب', 'seb']],
  gur: [['گڑ', 'gur']],
  khajoor: [['کھجور|کھجوریں', 'khajoor']],
  badam: [['بادام', 'badam']],
  bread: [['بریڈ', 'bread'], ['ڈبل روٹی', 'double roti']],
  cold_drink: [['کولڈ ڈرنک|کولڈ ڈرنکس', 'cold drink'], ['کوک', 'coke']],
  machis: [['ماچس', 'machis']],
  mombatti: [['موم بتی|موم بتیاں|مومبتی', 'mombatti']],
  ilachi: [['الائچی|الایچی|الائچیاں', 'ilachi']],
  laung: [['لونگ', 'laung']],
  suji: [['سوجی', 'suji']],
  besan: [['بیسن', 'besan']],
  daal_moong: [['دال مونگ|مونگ دال', 'daal moong'], ['مونگ', 'moong']],
  makki_ka_ata: [['مکئی کا آٹا|مکئی کا آٹے|مکی کا آٹا', 'makki ka ata'], ['مکئی|مکی', 'makki']],
  basmati_chawal: [['باسمتی چاول', 'basmati chawal'], ['باسمتی', 'basmati']],
  shimla_mirch: [['شملہ مرچ|شملہ مرچیں', 'shimla mirch'], ['شملہ', 'shimla']],
  hari_mirch: [['ہری مرچ|ہری مرچیں|ہری مرچی', 'hari mirch']],
  bhindi: [['بھنڈی', 'bhindi']],
  baingan: [['بینگن', 'baingan']],
  kheera: [['کھیرا|کھیرے', 'kheera']],
  shampoo: [['شیمپو', 'shampoo']],
  toothpaste: [['ٹوتھ پیسٹ', 'toothpaste'], ['کولگیٹ', 'colgate']],
  toothbrush: [['ٹوتھ برش', 'toothbrush'], ['برش', 'brush']],
  rusk: [['رس', 'rusk'], ['ٹوسٹ', 'toast']],
};

// ───────────────────────── other words ─────────────────────────

/** Units, money, "and", the words around a bill, yes/no and the "that is all" words. roman -> Urdu spellings. */
export const COMMON_WORDS: Record<string, string> = {
  // units
  kilo: 'کلو|کیلو|کلوگرام|کلوگرامز|کلوز',
  gram: 'گرام|گرامز',
  litre: 'لیٹر|لٹر|لیٹرز',
  dozen: 'درجن',
  pao: 'پاؤ|پاو',
  seer: 'سیر',
  mann: 'من',
  chhatank: 'چھٹانک',
  ton: 'ٹن',
  packet: 'پیکٹ|پیکیٹ|پیکٹس',
  piece: 'پیس',
  adad: 'عدد',
  // money and "and"
  rupay: 'روپے|روپیہ|روپیے|روپئے',
  aur: 'اور',
  te: 'تے',
  ate: 'اتے',
  // words that join the price to the product
  ka: 'کا',
  ki: 'کی',
  ke: 'کے',
  se: 'سے',
  hisab: 'حساب',
  rate: 'ریٹ',
  da: 'دا',
  di: 'دی',
  naal: 'نال',
  // parts of product names that are also said alone ("mirch")
  mirch: 'مرچ|مرچیں|مرچی',
  daal: 'دال',
  patti: 'پتی',
  // filler and politeness
  bhai: 'بھائی',
  bhaiya: 'بھیا',
  yaar: 'یار',
  veere: 'ویرے',
  paaji: 'پاجی',
  suno: 'سنو',
  likh: 'لکھ',
  de: 'دے',
  dedo: 'دیدو',
  chahiye: 'چاہیے|چاہئے',
  acha: 'اچھا',
  hai: 'ہے',
  // yes / no
  haan: 'ہاں',
  ji: 'جی',
  nahi: 'نہیں|نہی',
  na: 'نہ',
  theek: 'ٹھیک',
  sahi: 'صحیح|سہی',
  bilkul: 'بالکل',
  galat: 'غلط',
  // "that is all"
  bas: 'بس',
  khatam: 'ختم',
  ho: 'ہو',
  gaya: 'گیا',
  karo: 'کرو',
  'ho gaya': 'ہوگیا',
};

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
