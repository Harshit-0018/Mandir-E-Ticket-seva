import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Secrets (the session token) go to the platform keychain/keystore; on the web build (used for testing)
 * they fall back to localStorage. Everything else (cached passes, preferences) uses AsyncStorage.
 */
export const secrets = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === "web") return globalThis.localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") return globalThis.localStorage?.setItem(key, value);
    await SecureStore.setItemAsync(key, value);
  },
  async remove(key: string): Promise<void> {
    if (Platform.OS === "web") return globalThis.localStorage?.removeItem(key);
    await SecureStore.deleteItemAsync(key);
  },
};

export const store = {
  async removeGateLists() {
    const keys = await AsyncStorage.getAllKeys();
    await Promise.all(
      keys.filter((key) => key.startsWith("mds.scan.pack.")).map((key) => AsyncStorage.removeItem(key)),
    );
  },
  async getJson<T>(key: string, options?: { strict: boolean }): Promise<T | null> {
    try {
      const raw = await AsyncStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch (error) {
      if (options?.strict) throw error;
      return null;
    }
  },
  async setJson(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },
};
