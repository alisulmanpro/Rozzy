// Task 12 + 16 + 20: one config, three environments (development, staging, production).
//
// EXPO_PUBLIC_APP_ENV picks the environment (eas.json sets it per build profile):
//   development  ROZZY Dev       com.miansemab.rozzy.dev      plain HTTP allowed (laptop dev server)
//   staging      ROZZY Staging   com.miansemab.rozzy.staging  HTTPS only, own backend + database
//   production   ROZZY           com.miansemab.rozzy          HTTPS only
// Because the app ids differ, all three can be installed on one phone at the same time.
//
// app.json holds the secure defaults (no cleartext HTTP, R8 on, no backup).
// Task 16: the Sentry plugin (source maps upload) is added only when the build has SENTRY_AUTH_TOKEN
// (an EAS secret), so a local or CI build without it never fails on the upload step.
const ENVS = {
  development: { name: 'ROZZY Dev', suffix: '.dev', scheme: 'rozzy-dev', channel: 'development', cleartext: true },
  staging: { name: 'ROZZY Staging', suffix: '.staging', scheme: 'rozzy-staging', channel: 'staging', cleartext: false },
  production: { name: 'ROZZY', suffix: '', scheme: 'rozzy', channel: 'production', cleartext: false },
};

module.exports = ({ config }) => {
  const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? 'development';
  const env = ENVS[appEnv];
  if (!env) throw new Error(`EXPO_PUBLIC_APP_ENV must be development, staging or production (got "${appEnv}")`);
  // the typed-sentence box for Maestro tests must never reach a store build
  if (process.env.EXPO_PUBLIC_E2E === '1' && appEnv !== 'development') {
    throw new Error('EXPO_PUBLIC_E2E=1 is only allowed in the development environment');
  }

  let plugins = config.plugins;
  if (env.cleartext) {
    plugins = plugins.map((p) =>
      Array.isArray(p) && p[0] === 'expo-build-properties'
        ? [p[0], { ...p[1], android: { ...p[1].android, usesCleartextTraffic: true } }]
        : p,
    );
  }
  if (process.env.SENTRY_AUTH_TOKEN) {
    plugins = [
      ...plugins,
      ['@sentry/react-native/expo', { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT }],
    ];
  }

  return {
    ...config,
    name: env.name,
    scheme: env.scheme,
    android: { ...config.android, package: `${config.android.package}${env.suffix}` },
    ios: { ...config.ios, bundleIdentifier: `${config.android.package}${env.suffix}` },
    // OTA updates (docs/RELEASE.md): a phone only takes an update built for the same native code
    runtimeVersion: { policy: 'appVersion' },
    updates: {
      url: `https://u.expo.dev/${config.extra.eas.projectId}`,
      requestHeaders: { 'expo-channel-name': env.channel },
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 0,
    },
    plugins,
  };
};
