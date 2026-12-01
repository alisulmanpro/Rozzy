// AsyncStorage has no native module in Jest. The official in-memory mock
// lets pendingCartBridge run its real AsyncStorage code path in tests.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
