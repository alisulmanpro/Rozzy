/** Lets the user choose a square profile photo from the gallery (Android's own picker, no permission needed). */
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export async function pickPhoto(): Promise<{ uri: string; mimeType: string } | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.5,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const mimeType = asset.mimeType ?? 'image/jpeg';
  // the picker's file is in the cache, which Android may empty before the phone is online again
  const kept = new File(Paths.document, `profile-${Date.now()}.${mimeType === 'image/png' ? 'png' : 'jpg'}`);
  await new File(asset.uri).copy(kept);
  return { uri: kept.uri, mimeType };
}

/** Removes the saved profile photos (after the account is deleted). */
export function removeSavedPhotos(): void {
  for (const item of Paths.document.list()) {
    if (item instanceof File && item.name.startsWith('profile-')) item.delete();
  }
}
