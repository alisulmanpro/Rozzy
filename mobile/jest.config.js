/** @type {import('jest').Config} */
module.exports = {
  // jest-expo mocks the native side of the Expo SDK and sets up Babel for TS.
  preset: 'jest-expo',
  // Only our own tests (not node_modules, not .expo build output).
  roots: ['<rootDir>/tests'],
  // Same alias as tsconfig.json: "@/*" -> "./src/*"
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // AsyncStorage needs a mock because there is no native module in Jest.
  setupFiles: ['<rootDir>/jest.setup.ts'],
  // Helper files in tests/helpers are not tests.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/helpers/'],
};
