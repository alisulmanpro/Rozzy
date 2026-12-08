// Task 12: one config, two behaviours. app.json holds the secure defaults
// (no cleartext HTTP, R8 on, no backup). Only a non-production build may talk
// plain HTTP, because the dev server is http://<laptop-ip>:8000.
module.exports = ({ config }) => {
  const production = process.env.EXPO_PUBLIC_APP_ENV === 'production';
  if (production) return config;
  return {
    ...config,
    plugins: config.plugins.map((p) =>
      Array.isArray(p) && p[0] === 'expo-build-properties'
        ? [p[0], { ...p[1], android: { ...p[1].android, usesCleartextTraffic: true } }]
        : p,
    ),
  };
};
