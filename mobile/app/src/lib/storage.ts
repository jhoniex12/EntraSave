import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The session token lives only in the platform's secure store (iOS Keychain,
 * Android Keystore), on this device and never backed up to another one. Web
 * builds (demo/testing only) keep it in memory.
 */
const TOKEN_KEY = 'entrasave.session';
let memoryToken: string | null = null;

export async function readToken(): Promise<string | null> {
  if (Platform.OS === 'web') return memoryToken;
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function saveToken(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryToken = value;
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function clearToken(): Promise<void> {
  if (Platform.OS === 'web') {
    memoryToken = null;
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

/** Non-secret preferences (appearance). */
export const preferences = {
  get: (key: string) => AsyncStorage.getItem(`entrasave.${key}`),
  set: (key: string, value: string) => AsyncStorage.setItem(`entrasave.${key}`, value),
};
