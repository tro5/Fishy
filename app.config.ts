import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json with values that must not be committed.
 *
 * GOOGLE_MAPS_API_KEY: required for the map on Android (Google Maps SDK for Android).
 * Put it in a local `.env` file (gitignored) or set it as an EAS environment variable.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? 'fishy',
  slug: config.slug ?? 'fishy',
  android: {
    ...config.android,
    config: {
      ...config.android?.config,
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY },
    },
  },
});
