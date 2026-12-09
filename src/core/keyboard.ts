/**
 * 键盘遮挡的计算。
 *
 * 三种情况要分开处理：
 * - **Web**：没有软键盘，永远不补。
 * - **iOS**：窗口不会自己缩，键盘高度里已经包含底部安全区（Home Indicator），
 *   而 `SafeAreaView` 的 `edges=['bottom']` 又加了一次，所以要减掉。
 * - **Android**：分两种。非 edge-to-edge（或 `softwareKeyboardLayoutMode: 'resize'`）时
 *   系统会把窗口压短，界面自己已经让位，**不能再补**；Android 15 起强制 edge-to-edge，
 *   窗口不再缩，必须按键盘高度自己补。
 *
 * 判断「系统压没压窗口」的办法：比较键盘弹出前后的窗口高度。压过就会明显变矮。
 */

export type KeyboardPlatform = 'ios' | 'android' | 'web';

/** 窗口高度变化小于这个值就认为「没被压短」，避免 1~2px 的抖动误判 */
export const SHRINK_TOLERANCE = 8;

export interface KeyboardInsetInput {
  platform: KeyboardPlatform;
  /** 键盘事件给出的高度（iOS 含底部安全区） */
  keyboardHeight: number;
  /** 底部安全区高度（SafeAreaView 已经吃掉的那部分） */
  bottomInset: number;
  /** 键盘弹出前的窗口高度 */
  restWindowHeight: number;
  /** 键盘弹出后的窗口高度 */
  currentWindowHeight: number;
}

export function keyboardInsetFor({
  platform,
  keyboardHeight,
  bottomInset,
  restWindowHeight,
  currentWindowHeight,
}: KeyboardInsetInput): number {
  if (platform === 'web') return 0;
  if (!Number.isFinite(keyboardHeight) || keyboardHeight <= 0) return 0;

  if (platform === 'ios') {
    // iOS 的键盘高度含 Home Indicator，而 SafeAreaView 又加了一次，减掉避免双倍
    return Math.max(0, keyboardHeight - Math.max(0, bottomInset));
  }

  // Android：系统压过窗口就不用补；没压（edge-to-edge）就按键盘高度补。
  // 这里不扣安全区：Android 的 IME 高度不含导航栏，扣了会让输入框下沿被盖住一截；
  // 多让出导航栏那一点只是留条空缝，比「看不见输入框」好。
  const resized = currentWindowHeight < restWindowHeight - SHRINK_TOLERANCE;
  return resized ? 0 : Math.max(0, keyboardHeight);
}
