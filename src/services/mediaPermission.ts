import { Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

/** 打开本应用的系统设置页（原生）；Web 无法跳转，返回 false */
export async function openAppSettings(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * 请求相册权限；被拒时抛出可操作的错误。
 * - 原生：用户拒绝过授权时提示去系统设置打开，并提供跳转；
 * - Web：浏览器不支持程序化跳转，提示检查站点权限。
 */
export async function requestMediaLibraryPermission(usage: 'avatar' | 'chat'): Promise<void> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (permission.granted) return;

  const purpose = usage === 'avatar' ? '上传头像' : '附图';
  if (Platform.OS === 'web') {
    throw new Error(`浏览器拒绝了相册访问，无法${purpose}。请在浏览器站点权限中允许访问图片后重试。`);
  }
  throw new Error(
    `需要相册权限才能${purpose}。请到系统设置 → 应用 → Saccharin → 照片，选择「允许完整访问」后重试。`,
  );
}
