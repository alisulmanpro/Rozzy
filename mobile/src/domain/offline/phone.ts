/**
 * Phase 1 (offline billing): the parser that runs on the phone for every bill line.
 *
 * - Urdu-script speech is turned into Roman Urdu first (the recognizer answers in Urdu script on many phones).
 * - The rule parser flags a line only when it is really unsure (see assemble.ts), so a clear line
 *   goes straight into the bill and the short read-back + "galat" catch mistakes.
 * - No product setup: a name that is not in the catalogue is still billed under the name the
 *   shopkeeper said, as long as the line has quantity, unit and a price that add up.
 */
import type { ParseResponse, ParsedItem } from '../nlu';
import { normalizeTranscript } from '../voice/urduScript';
import { parseOffline } from './index';

const CUSTOM_ITEM_CONFIDENCE = 0.9;

function acceptCustomItem(item: ParsedItem): ParsedItem {
  const complete =
    item.product === 'unknown' &&
    !!item.surface &&
    item.surface.trim().length >= 2 &&
    item.qty !== null &&
    item.unit !== null &&
    item.price !== null &&
    item.line_total !== null;
  return complete ? { ...item, needs_review: false, confidence: CUSTOM_ITEM_CONFIDENCE } : item;
}

export function parseOnPhone(text: string): ParseResponse {
  const res = parseOffline(normalizeTranscript(text));
  const items = res.items.map(acceptCustomItem);
  return { ...res, text, items, needs_review: items.some((i) => i.needs_review) };
}
