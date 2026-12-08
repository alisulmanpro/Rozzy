/** The Rozzy voice picked in Settings › Developer (kept in AsyncStorage). */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const SELECTED_VOICE_KEY = 'rozzy:selected-female-voice';

export function loadSelectedVoiceId(): Promise<string | null> {
  return AsyncStorage.getItem(SELECTED_VOICE_KEY).catch(() => null);
}

export function saveSelectedVoiceId(id: string): Promise<void> {
  return AsyncStorage.setItem(SELECTED_VOICE_KEY, id);
}
