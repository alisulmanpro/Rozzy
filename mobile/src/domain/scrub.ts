/**
 * Task 17 (data flywheel): what may leave the phone as a training sample.
 * Phone numbers, e-mail addresses and the names of this shop's customers are removed from the sentence.
 * Quantities and prices stay: the model needs them.
 */
export function scrubSentence(text: string, customerNames: readonly string[] = []): string {
  let out = text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ')
    .replace(/\+?\d[\d\s-]{6,}\d/g, ' ');              // 7+ digits in a row: a phone number, not a price
  for (const name of customerNames) {
    for (const word of name.trim().split(/\s+/).filter((w) => w.length >= 2)) {
      out = out.replace(new RegExp(`(^|\\s)${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$|[,.])`, 'gi'), ' ');
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

export type TrainingSample = { text: string; final_items: Record<string, string | number>[] };

/** null when there is nothing to learn from (no voice sentence, or nothing left after cleaning). */
export function buildTrainingSample(
  heard: readonly string[],
  lines: readonly { productName: string; quantity: string; unit: string; price: string }[],
  customerNames: readonly string[],
): TrainingSample | null {
  const text = scrubSentence(heard.join(' '), customerNames).slice(0, 500);
  if (!text || lines.length === 0) return null;
  return {
    text,
    final_items: lines.slice(0, 30).map((l) => ({ product: l.productName, qty: l.quantity, unit: l.unit, price: l.price })),
  };
}
