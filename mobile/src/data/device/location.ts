/** The shop's location, taken once at registration (security: which shop an account belongs to). */
import * as Location from 'expo-location';

import type { ShopLocation } from '@/domain/account';

export async function detectLocation(): Promise<ShopLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Security ke liye dukaan ki location zaroori hai. Location ki ijazat dein.');
  }
  let position: Location.LocationObject;
  try {
    position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  } catch {
    throw new Error('Location nahi mil saki. Phone ki location (GPS) on karke dobara koshish karein.');
  }
  const { latitude, longitude, accuracy } = position.coords;
  // the address is a convenience: registration must not fail without it
  const place = await Location.reverseGeocodeAsync({ latitude, longitude })
    .then((r) => r[0] ?? null)
    .catch(() => null);
  const address = place ? [place.street, place.district, place.city, place.region].filter(Boolean).join(', ') : '';
  return { latitude, longitude, accuracyM: accuracy ?? null, address: address || null, city: place?.city ?? null };
}
