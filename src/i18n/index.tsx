import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useAppStore } from '@/state/useAppStore';
import { translate, type Locale } from './strings';

export type { Locale } from './strings';
export { STRINGS, translate } from './strings';

/**
 * 渲染期语言覆盖。
 *
 * 平时语言来自全局设置；这个 Provider 只用于「不依赖 store 的场景」——
 * 服务端 / 静态渲染（zustand 的服务端快照固定为初始状态）和组件测试。
 */
const LocaleContext = createContext<Locale | null>(null);

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const stored = useAppStore((state) => state.language);
  const override = useContext(LocaleContext);
  return override ?? stored;
}

/** 组件里用：返回一个 t(key, params) 函数，语言切换后自动更新 */
export function useT() {
  const locale = useLocale();
  return useMemo(
    () => (key: string, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale],
  );
}

export function languageLabel(locale: Locale): string {
  return locale === 'en' ? 'English' : '中文';
}
