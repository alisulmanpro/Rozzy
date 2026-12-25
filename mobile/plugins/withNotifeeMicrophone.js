// Phase 2: Android 14+ needs the foreground service to say what it uses. Notifee's own service is declared
// without the microphone type, so we replace that one attribute (see docs/OFFLINE.md, "Screen off").
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withNotifeeMicrophone(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = manifest.application[0];
    app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== 'app.notifee.core.ForegroundService');
    app.service.push({
      $: {
        'android:name': 'app.notifee.core.ForegroundService',
        'android:foregroundServiceType': 'microphone',
        'tools:replace': 'android:foregroundServiceType',
      },
    });
    return cfg;
  });
};
