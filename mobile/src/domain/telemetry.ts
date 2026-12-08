/**
 * Task 16: what the app may report about itself. Names and values only, never text:
 * no sentence, product name, customer name or phone number. The backend refuses unknown names too.
 */
export type TelemetryEventName =
  | 'app_start'
  | 'bill_saved'
  | 'voice_started'
  | 'parse_ok'
  | 'parse_fail'
  | 'parse_offline'
  | 'voice_items_confirmed'
  | 'item_edited_after_voice'
  | 'app_crash';

export type TelemetryProps = Record<string, number | boolean | string>;
export type TelemetryEvent = { name: TelemetryEventName; props?: TelemetryProps };

/** Real accuracy of voice: of the lines voice made, how many did the shopkeeper have to change or remove? */
export function voiceEditStats(
  items: readonly { voice?: 'said' | 'edited' }[],
  removedVoiceLines: number,
): { items: number; voice_items: number; voice_edited: number; voice_removed: number } {
  const voice = items.filter((i) => i.voice);
  return {
    items: items.length,
    voice_items: voice.length + removedVoiceLines,
    voice_edited: voice.filter((i) => i.voice === 'edited').length,
    voice_removed: removedVoiceLines,
  };
}
