/**
 * Task 4 (B9): one bill is often said in pieces ("do kilo ata" ... pause ... "ek kilo cheeni, bas").
 * The voice screen keeps every piece of one session and sends them together when
 *   - the shopkeeper says an end word ("bas", "khatam", "ho gaya"), or
 *   - he is silent for SILENCE_TIMEOUT_MS, or
 *   - he taps the mic to stop.
 * The pure parts of that live here so they can be tested without a phone.
 */

/** Silence after the last words that ends the bill session. Decided with Ali (D2 follow-up). */
export const SILENCE_TIMEOUT_MS = 3000;

/** Said at the END of a sentence, these mean "that is all". Longest first. */
const END_PHRASES: readonly (readonly string[])[] = [
  ['bas', 'ho', 'gaya'],
  ['bas', 'karo'],
  ['khatam', 'karo'],
  ['ho', 'gaya'],
  ['hogaya'],
  ['bas'],
  ['khatam'],
  ['khatm'],
];

/** Politeness words that may follow the end word ("bas ji", "khatam bhai"). */
const POLITE_TAIL = new Set(['ji', 'g', 'bhai', 'bhaiya', 'hai']);

const stripPunctuation = (word: string) => word.toLowerCase().replace(/^[.,،!?]+|[.,،!?]+$/g, '');

/**
 * Cuts the end word off the end of a Roman Urdu sentence.
 * "ek kilo cheeni bas" -> { text: "ek kilo cheeni", ended: true }
 * "bas ek kilo cheeni" -> { text: "bas ek kilo cheeni", ended: false }   (not at the end)
 */
export function splitEndWord(text: string): { text: string; ended: boolean } {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const clean = words.map(stripPunctuation);

  let end = clean.length;
  while (end > 0 && POLITE_TAIL.has(clean[end - 1])) end -= 1;

  for (const phrase of END_PHRASES) {
    const start = end - phrase.length;
    if (start < 0) continue;
    if (phrase.every((word, offset) => clean[start + offset] === word)) {
      // also drop "aur" / commas left at the end ("cheeni aur bas")
      let keep = start;
      while (keep > 0 && (clean[keep - 1] === 'aur' || clean[keep - 1] === '')) keep -= 1;
      return { text: words.slice(0, keep).join(' ').replace(/[,،\s]+$/, ''), ended: true };
    }
  }

  return { text: words.join(' '), ended: false };
}

/**
 * Adds a finished piece to the session. Some engines send the WHOLE sentence again with every final result
 * ("do kilo ata", then "do kilo ata ek kilo cheeni"). Adding that as a new piece would count "do kilo ata" twice
 * and double the bill, so a piece that starts with everything said so far replaces it.
 */
export function addFinalPart(parts: readonly string[], text: string): string[] {
  const piece = text.trim();
  if (!piece) return [...parts];

  const before = parts.join(' ').trim();
  if (before && piece.length > before.length && piece.startsWith(`${before} `)) return [piece];

  return [...parts, piece];
}

const isAnd = (word: string) => word === 'aur' || word === ',' || word === '،';

/**
 * Puts the pieces of one session into one sentence for the NLU.
 * The NLU splits items at "aur" or a comma only, so pieces are joined with "aur"
 * (not twice when a piece already ends or starts with it).
 */
export function joinUtterances(parts: readonly string[]): string {
  const words: string[] = [];

  for (const part of parts) {
    const pieceWords = part.replace(/^[\s,،]+|[\s,،]+$/g, '').split(/\s+/).filter(Boolean);
    while (pieceWords.length > 0 && isAnd(stripPunctuation(pieceWords[0]))) pieceWords.shift();
    while (pieceWords.length > 0 && isAnd(stripPunctuation(pieceWords[pieceWords.length - 1]))) pieceWords.pop();
    if (pieceWords.length === 0) continue;

    if (words.length > 0) words.push('aur');
    words.push(...pieceWords);
  }

  return words.join(' ');
}

export type RecognitionLanguageChoice = {
  /** BCP-47 tag for `ExpoSpeechRecognitionModule.start({ lang })`. */
  lang: string;
  /** True when Punjabi was chosen in Settings but this phone cannot recognise it, so Urdu is used. */
  fellBack: boolean;
};

const URDU = 'ur-PK';
const PUNJABI = 'pa-PK';

const sameLocale = (a: string, b: string) => a.replace('_', '-').toLowerCase() === b.toLowerCase();

/**
 * Settings language -> recognition language (B12: Settings had Punjabi but recognition was always ur-PK).
 *  - Roman Urdu -> ur-PK
 *  - Punjabi    -> pa-PK (Pakistan, written like Urdu, so the Urdu script reader works for it too).
 *                 India's pa-IN answers in Gurmukhi, which nothing here can read, so it is never used.
 * `supportedLocales` comes from getSupportedLocales(); on Android 12 and below it is empty, which means
 * "cannot tell": Punjabi is tried and the language-not-supported error falls back to Urdu.
 */
export function pickRecognitionLanguage(
  shopLanguage: string | null | undefined,
  supportedLocales: readonly string[],
): RecognitionLanguageChoice {
  if (!/punjabi|panjabi/i.test(shopLanguage ?? '')) return { lang: URDU, fellBack: false };

  if (supportedLocales.length === 0 || supportedLocales.some((locale) => sameLocale(locale, PUNJABI))) {
    return { lang: PUNJABI, fellBack: false };
  }

  return { lang: URDU, fellBack: true };
}
