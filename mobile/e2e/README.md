# End-to-end flows (Maestro)

These flows drive the real app on a phone or emulator. They were written in Task 19 but **could not be run in the
cloud sandbox** (no Android emulator there), so the first run on a real device may need small text fixes.

## One-time setup
```bash
curl -fsSL "https://get.maestro.mobile.dev" | bash      # installs Maestro
eas build --profile e2e --platform android              # APK with the typed-sentence box (EXPO_PUBLIC_E2E=1)
adb install <the downloaded apk>                        # app id: com.miansemab.rozzy.dev
```
The `e2e` build points at the **staging** API (`staging-api.rozzy.example`). Voice sentences are typed into the
"E2E sentence" box, because Maestro cannot speak. The box goes through the same path as a spoken sentence.

## Run
```bash
maestro test e2e/full-day.yaml        # all steps in order (each flow on a clean install)
maestro test e2e/               # every flow
```
Start each run from a clean install (`adb shell pm clear com.miansemab.rozzy.dev`); the flows use `clearState`.

| Flow | What it checks |
| --- | --- |
| `01-shop-setup.yaml` | open app, set up the shop |
| `02-add-product.yaml` | add a product |
| `03-manual-bill.yaml` | manual bill, cash, receipt |
| `04-voice-bill.yaml` | typed "voice" sentence becomes a bill line, receipt |
| `05-udhaar-payment.yaml` | udhaar bill, then the customer pays |
| `full-day.yaml` | all of the above in one run |
