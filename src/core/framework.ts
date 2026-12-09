/**
 * 框架与运行时版本信息：关于页要展示「这个包到底跑在什么上面」。
 *
 * 这里只做**归一化与格式化**（纯函数、可单测），真实数值由调用方从
 * `expo-constants` / `react-native` 的 `Platform` / `react` 读出来传进来——
 * 因为这些模块在 node 测试环境下要么是桩件、要么拿不到原生常量。
 */

export interface FrameworkInput {
  /** app.json 的 expo.version，例如 `202612` */
  appVersion?: unknown;
  /** Expo SDK 版本，例如 `58.0.0` */
  sdkVersion?: unknown;
  /** expo 包自身的版本，例如 `58.1.1` */
  expoVersion?: unknown;
  /** react-native 版本，例如 `0.88.1` */
  reactNativeVersion?: unknown;
  /** react 版本，例如 `19.3.0` */
  reactVersion?: unknown;
  /** 当前运行平台：android / ios / web */
  platform?: unknown;
}

export type FrameworkKey = 'app' | 'sdk' | 'expo' | 'reactNative' | 'react' | 'platform';

export interface FrameworkRow {
  key: FrameworkKey;
  /** 归一化后的值；缺失时为 null，展示层自己决定要不要隐藏这一行 */
  value: string | null;
}

/** 把 react-native 的 `{ major, minor, patch }` 拼成 `0.88.1` */
export function formatReactNativeVersion(raw: unknown): string | null {
  if (typeof raw === 'string') return clean(raw);
  if (!raw || typeof raw !== 'object') return null;

  const { major, minor, patch, prerelease } = raw as Record<string, unknown>;
  if (typeof major !== 'number' || typeof minor !== 'number' || typeof patch !== 'number') {
    return null;
  }
  const base = `${major}.${minor}.${patch}`;
  return typeof prerelease === 'string' && prerelease.length > 0 ? `${base}-${prerelease}` : base;
}

function clean(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** 平台名展示成首字母大写（web → Web），未知平台原样返回 */
export function formatPlatform(raw: unknown): string | null {
  const value = clean(raw);
  if (!value) return null;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * 汇总成「关于页要显示的行」。顺序固定：应用 → SDK → Expo → RN → React → 平台。
 * 缺失的项保留在数组里但 `value` 为 null，让展示层可以跳过（而不是显示 `undefined`）。
 */
export function describeFrameworks(input: FrameworkInput): FrameworkRow[] {
  return [
    { key: 'app', value: clean(input.appVersion) },
    { key: 'sdk', value: clean(input.sdkVersion) },
    { key: 'expo', value: clean(input.expoVersion) },
    { key: 'reactNative', value: formatReactNativeVersion(input.reactNativeVersion) },
    { key: 'react', value: clean(input.reactVersion) },
    { key: 'platform', value: formatPlatform(input.platform) },
  ];
}

/** 只要真正有值的行，用于渲染 */
export function presentFrameworks(rows: FrameworkRow[]): FrameworkRow[] {
  return rows.filter((row) => row.value !== null);
}
