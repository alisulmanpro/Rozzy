import Constants, { AppOwnership } from 'expo-constants';
import { Platform } from 'react-native';

import { getGoogleWebClientId } from '@/data/api/googleConfig';
import { verifyGoogleAccount } from '@/data/api/googleAuth';

let configured = false;

export async function signInWithGoogle() {
  if (Platform.OS !== 'android') {
    throw new Error('Google Sign-In is currently configured for Android only.');
  }

  if (Constants.appOwnership === AppOwnership.Expo) {
    throw new Error('Google Sign-In requires the ROZZY development build.');
  }

  const {
    GoogleOneTapSignIn,
    isSuccessResponse,
    isCancelledResponse,
  } = await import('react-native-nitro-google-signin');

  if (!configured) {
    GoogleOneTapSignIn.configure({
      webClientId: getGoogleWebClientId(),
    });
    configured = true;
  }

  await GoogleOneTapSignIn.checkPlayServices();

  const response = await GoogleOneTapSignIn.presentExplicitSignIn();

  if (isCancelledResponse(response)) {
    return null;
  }

  if (!isSuccessResponse(response) || !response.data.idToken) {
    throw new Error('Google authentication could not be completed.');
  }

  return verifyGoogleAccount(response.data.idToken);
}

export async function signOutGoogle(): Promise<void> {
  if (
    Platform.OS !== 'android' ||
    Constants.appOwnership === AppOwnership.Expo
  ) {
    return;
  }

  const { GoogleOneTapSignIn } =
    await import('react-native-nitro-google-signin');

  if (!configured) {
    GoogleOneTapSignIn.configure({
      webClientId: getGoogleWebClientId(),
    });
    configured = true;
  }

  await GoogleOneTapSignIn.signOut();
}
