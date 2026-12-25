# Offline parsing (Task 14)

`services.parser` = `fallbackParser`: it asks the server first; if the server cannot be reached
(`offline`, `timeout`, `server`, `rateLimited`, `badResponse`) the **rule-based phone parser** answers.

- Code: `mobile/src/domain/offline/` (pure TypeScript). `vocab.ts` and `assemble.ts` are ports of
  `nlu/src/rozzy_nlu/vocab.py` (number words, units, D1 rule, `add_calculations`). `tagger.ts` replaces the ML
  tagger with rules. Products come from the same `catalogue/products.json`.
- D6: rules, not an on-device ML model. A model would add size and a native build; rules are small, testable, and
  the common sentences ("do kilo ata 40 rupee", "2 kilo ata 3 kilo cheeni") work.
- **Always review.** Offline answers have `source: "offline"`, `needs_review: true`, and every item is flagged, so the
  shopkeeper confirms each one. Unknown words become `unknown` items (never a guess). A spelling one letter off is
  matched with confidence 0.8 and asked.
- **Same fixtures on both sides.** `nlu/tests/fixtures/offline_cases.json` runs in `mobile/tests/offlineParser.test.ts`
  (text → items) and `nlu/tests/test_offline_fixtures.py` (tags → items through `vocab.py`). Add a case there when you
  change either side.
- Weaker than the server: no ML for odd spellings, Punjabi coverage is only the catalogue's `paSpellings`.

## Phase 1 (Dec 2026): the phone is the main parser
- The hands-free flow now uses `phoneParser` (`mobile/src/data/parsers/sentenceParser.ts`, logic in
  `domain/offline/phone.ts`). A bill line never waits for the server. The server parser and `withFallback` stay for tools and tests.
- Urdu-script speech is turned into Roman Urdu (`normalizeTranscript`) before parsing.
- Review is no longer "always": only a line the rules are unsure about is flagged (unknown unit, one-letter-off product,
  mismatched units). A clear line goes straight into the bill.
- **No product setup.** A name that is not in the catalogue is billed under the spoken name when the line has quantity, unit
  and a price that adds up (confidence 0.9). A line without a price or unit is asked again.
- **Read-back + "galat".** After each spoken line Rozzy says it back in one short sentence ("دو کلو آٹا، ایک سو ساٹھ روپے")
  and asks "اور؟". Saying "galat" / "hata do" removes the last line (`domain/voice/readBack.ts`, `batches` in the conversation).
- **Recognizer offline mode.** `automaticRecognition.ts` turns on `requiresOnDeviceRecognition` when the phone has the
  Google Urdu pack (`getSupportedLocales().installedLocales`). Without the pack it keeps the online recognizer. A "no" is
  checked again after 60 s. Still to verify on real phones in airplane mode.

## Phase 2: screen-off listening ("Dukaan shuru")
- `features/voice/shiftService.ts` starts a Notifee foreground service of type `microphone` when voice turns on
  (the app must be on screen at that moment, an Android rule) and stops it when voice turns off. While it runs,
  `useAutomaticVoice` keeps listening when the screen goes off.
- `plugins/withNotifeeMicrophone.js` adds `android:foregroundServiceType="microphone"` to Notifee's service
  (checked with `expo prebuild`: the merged manifest has it). Permissions: `FOREGROUND_SERVICE_MICROPHONE`, `POST_NOTIFICATIONS`.
- Needs a new native build (`@notifee/react-native` is a native module); it does nothing in Expo Go.
- **Not yet verified on a phone:** that the Google recognizer keeps hearing with the screen off, and battery use.
- Voice commands now: "total batao", "galat"/"hata do", "bas" (finish), "Hello Rozzy" / "Hey Rozzy" (wake).
  Mic-check decision logic is in `domain/voice/micCheck.ts` (screen not built yet).
- Still to do: a real wake word engine (free option: sherpa-onnx keyword spotting) and the mic-check screen.

## Known limit: speech recognition offline
The parser only reads text. The phone's speech-to-text itself may need internet: some Android phones do not have the
`ur-PK` offline language pack. Check on the phone: Settings → Google → Speech → Offline speech recognition → download
Urdu. Typed text works offline either way. **Not yet verified on a real phone in airplane mode.**

## Not done yet
Queueing utterances and syncing them when the server is back (needs Task 17).
