import * as SecureStore from 'expo-secure-store';

/**
 * Token Storage Service for BuyLink Shop Owner Mobile
 *
 * Exclusively backed by expo-secure-store (Hardware-backed Keystore / Keychain).
 * Never stores passwords or logs raw tokens.
 * Fails safely with explicit errors if device secure storage is unavailable or corrupted.
 */

const TOKEN_KEY = 'buylink_jwt_auth_token';
const LOGGED_OUT_SENTINEL = '__BUYLINK_LOGGED_OUT__';

export const TokenStorage = {
  /**
   * Retrieves the stored JWT session token from SecureStore.
   * Returns null if no token is saved or if the slot was explicitly cleared.
   */
  async getToken(): Promise<string | null> {
    try {
      const isAvailable = await SecureStore.isAvailableAsync();
      if (!isAvailable) {
        throw new Error('Device secure storage is unavailable.');
      }
      const value = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!value || !value.trim() || value.trim() === LOGGED_OUT_SENTINEL) {
        return null;
      }
      return value.trim();
    } catch (error: any) {
      if (error?.message === 'Device secure storage is unavailable.') {
        throw error;
      }
      // If corrupted or unreadable, return null so session re-authenticates
      return null;
    }
  },

  /**
   * Persists the JWT session token into SecureStore.
   */
  async setToken(token: string): Promise<void> {
    if (!token || typeof token !== 'string' || !token.trim()) {
      throw new Error('Cannot store empty authentication token.');
    }

    const isAvailable = await SecureStore.isAvailableAsync();
    if (!isAvailable) {
      throw new Error('Device secure storage is unavailable.');
    }

    await SecureStore.setItemAsync(TOKEN_KEY, token.trim());
  },

  /**
   * Clears the stored JWT session token from SecureStore on logout or expiry.
   * Verifies deletion and overwrites with an invalidation sentinel if deleteItemAsync
   * fails or leaves the previous token intact on Android SecureStore.
   */
  async clearToken(): Promise<void> {
    const isAvailable = await SecureStore.isAvailableAsync();
    if (!isAvailable) {
      throw new Error('Device secure storage is unavailable.');
    }

    let deleteError: unknown = null;
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch (err) {
      deleteError = err;
    }

    let remaining: string | null = null;
    try {
      remaining = await SecureStore.getItemAsync(TOKEN_KEY);
    } catch {
      remaining = null;
    }

    if (deleteError || (remaining && remaining.trim() && remaining.trim() !== LOGGED_OUT_SENTINEL)) {
      await SecureStore.setItemAsync(TOKEN_KEY, LOGGED_OUT_SENTINEL);
      try {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      } catch {
        // Keep LOGGED_OUT_SENTINEL in place so getToken() still returns null
      }
      const afterCheck = await SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
      if (afterCheck && afterCheck.trim() && afterCheck.trim() !== LOGGED_OUT_SENTINEL) {
        throw deleteError instanceof Error
          ? deleteError
          : new Error('Failed to clear stored authentication token.');
      }
    }
  },
};
