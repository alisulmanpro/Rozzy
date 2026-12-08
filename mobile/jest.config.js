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
  // Task 19: `pnpm test:coverage` (CI runs it). Thresholds are a floor so coverage cannot silently fall.
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/features/dev/**'],
  coverageThreshold: {
    global: { statements: 70, branches: 56, functions: 65, lines: 72 }, // everything except domain,
    './src/domain/': { statements: 90 }, // pure logic: the best tested part
  },
  coverageReporters: ['text-summary', 'lcov'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/helpers/'],
};
