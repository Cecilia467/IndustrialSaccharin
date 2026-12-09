/**
 * 可选功能开关。
 *
 * 有些能力对所有人都有用（会话、消息、发送），不做开关；
 * 这里只列出「做重了、有人不想要」的那部分，默认全开，用户可在
 * 设置 → 功能 里逐项关掉。关掉后对应入口隐藏、对应行为退化为最朴素实现。
 */

export const FEATURE_KEYS = [
  /** 模型回复渲染 Markdown（关掉则整条按纯文本显示） */
  'markdown',
  /** 长会话分页（关掉则一次性渲染全部消息） */
  'pagination',
  /** 宽屏双栏（关掉则在宽屏下也保持单栏） */
  'wideSplit',
  /** 跨会话全文搜索（关掉则列表顶部不出现搜索框） */
  'messageSearch',
  /** 会话批量管理（多选 / 批量删除） */
  'batchSelect',
  /** 用量费用估算（关掉则只显示条数与 token） */
  'usageCost',
  /** 加密备份（关掉则隐藏加密导出与解密导入） */
  'encryptedBackup',
  /** 诊断上报（关掉则隐藏 webhook 与上报按钮，仍可查看/导出日志） */
  'diagnosticsReport',
  /** 人设调试器入口 */
  'personaDebugger',
  /** 示例对话 / 记忆卡 / 角色细节等进阶字段 */
  'richPersona',
  /** 头像上传（关掉则只能用名字首字） */
  'avatarUpload',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export type FeatureFlags = Record<FeatureKey, boolean>;

export const DEFAULT_FEATURES: FeatureFlags = {
  markdown: true,
  pagination: true,
  wideSplit: true,
  messageSearch: true,
  batchSelect: true,
  usageCost: true,
  encryptedBackup: true,
  diagnosticsReport: true,
  personaDebugger: true,
  richPersona: true,
  avatarUpload: true,
};

export function isFeatureKey(value: string): value is FeatureKey {
  return (FEATURE_KEYS as readonly string[]).includes(value);
}

/**
 * 把持久化数据里可能缺项 / 多出未知项的 features 归一化成完整开关表。
 * 缺失的按默认（开）处理，未知键丢弃——旧数据升级、或者用户手改过备份都不会炸。
 */
export function normalizeFeatures(input: unknown): FeatureFlags {
  const source = (input ?? {}) as Record<string, unknown>;
  const next = { ...DEFAULT_FEATURES };
  // 遍历当前已知功能键；旧版「未读角标」等历史键会自然丢弃。
  for (const key of FEATURE_KEYS) {
    if (typeof source[key] === 'boolean') next[key] = source[key];
  }
  return next;
}

/** 已开启的功能数量 */
export function countEnabledFeatures(features: FeatureFlags): number {
  return FEATURE_KEYS.reduce((sum, key) => sum + (features[key] ? 1 : 0), 0);
}
