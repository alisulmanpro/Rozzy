/**
 * Task 4: clear messages for what can go wrong with the microphone, in words a shopkeeper can act on.
 * Codes come from expo-speech-recognition (ExpoSpeechRecognitionErrorCode).
 */
export type RecognitionErrorInfo = {
  /** What to show. null = nothing to show (the app stopped the recognition itself). */
  message: string | null;
  /** The phone cannot recognise the chosen language: try Urdu once. */
  languageUnsupported: boolean;
  /** Nothing was heard. With words already said this just ends the bill session, it is not an error. */
  silence: boolean;
};

export function describeRecognitionError(code: string, lang: string): RecognitionErrorInfo {
  const isUrdu = /^ur/i.test(lang);
  const result = (message: string | null, extra: Partial<RecognitionErrorInfo> = {}): RecognitionErrorInfo => ({
    message,
    languageUnsupported: false,
    silence: false,
    ...extra,
  });

  switch (code) {
    case 'aborted':
      return result(null);

    case 'not-allowed':
      return result(
        'Microphone ki ijazat nahi mili. Phone Settings > Apps > Rozzy > Permissions mein Microphone allow karein.',
      );

    case 'service-not-allowed':
      return result(
        'Phone ki awaaz pehchanne wali service band ya available nahi hai. Google app ya "Speech Services" update karke dobara koshish karein.',
      );

    case 'language-not-supported':
      return result(
        isUrdu
          ? 'Is phone par Urdu awaaz pehchanne ki language install nahi hai. Settings > Google > Speech mein Urdu download karein, ya likh kar bill banayein.'
          : 'Is phone par Punjabi awaaz pehchanne ki language nahi hai. Urdu use ho rahi hai.',
        { languageUnsupported: !isUrdu },
      );

    case 'no-speech':
    case 'speech-timeout':
      return result('Awaaz sunai nahi di. Mic ke paas bol kar dobara koshish karein.', { silence: true });

    case 'network':
      return result(
        'Internet nahi mil raha. Awaaz samajhne ke liye internet chahiye. Connection check karein ya likh kar bill banayein.',
      );

    case 'audio-capture':
      return result('Microphone chal nahi raha. Shayad koi aur app use kar rahi hai. Usay band karke dobara koshish karein.');

    case 'interrupted':
      return result('Call ya alarm ki wajah se mic ruk gaya. Dobara mic dabayein.');

    case 'busy':
    case 'client':
    case 'too-many-requests':
      return result('Awaaz ki service abhi masroof hai. Thori der baad dobara koshish karein.');

    default:
      return result(`Awaaz pehchanne mein masla aaya (${code}). Dobara koshish karein ya likh kar bill banayein.`);
  }
}
