const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Enables Android cleartext HTTP traffic ONLY for EAS 'development' and 'preview'
 * profiles (used for LAN backend testing at http://192.168.1.13:5000/api/v1).
 * Keeps 'production' and default builds HTTPS-only (usesCleartextTraffic="false").
 */
module.exports = function withPreviewCleartextTraffic(config) {
  return withAndroidManifest(config, (modConfig) => {
    const profile = process.env.EAS_BUILD_PROFILE;
    const allowCleartext = profile === 'development' || profile === 'preview' || profile === 'usb-demo';

    // Production forbids cleartext, so never silently build against the HTTP
    // emulator fallback when the public production API URL is missing.
    if (profile === 'production') {
      const appEnv = process.env.EXPO_PUBLIC_APP_ENV;
      if (appEnv === 'development' || appEnv === 'preview') {
        throw new Error('Production Android cannot use development or preview EXPO_PUBLIC_APP_ENV.');
      }
      let valid = false;
      try {
        const url = new URL(process.env.EXPO_PUBLIC_API_URL || '');
        valid = url.protocol === 'https:' && !url.username && !url.password;
      } catch {
        // The error below intentionally does not echo environment values.
      }
      if (!valid) {
        throw new Error('Production Android requires a valid HTTPS EXPO_PUBLIC_API_URL without embedded credentials.');
      }
    }

    const mainApp = modConfig.modResults?.manifest?.application?.[0];
    if (mainApp) {
      mainApp.$ = mainApp.$ || {};
      mainApp.$['android:usesCleartextTraffic'] = allowCleartext ? 'true' : 'false';
    }

    return modConfig;
  });
};
