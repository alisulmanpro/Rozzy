import * as SecureStore from 'expo-secure-store';

const SESSION_KEY = 'rozzy_google_account_v1';

export async function saveGoogleSession(
  accountId: string,
): Promise<void> {
  const id = accountId.trim();

  if (!id) {
    throw new Error('Invalid Google account.');
  }

  await SecureStore.setItemAsync(SESSION_KEY, id);
}

export async function getGoogleSession(): Promise<string | null> {
  return SecureStore.getItemAsync(SESSION_KEY);
}

export async function clearGoogleSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}
