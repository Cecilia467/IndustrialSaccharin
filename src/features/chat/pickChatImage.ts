import * as ImagePicker from 'expo-image-picker';

import { MAX_IMAGE_BYTES, estimateDataUriBytes } from '@/core/media';
import { requestMediaLibraryPermission } from '@/services/mediaPermission';

/**
 * 选一张聊天附图。
 *
 * 和头像不同，聊天图片要真的发给模型，所以统一要 base64（data URI）：
 * 原生端的 file:// 路径模型读不到，也会在换机后失效。
 * 质量压到 0.4 并限制单张体积，避免把本地存储和请求体撑爆。
 */
export async function pickChatImage(): Promise<string | null> {
  await requestMediaLibraryPermission('chat');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.4,
    base64: true,
  });

  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset?.base64) {
    throw new Error('该图片读取失败，请更换图片。');
  }

  const uri = `data:image/jpeg;base64,${asset.base64}`;
  if (estimateDataUriBytes(uri) > MAX_IMAGE_BYTES) {
    throw new Error('图片过大（压缩后仍超过 900KB），请更换更小的图片。');
  }
  return uri;
}
