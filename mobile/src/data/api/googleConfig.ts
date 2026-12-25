/**
 * The Google web client ID comes from the environment (EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID), not from the code.
 * Local: put it in mobile/.env.local (see .env.example). EAS builds: set in eas.json "base" env.
 * It is a public ID, not a secret, but a different Google project must not need a code change.
 */
export function getGoogleWebClientId(): string {
  const id = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!id) {
    throw new Error('Google Sign-In is not set up: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is missing (see mobile/.env.example).');
  }
  return id;
}
