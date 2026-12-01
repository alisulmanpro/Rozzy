import type { Voice } from 'expo-speech';

/**
 * Task 4 (B12): the old code looked for the word "female" in the voice name. Phones do not name voices
 * that way (Google voices are called "ur-pk-x-cfn-network"), so it often found nothing and Rozzy stayed silent.
 * The voice is now chosen by LANGUAGE: Urdu first, then Hindi (same spoken language), best quality first.
 * A voice the shopkeeper picked himself in the voice panel always wins.
 */
export type VoiceChoice = Pick<Voice, 'identifier' | 'name' | 'language' | 'quality'>;

const LANGUAGE_RANKS: readonly RegExp[] = [/^ur[-_]pk/i, /^ur/i, /^hi[-_]in/i, /^hi/i];

function languageRank(language: string): number {
  const rank = LANGUAGE_RANKS.findIndex((pattern) => pattern.test(language));
  return rank === -1 ? Number.POSITIVE_INFINITY : rank;
}

export function pickVoice<T extends VoiceChoice>(
  voices: readonly T[],
  savedIdentifier: string | null,
): T | null {
  if (savedIdentifier) {
    const saved = voices.find((voice) => voice.identifier === savedIdentifier);
    if (saved) return saved;
  }

  let best: T | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const voice of voices) {
    const rank = languageRank(voice.language);
    if (!Number.isFinite(rank)) continue;

    // "Enhanced" voices sound better than "Default" ones in the same language
    const score = rank * 2 + (String(voice.quality) === 'Enhanced' ? 0 : 1);
    if (score < bestScore) {
      best = voice;
      bestScore = score;
    }
  }

  return best;
}
