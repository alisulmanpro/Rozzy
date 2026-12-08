// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

/**
 * Layer rules (Task 7). Which folder may import which:
 *
 *   app/ (routes) ─▶ features/ ─▶ state/, shared/, domain/, data/services + data/ServicesProvider
 *   data/ ─▶ domain/            domain/ ─▶ nothing from the app, no React, no Expo
 *
 * See docs/decisions/0001-layers.md.
 */
const noReactOrExpo = [
  { group: ['react', 'react-native', 'react-native-*', '@react-native*', 'expo', 'expo-*', '@expo/*'], message: 'domain/ is plain TypeScript: no React or Expo (Task 7).' },
];
const appLayers = (except) =>
  ['@/data', '@/features', '@/state', '@/shared', '@/app']
    .filter((p) => !except.includes(p))
    .map((p) => ({ group: [`${p}/*`, p], message: `This layer may not import ${p} (Task 7, docs/decisions/0001-layers.md).` }));

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '**/*.backup.*', '**/*.pre-*', 'coverage/*'],
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...noReactOrExpo, ...appLayers([])] }],
    },
  },
  {
    files: ['src/data/**/*.ts', 'src/data/**/*.tsx'],
    ignores: ['src/data/ServicesProvider.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: appLayers(['@/data']) }],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}', 'src/shared/**/*.{ts,tsx}', 'src/app/**/*.{ts,tsx}', 'src/state/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/data/repositories/*', '@/data/db/*', '@/data/api/*', '@/data/parsers/*', 'expo-sqlite'],
              allowTypeImports: true,
              message: 'Screens use useServices() (src/data/ServicesProvider), never the database or repositories directly (Task 7).',
            },
          ],
        },
      ],
    },
  },
]);
