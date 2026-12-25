import { getGoogleWebClientId } from '@/data/api/googleConfig';

describe('Google client ID comes from the environment', () => {
  const original = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = original;
  });

  test('returns the trimmed value', () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = '  abc.apps.googleusercontent.com ';
    expect(getGoogleWebClientId()).toBe('abc.apps.googleusercontent.com');
  });

  test('says what is missing instead of using a built-in value', () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    expect(() => getGoogleWebClientId()).toThrow(/EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID/);
  });
});
