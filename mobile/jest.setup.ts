// AsyncStorage has no native module in Jest. The official in-memory mock
// lets code that saves settings run its real AsyncStorage code path in tests.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// expo-crypto has no native module in Jest: use Node's UUIDs (tests may still mock it themselves).
jest.mock('expo-crypto', () => ({
  randomUUID: () => require('node:crypto').randomUUID(),
}));
