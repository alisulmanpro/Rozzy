// Task 12: one config, two behaviours. app.json holds the secure defaults
// (no cleartext HTTP, R8 on, no backup). Only a non-production build may talk
// plain HTTP, because the dev server is http://<laptop-ip>:8000.
// Task 16: the Sentry plugin (source maps upload) is added only when the build has SENTRY_AUTH_TOKEN
// (an EAS secret), so a local or CI build without it never fails on the upload step.
module.exports = ({ config }) => {
  const production = process.env.EXPO_PUBLIC_APP_ENV === 'production';
  let plugins = config.plugins;
  if (!production) {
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
  return { ...config, plugins };
};
