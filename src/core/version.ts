/**
 * 应用版本的唯一出口。
 *
 * 版本号的事实来源是 `app.json` 的 `expo.version`（`202612` 这种「年月 + 序号」的写法），
 * 构建时由 Expo 打进原生清单，运行期用 `expo-constants` 读回来——这样升级版本只需要改一处，
 * 不会出现「设置页显示 v0.1.0、安装包却是 202612」这种对不上的情况。
 *
 * `package.json` 的 `version`（语义化版本）是另一套编号，只给 pnpm / CI 用，不展示给用户。
 */

/** app.json 里没写版本时的兜底；正常构建不会走到 */
export const FALLBACK_VERSION = '0.0.0';

/**
 * 归一化版本字符串：去掉可能已经带上的 `v` 前缀，返回不带前缀的裸版本。
 * 展示层统一自己加 `v`，避免出现 `vv202612`。
 */
export function normalizeVersion(raw: unknown): string {
  if (typeof raw !== 'string') return FALLBACK_VERSION;
  const trimmed = raw.trim().replace(/^v+/i, '');
  return trimmed.length > 0 ? trimmed : FALLBACK_VERSION;
}

/** 展示用：`202612` → `v202612` */
export function formatVersion(raw: unknown): string {
  return `v${normalizeVersion(raw)}`;
}
