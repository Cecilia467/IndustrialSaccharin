import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * API Key 保险库。
 * 原生端走 SecureStore（Keychain / Keystore），Web 端只能退化为 localStorage。
 * 注意：任何客户端直连方案都无法真正隐藏 Key，设置页会明确提示用户。
 */

const PREFIX = 'pis.apiKey.';
const memory = new Map<string, string>();
const KEY_PATTERN = /^[A-Za-z0-9._\-:/]+$/;

function storageKey(providerId: string) {
  const safe = providerId.replace(/[^A-Za-z0-9_-]/g, '_');
  return `${PREFIX}${safe}`;
}

function isWeb() {
  return Platform.OS === 'web';
}

export async function saveApiKey(providerId: string, apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  memory.set(providerId, trimmed);
  if (!trimmed) {
    await deleteApiKey(providerId);
    return;
  }
  if (isWeb()) {
    try {
      globalThis.localStorage?.setItem(storageKey(providerId), trimmed);
    } catch {
      // 隐私模式 / 配额不足：保留内存副本
    }
    return;
  }
  await SecureStore.setItemAsync(storageKey(providerId), trimmed, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED,
  });
}

export async function readApiKey(providerId: string): Promise<string | null> {
  const cached = memory.get(providerId);
  if (cached) return cached;
  try {
    if (isWeb()) {
      const value = globalThis.localStorage?.getItem(storageKey(providerId)) ?? null;
      if (value) memory.set(providerId, value);
      return value;
    }
    const value = await SecureStore.getItemAsync(storageKey(providerId));
    if (value) memory.set(providerId, value);
    return value;
  } catch {
    return null;
  }
}

export async function deleteApiKey(providerId: string): Promise<void> {
  memory.delete(providerId);
  try {
    if (isWeb()) {
      globalThis.localStorage?.removeItem(storageKey(providerId));
      return;
    }
    await SecureStore.deleteItemAsync(storageKey(providerId));
  } catch {
    // 忽略：Key 不存在或平台不支持
  }
}

/** 只返回是否存在，供状态树持久化 hasKey 标记 */
export async function hasApiKey(providerId: string): Promise<boolean> {
  const value = await readApiKey(providerId);
  return Boolean(value && value.length > 0);
}

/** Key 里出现空白或换行通常是粘贴错误，提前拦截 */
export function sanitizeApiKey(raw: string): string {
  return raw.replace(/\s+/g, '');
}

export function looksLikeApiKey(raw: string): boolean {
  const value = sanitizeApiKey(raw);
  return value.length >= 8 && KEY_PATTERN.test(value);
}
