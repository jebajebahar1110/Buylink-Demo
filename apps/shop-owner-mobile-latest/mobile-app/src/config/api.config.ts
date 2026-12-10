import { Platform } from 'react-native';

/**
 * BuyLink API Configuration
 *
 * Configurable API base URL with automatic environment fallbacks:
 * - Android Emulator: 10.0.2.2 points to host machine loopback
 * - iOS Simulator / Web: localhost points to host machine loopback
 * - Physical Device: Set BUYLINK_API_URL or update fallback to LAN IP (e.g. http://192.168.1.X:5000/api/v1)
 */

declare const process: {
  env: {
    EXPO_PUBLIC_API_URL?: string;
    EXPO_PUBLIC_APP_ENV?: string;
    BUYLINK_API_URL?: string;
    EAS_BUILD_PROFILE?: string;
    NODE_ENV?: string;
  };
};

declare const __DEV__: boolean | undefined;

const isRuntimeDev = typeof __DEV__ === 'boolean' ? __DEV__ : process.env.NODE_ENV !== 'production';

const DEFAULT_DEV_HOST = isRuntimeDev
  ? Platform.select({
      android: 'http://10.0.2.2:5000/api/v1',
      ios: 'http://localhost:5000/api/v1',
      default: 'http://localhost:5000/api/v1',
    })
  : '';

export function isValidHttpsEndpoint(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function resolveApiBaseUrl(
  env: {
    EXPO_PUBLIC_API_URL?: string;
    EXPO_PUBLIC_APP_ENV?: string;
    BUYLINK_API_URL?: string;
    EAS_BUILD_PROFILE?: string;
    NODE_ENV?: string;
  } = {
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
    BUYLINK_API_URL: process.env.BUYLINK_API_URL,
    EAS_BUILD_PROFILE: process.env.EAS_BUILD_PROFILE,
    NODE_ENV: process.env.NODE_ENV,
  },
  isDev: boolean = isRuntimeDev,
  defaultDevHost: string = DEFAULT_DEV_HOST ?? ''
): string {
  const profile = env.EAS_BUILD_PROFILE;
  const appEnv = env.EXPO_PUBLIC_APP_ENV;
  const isExplicitProduction = profile === 'production' || appEnv === 'production';
  const allowCleartext =
    !isExplicitProduction &&
    (profile === 'development' ||
      profile === 'preview' ||
      appEnv === 'development' ||
      appEnv === 'preview' ||
      isDev);
  const configured = (env.EXPO_PUBLIC_API_URL || env.BUYLINK_API_URL || '').trim().replace(/\/+$/, '');
  if (allowCleartext) {
    return configured || defaultDevHost;
  }
  return isValidHttpsEndpoint(configured) ? configured : '';
}

export const API_CONFIG = {
  BASE_URL: resolveApiBaseUrl(),
  TIMEOUT_MS: 15000,
};

export function setCustomApiBaseUrl(url: string) {
  API_CONFIG.BASE_URL = url.trim().replace(/\/+$/, '');
}
