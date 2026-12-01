# Rozzy mobile app (Expo React Native + TypeScript)

This folder is the full Expo app (Expo SDK 58, Expo Router, `expo-sqlite`, `expo-speech-recognition`).

## Run it

```bash
cd mobile
npm install
npx expo start
```

Voice recognition uses a native module, so it needs a **development build**
(`npm run android`, or `eas build --profile development`). In Expo Go the app falls back to a simpler voice screen.

Set the backend address with `EXPO_PUBLIC_API_URL` (Android emulator default `http://10.0.2.2:8000`;
real phone: your PC's LAN IP). See `docs/ARCHITECTURE.md` for the design.

## Checks (CI runs the same three)

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint (`expo lint`) |
| `npm test` | Jest unit tests in `tests/` (Node 22+ needed: the database tests use built-in `node:sqlite`) |

## Folder map

```
mobile/
├── src/app/       Expo Router screens (every file is a route)
├── src/features/  Screens and logic per feature (billing, voice, products, ...)
├── src/core/      Database (schema, migrations, repositories)
├── src/shared/    Shared helpers (product matcher, pending cart bridge, ...)
└── tests/         Jest tests (+ tests/helpers for fixtures and the SQLite adapter)
```
