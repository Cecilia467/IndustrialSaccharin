import AsyncStorage from '@react-native-async-storage/async-storage';

export const storage = AsyncStorage;

/** 持久化键名集中管理，避免各处硬编码 */
export const STORAGE_KEY = 'industrial-saccharin/state/v1';
export const STORAGE_VERSION = 1;

export async function wipePersistedState(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
