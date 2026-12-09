import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { requestMediaLibraryPermission } from '@/services/mediaPermission';

/**
 * 选择头像图片。
 * - 原生：返回本地 file:// 地址（会被系统相册权限保护）
 * - Web：返回 data URI（blob URL 刷新后会失效，不适合持久化）
 */
export async function pickAvatarImage(): Promise<string | null> {
  await requestMediaLibraryPermission('avatar');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.5,
    base64: Platform.OS === 'web',
  });

  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  if (asset.base64) return `data:image/jpeg;base64,${asset.base64}`;
  return asset.uri;
}
