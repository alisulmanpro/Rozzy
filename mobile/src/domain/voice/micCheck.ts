/**
 * Phase 2: the one-minute mic check at setup. The shopkeeper puts the phone where it will sit and says one
 * fixed sentence. The app tries each audio source, keeps the one that recognised the sentence best, and
 * shows a level hint. This file is the decision logic only; the recording part lives in the voice feature.
 */
export const MIC_CHECK_SENTENCE = 'do kilo ata aur ek kilo cheeni';

export type AudioSource = 'VOICE_RECOGNITION' | 'VOICE_COMMUNICATION' | 'UNPROCESSED';
export const AUDIO_SOURCES: readonly AudioSource[] = ['VOICE_RECOGNITION', 'VOICE_COMMUNICATION', 'UNPROCESSED'];

export type LevelHint = { ok: boolean; message: string };

/** `level` is the loudest part of the sentence, 0 (silence) to 1 (clipping). */
export function levelHint(level: number): LevelHint {
  if (level < 0.15) return { ok: false, message: 'thora qareeb aayein' };
  if (level > 0.95) return { ok: false, message: 'thora peeche ho kar bolein' };
  return { ok: true, message: 'awaaz theek hai' };
}

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[.,!?،۔؟]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** 0 to 1: the share of the expected words that were heard, in order. */
export function sentenceScore(heard: string, expected: string = MIC_CHECK_SENTENCE): number {
  const want = words(expected);
  const got = words(heard);
  if (want.length === 0) return 0;
  let at = 0;
  let hit = 0;
  for (const w of want) {
    const found = got.indexOf(w, at);
    if (found >= 0) {
      hit += 1;
      at = found + 1;
    }
  }
  return hit / want.length;
}

export type SourceResult = { source: AudioSource; heard: string; level: number };

/**
 * The source with the best score; a tie goes to the louder one, then to the earlier one in AUDIO_SOURCES.
 * Returns null when nothing was recognised at all (the shopkeeper should try again closer to the phone).
 */
export function pickBestSource(results: readonly SourceResult[]): AudioSource | null {
  let best: { source: AudioSource; score: number; level: number } | null = null;
  for (const r of results) {
    const score = sentenceScore(r.heard);
    if (score === 0) continue;
    if (!best || score > best.score || (score === best.score && r.level > best.level)) {
      best = { source: r.source, score, level: r.level };
    }
  }
  return best?.source ?? null;
}
